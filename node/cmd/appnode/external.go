package main

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"node/internal/api"
	"node/internal/auth"
	"node/internal/events"
	"node/internal/store"
	"node/internal/usage"
	"node/internal/workspaces"
)

// serveExternal is `diwan serve --external`: the Compose API. PostgreSQL is the one Compose
// starts (DATABASE_URL); this process does not start another.
func serveExternal(ctx context.Context) error {
	cfg, err := externalConfigFromEnv()
	if err != nil {
		return err
	}
	defer clearBytes(cfg.key)
	if _, err := store.Prepare(ctx, cfg.dsn); err != nil {
		return publicError(err, cfg)
	}
	pool, err := openPool(ctx, cfg.dsn)
	if err != nil {
		return publicError(err, cfg)
	}
	defer pool.Close()
	setup, line, err := setupLine(ctx, pool)
	if err != nil {
		return publicError(err, cfg)
	}
	handler, stop, err := composeHandler(ctx, pool, cfg, setup)
	if err != nil {
		return publicError(err, cfg)
	}
	defer stop()
	log := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: logLevel(os.Getenv("APP_LOG_LEVEL"))}))
	return listenAndServe(ctx, cfg.addr, handler, line, log)
}

// externalConfig is what Compose gives the server. password and secret are kept only so a
// database error that repeats them is not written to stderr.
type externalConfig struct {
	dsn, password, secret string
	key                   []byte
	host, addr, rpID      string
	hosts, origins        []string
	rpOrigins             []string
}

func externalConfigFromEnv() (externalConfig, error) {
	// Reject only retired server options. Desktop and service variables share
	// this process environment but are not settings for the external server.
	for _, key := range []string{"HOST", "PORT", "LOG_LEVEL", "SECRET_KEY_FILE", "RP_ID", "RP_ORIGINS", "ALLOWED_HOSTS", "ALLOWED_ORIGINS"} {
		if _, present := os.LookupEnv("DIWAN_" + key); present {
			return externalConfig{}, fmt.Errorf("unsupported server setting DIWAN_%s. Use APP_%s", key, key)
		}
	}
	for _, setting := range []string{"APP_TRUSTED_PROXY_ADDRESSES", "DIWAN_TRUSTED_PROXY_ADDRESSES"} {
		if _, present := os.LookupEnv(setting); present {
			return externalConfig{}, fmt.Errorf("unsupported server setting %s", setting)
		}
	}
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		return externalConfig{}, errors.New("DATABASE_URL is not set")
	}
	port, err := portNumber(os.Getenv("APP_PORT"))
	if err != nil {
		return externalConfig{}, err
	}
	host := os.Getenv("APP_HOST")
	if host == "" {
		host = "0.0.0.0"
	}
	text, key, err := readSecretKey(os.Getenv("APP_SECRET_KEY_FILE"))
	if err != nil {
		return externalConfig{}, err
	}
	rpID := os.Getenv("APP_RP_ID")
	if rpID == "" {
		rpID = "localhost"
	}
	return externalConfig{
		dsn: dsn, password: urlPassword(dsn), secret: text, key: key,
		host: host, addr: net.JoinHostPort(host, strconv.Itoa(port)), rpID: rpID,
		hosts: splitList(os.Getenv("APP_ALLOWED_HOSTS")), origins: splitList(os.Getenv("APP_ALLOWED_ORIGINS")),
		rpOrigins: splitList(os.Getenv("APP_RP_ORIGINS")),
	}, nil
}

func portNumber(value string) (int, error) {
	if value == "" {
		return 4310, nil
	}
	n, err := strconv.Atoi(value)
	if err != nil || n < 1 || n > 65535 {
		return 0, errors.New("APP_PORT is not a port number")
	}
	return n, nil
}

func readSecretKey(path string) (string, []byte, error) {
	if path == "" {
		return "", nil, errors.New("APP_SECRET_KEY_FILE is not set")
	}
	dir, name := filepath.Split(filepath.Clean(path))
	if dir == "" || name == "" || name == "." {
		return "", nil, errors.New("APP_SECRET_KEY_FILE is not a file")
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return "", nil, errors.New("the secret key file could not be read")
	}
	defer func() { _ = root.Close() }()
	f, err := root.Open(name)
	if err != nil {
		return "", nil, errors.New("the secret key file could not be read")
	}
	defer func() { _ = f.Close() }()
	raw, err := io.ReadAll(io.LimitReader(f, 256))
	if err != nil {
		return "", nil, errors.New("the secret key file could not be read")
	}
	text := strings.TrimSpace(string(raw))
	key, err := base64.StdEncoding.DecodeString(text)
	if err != nil || len(key) != auth.SecretKeyBytes {
		return "", nil, errors.New("APP_SECRET_KEY_FILE must hold base64 of 32 bytes")
	}
	return text, key, nil
}

func openPool(ctx context.Context, dsn string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, err
	}
	cfg.ConnConfig.ConnectTimeout = 5 * time.Second
	return pgxpool.NewWithConfig(ctx, cfg)
}

