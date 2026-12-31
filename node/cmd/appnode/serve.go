package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"runtime"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"node/internal/api"
	"node/internal/local"
	"node/internal/store"
	"node/internal/supervisor"
	"node/internal/supervisor/service"
)

// serveCommand runs the node until it is stopped: the configuration's data folder, its services
// (PostgreSQL), the database migrated, and the API on the local socket or named pipe (and an
// optional 127.0.0.1 TCP listen). Under Windows' service control manager it runs as the service.
func serveCommand(ctx context.Context, args []string, _ io.Writer) error {
	fs := flag.NewFlagSet("serve", flag.ContinueOnError)
	config := fs.String("config", "", "the installation's configuration (node.json)")
	external := fs.Bool("external", false, "serve the Compose API using DATABASE_URL, with no embedded PostgreSQL")
	if _, err := parse(fs, args, 0); err != nil {
		return err
	}
	if *external {
		if *config != "" {
			return usageError{errors.New("--external does not take --config")}
		}
		return serveExternal(ctx)
	}
	in, err := service.Here()
	if err != nil {
		return err
	}
	cfg, err := in.Paths.StartupConfig(*config)
	if err != nil {
		return err
	}
	if ran, err := service.RunAsService(func(ctx context.Context) error { return serve(ctx, cfg) }); ran {
		return err
	}
	return serve(ctx, cfg)
}

// serve is the server role until ctx ends.
func serve(ctx context.Context, cfg service.Config) error {
	// The data folder's layout (owner-only folders) before anything is written there.
	layout := supervisor.NewLayout(cfg.Data)
	if err := layout.Prepare(); err != nil {
		return err
	}
	logs, err := supervisor.OpenRotatingLog(layout.LogsDir, "node.log", 10<<20, 5)
	if err != nil {
		return fmt.Errorf("opening the log: %w", err)
	}
	defer func() { _ = logs.Close() }()
	logger := slog.New(slog.NewJSONHandler(logs, nil)).With("version", version)
	services := supervisor.NewServices(cfg.Data, logger, "")
	if st := services.Supervisor.Start(); st.Phase != supervisor.PhaseReady {
		services.Supervisor.Stop()
		return fmt.Errorf("the services did not start: %s", describe(st))
	}
	// Stopping the node stops its services (the user, or the service manager, stopped it).
	defer services.Supervisor.Stop()
	// Starting the supervisor acquires the data-folder lock before creating the identity.
	if _, err := service.EnsureNodeID(cfg.Data); err != nil {
		return err
	}
	dsn := services.Postgres.DSN(supervisor.Database)
	if err := migrateDuringBringUp(ctx, dsn, logger); err != nil {
		return err
	}
	listeners, err := openListeners(ctx, cfg)
	if err != nil {
		logger.Error("the local endpoint could not be opened", "error", err, "local", cfg.Local)
		return err
	}
	defer closeListeners(listeners)
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		return fmt.Errorf("opening the database: %w", err)
	}
	defer pool.Close()
	built, err := api.Assemble(ctx, pool, api.AssembleConfig{
		Version: version, DataDir: cfg.Data, RPID: cfg.RPID, Origins: cfg.Origins,
		Migrated: func(ctx context.Context) bool { return migrated(ctx, pool) },
		Log:      logger,
	})
	if err != nil {
		logger.Error("the API could not be assembled", "error", err)
		return err
	}
	defer built.Close()
	return serveAPI(ctx, cfg, logger, listeners, built.Handler)
}

func serveAPI(ctx context.Context, cfg service.Config, logger *slog.Logger, listeners []net.Listener, handler http.Handler) error {
	srv := &http.Server{Handler: handler, ReadHeaderTimeout: 10 * time.Second}
	served := make(chan error, len(listeners))
	var wg sync.WaitGroup
	for _, ln := range listeners {
		wg.Add(1)
		go func(ln net.Listener) {
			defer wg.Done()
			served <- srv.Serve(ln)
		}(ln)
	}
	logger.Info("node serving", "local", cfg.Local, "listen", cfg.Listen)
	runnerCtx, stopRunner := context.WithCancel(ctx)
	var runnerWG sync.WaitGroup
	if cfg.Listen != "" && runtime.GOOS != "windows" && os.Geteuid() != 0 {
		runnerWG.Go(func() { watchDesktopRunner(runnerCtx, cfg, logger) })
	}
	var serveErr error
	select {
	case <-ctx.Done():
	case serveErr = <-served:
	}
	stopRunner()
	runnerWG.Wait()
	shutdown, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdown); err != nil && !errors.Is(err, http.ErrServerClosed) {
		logger.Warn("the API did not stop cleanly", "error", err)
	}
	wg.Wait()
	logger.Info("node stopping")
	if serveErr != nil && !errors.Is(serveErr, http.ErrServerClosed) {
		return serveErr
	}
	return nil
}

// migrateDuringBringUp applies the schema even if a stop arrived while PostgreSQL was starting.
// A canceled dial otherwise leaves the unit failed and the installer timed out; finishing the
// schema then returning ctx.Err() lets Restart=on-failure bring a clean process up (DIW-975).
func migrateDuringBringUp(ctx context.Context, dsn string, logger *slog.Logger) error {
	bringUp, done := context.WithTimeout(context.WithoutCancel(ctx), 2*time.Minute)
	defer done()
	if _, err := store.Prepare(bringUp, dsn); err != nil {
		logger.Error("the database could not be migrated", "error", err)
		return err
	}
	return ctx.Err()
}

func openListeners(ctx context.Context, cfg service.Config) ([]net.Listener, error) {
	endpoint, err := local.Parse(cfg.Local)
	if err != nil {
		return nil, err
	}
	ln, err := local.ListenWithAccess(ctx, endpoint, cfg.AccessSID)
	if err != nil {
		return nil, err
	}
	out := []net.Listener{ln}
	if cfg.Listen == "" {
		return out, nil
	}
	var lc net.ListenConfig
	tcp, err := lc.Listen(ctx, "tcp", cfg.Listen)
	if err != nil {
		_ = ln.Close()
		return nil, err
	}
	return append(out, tcp), nil
}

func closeListeners(lns []net.Listener) {
	for _, ln := range lns {
		_ = ln.Close()
	}
}

// migrated reports whether the database has every migration of this build.
func migrated(ctx context.Context, pool *pgxpool.Pool) bool {
	ms, err := store.Migrations()
	if err != nil || len(ms) == 0 {
		return false
	}
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	conn, err := pool.Acquire(ctx)
	if err != nil {
		return false
	}
	defer conn.Release()
	v, err := store.Version(ctx, conn.Conn())
	return err == nil && v >= ms[len(ms)-1].Version
}

func describe(st supervisor.Status) string {
	if st.Error != nil {
		return string(st.Error.Code)
	}
	return string(st.Phase)
}