// setupLine makes a setup code only while there is no owner. The line is the text the
// TypeScript server wrote to stderr; the caller prints it after the port is open.
func setupLine(ctx context.Context, pool *pgxpool.Pool) (*auth.SetupCode, string, error) {
	var exists bool
	if err := pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM owner)`).Scan(&exists); err != nil {
		return nil, "", err
	}
	if exists {
		return nil, "", nil
	}
	var line string
	code := auth.NewSetupCode(time.Now(), func(plain string, expires time.Time) {
		line = fmt.Sprintf("diwan-server: setup code %s (valid until %s)\n", plain, expires.UTC().Format("2006-01-02T15:04:05.000Z"))
	})
	return code, line, nil
}

func composeHandler(ctx context.Context, pool *pgxpool.Pool, cfg externalConfig, setup *auth.SetupCode) (http.Handler, func(), error) {
	streams := &api.StreamRegistry{}
	sessions := &auth.Sessions{DB: pool, Streams: streams, Now: time.Now}
	eventLog := &events.Log{DB: pool}
	factors, err := auth.NewSecondFactors(cfg.key, auth.WebAuthnConfig{
		RPID: cfg.rpID, RPName: "Diwan", Origins: cfg.rpOrigins,
	}, "Diwan")
	if err != nil {
		return nil, nil, err
	}
	svc := &auth.Service{DB: pool, Sessions: sessions, Events: api.AuthEvents{Log: eventLog}, SecondFactors: factors}
	runnerServer, runService := api.AssembleRuns(pool, eventLog, nil)
	hub := runnerServer.Hub
	if err := hub.Start(ctx); err != nil {
		return nil, nil, err
	}
	handler := api.New(api.Options{
		Services: api.Services{
			System: &api.System{
				Version:  version,
				Migrated: func(ctx context.Context) bool { return migrated(ctx, pool) },
			},
			Auth:       &api.AuthServer{Auth: svc, Setup: setup, LoopbackOnly: api.IsLoopback(api.HostName(cfg.host))},
			Devices:    &api.DeviceServer{Auth: svc},
			People:     &api.PeopleServer{Auth: svc},
			Events:     &api.EventServer{Log: eventLog, Notifier: &events.Notifier{}, Sessions: sessions, Streams: streams},
			Workspaces: &api.WorkspaceServer{Store: &workspaces.Store{DB: pool, Auth: svc, Events: api.AuthEvents{Log: eventLog}, Now: time.Now}},
			Owner:      &api.OwnerServer{Auth: svc},
			Usage:      &api.UsageServer{Auth: svc, Store: &usage.Store{DB: pool}, Now: time.Now},
			Runner:     runnerServer,
			Runs:       runService,
		},
		Authn:  api.NewAuthenticator(svc),
		Guard:  api.GuardOptions{Listen: cfg.addr, AllowedHosts: cfg.hosts, AllowedOrigins: cfg.origins},
		Limits: api.DefaultLimits(time.Now),
	})
	return handler, hub.Stop, nil
}

func listenAndServe(ctx context.Context, addr string, handler http.Handler, codeLine string, log *slog.Logger) error {
	var lc net.ListenConfig
	ln, err := lc.Listen(ctx, "tcp", addr)
	if err != nil {
		return err
	}
	srv := &http.Server{Handler: handler, ReadHeaderTimeout: 10 * time.Second}
	served := make(chan error, 1)
	go func() { served <- srv.Serve(ln) }()
	if codeLine != "" {
		_, _ = os.Stderr.WriteString(codeLine)
	}
	log.Info("node serving", "listen", addr)
	serveErr := waitForStop(ctx, srv, served, log)
	log.Info("node stopping")
	if serveErr != nil && !errors.Is(serveErr, http.ErrServerClosed) {
		return serveErr
	}
	return nil
}

func waitForStop(ctx context.Context, srv *http.Server, served <-chan error, log *slog.Logger) error {
	var serveErr error
	select {
	case <-ctx.Done():
	case serveErr = <-served:
	}
	shutdown, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdown); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Warn("the API did not stop cleanly")
	}
	if serveErr == nil {
		serveErr = <-served
	}
	return serveErr
}

// healthcheck is the image HEALTHCHECK: exit 0 only when this machine's health route is 200.
func healthcheck() int {
	port, err := portNumber(os.Getenv("APP_PORT"))
	if err != nil {
		return 1
	}
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	// Dial the parsed loopback port; the request URL stays a fixed host so env input
	// never becomes an HTTP target string (gosec G704).
	transport := &http.Transport{
		DialContext: func(ctx context.Context, network, _ string) (net.Conn, error) {
			var d net.Dialer
			return d.DialContext(ctx, network, net.JoinHostPort("127.0.0.1", strconv.Itoa(port)))
		},
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://127.0.0.1/v1/health", nil)
	if err != nil {
		return 1
	}
	client := &http.Client{Timeout: 4 * time.Second, CheckRedirect: refuseRedirect, Transport: transport}
	res, err := client.Do(req)
	if err != nil {
		return 1
	}
	defer func() { _ = res.Body.Close() }()
	_, _ = io.Copy(io.Discard, io.LimitReader(res.Body, 1<<20))
	if res.StatusCode != http.StatusOK {
		return 1
	}
	return 0
}

func refuseRedirect(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }

func publicError(err error, cfg externalConfig) error {
	if err == nil {
		return nil
	}
	if containsAny(err.Error(), cfg.dsn, cfg.password, cfg.secret) {
		return errors.New("the database could not be prepared")
	}
	return err
}

func containsAny(msg string, parts ...string) bool {
	for _, part := range parts {
		if part != "" && strings.Contains(msg, part) {
			return true
		}
	}
	return false
}

func urlPassword(dsn string) string {
	parsed, err := url.Parse(dsn)
	if err != nil || parsed.User == nil {
		return ""
	}
	password, _ := parsed.User.Password()
	return password
}

func splitList(value string) []string {
	if strings.TrimSpace(value) == "" {
		return nil
	}
	parts := strings.Split(value, ",")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		part = strings.TrimSpace(part)
		if part != "" {
			out = append(out, part)
		}
	}
	return out
}

func logLevel(name string) slog.Level {
	switch strings.ToLower(strings.TrimSpace(name)) {
	case "debug":
		return slog.LevelDebug
	case "warn", "warning":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}

func clearBytes(b []byte) {
	for i := range b {
		b[i] = 0
	}
}
