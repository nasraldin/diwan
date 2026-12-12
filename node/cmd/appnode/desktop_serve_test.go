package main

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"node/internal/local"
	"node/internal/supervisor"
	"node/internal/supervisor/pgdist"
	"node/internal/supervisor/service"
)

func TestDesktopListenersServeUntilNodeShutdown(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	var listeners []net.Listener
	for range 2 {
		ln, err := (&net.ListenConfig{}).Listen(ctx, "tcp", "127.0.0.1:0")
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = ln.Close() })
		listeners = append(listeners, ln)
	}
	cfg := service.Config{Data: t.TempDir(), Listen: listeners[0].Addr().String()}
	done := make(chan error, 1)
	go func() {
		done <- serveAPI(ctx, cfg, slog.New(slog.DiscardHandler), listeners, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) }))
	}()
	client := http.Client{Timeout: 3 * time.Second}
	for _, ln := range listeners {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://"+ln.Addr().String(), nil)
		if err != nil {
			t.Fatal(err)
		}
		res, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		_, err = io.Copy(io.Discard, res.Body)
		_ = res.Body.Close()
		if err != nil || res.StatusCode != http.StatusNoContent {
			t.Fatalf("listener response: %d, %v", res.StatusCode, err)
		}
	}
	cancel()
	select {
	case err := <-done:
		if err != nil {
			t.Fatal(err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("node shutdown did not release its listeners and runner watcher")
	}
}

func TestDesktopBindConflictReleasesTheLocalEndpointForTheNextStart(t *testing.T) {
	cfg := service.Config{Data: desktopTestDataFolder(t)}
	endpoint := local.Default(cfg.Data)
	if endpoint.Network == "npipe" {
		endpoint.Path += "-" + rand.Text()
	}
	cfg.Local = endpoint.String()
	prepareDesktopPostgres(t, cfg.Data)
	ctx, cancel := context.WithTimeout(t.Context(), 2*time.Minute)
	defer cancel()
	occupied, err := (&net.ListenConfig{}).Listen(ctx, "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = occupied.Close() }()
	cfg.Listen = occupied.Addr().String()
	checkInvalidDesktopIdentity(t, ctx, cfg)

	var bindError *net.OpError
	if err := serve(ctx, cfg); !errors.As(err, &bindError) || bindError.Op != "listen" || bindError.Net != "tcp" {
		t.Fatalf("startup with an occupied TCP port returned %v", err)
	}
	id, err := service.ReadNodeID(cfg.Data)
	if err != nil || id == "" {
		t.Fatalf("node identity after the failed startup: %v", err)
	}
	runDir := supervisor.NewLayout(cfg.Data).RunDir
	if records := supervisor.RecordFiles(runDir, "postgres"); len(records) != 0 {
		t.Fatal("failed startup left PostgreSQL running")
	}
	if err := occupied.Close(); err != nil {
		t.Fatal(err)
	}
	stopped := startDesktopTestNode(t, ctx, func(ctx context.Context) error { return serve(ctx, cfg) })
	localClient := local.Client(endpoint, 3*time.Second)
	defer localClient.CloseIdleConnections()
	awaitDesktopHealth(t, ctx, localClient, stopped)
	tcpClient := &http.Client{Timeout: 3 * time.Second}
	defer tcpClient.CloseIdleConnections()
	if !databaseReadyAt(t, ctx, tcpClient, "http://"+cfg.Listen) {
		t.Fatal("restarted node's TCP endpoint did not report a healthy database")
	}
	if restartedID, err := service.ReadNodeID(cfg.Data); err != nil || restartedID != id {
		t.Fatalf("after restart the persisted identity changed: %v", err)
	}

	t.Run("a competing launch keeps the recovered database and identity available", func(t *testing.T) {
		checkCompetingDesktopStart(t, ctx, cfg, localClient, id)
	})
}

func checkInvalidDesktopIdentity(t *testing.T, ctx context.Context, cfg service.Config) {
	t.Helper()
	identityPath := filepath.Join(cfg.Data, "node-id")
	if err := os.Mkdir(identityPath, 0o700); err != nil {
		t.Fatal(err)
	}
	var pathErr *os.PathError
	if err := serve(ctx, cfg); !errors.As(err, &pathErr) || filepath.Base(pathErr.Path) != "node-id" {
		t.Fatalf("startup with an unreadable node identity returned %v", err)
	}
	runDir := supervisor.NewLayout(cfg.Data).RunDir
	if records := supervisor.RecordFiles(runDir, "postgres"); len(records) != 0 {
		t.Fatal("identity failure left PostgreSQL running")
	}
	if err := os.Remove(identityPath); err != nil {
		t.Fatal(err)
	}
}

func TestDesktopStartDoesNotWriteANodeIdentityWhenTheDataFolderIsLocked(t *testing.T) {
	cfg := service.Config{Data: t.TempDir()}
	layout := supervisor.NewLayout(cfg.Data)
	if err := layout.Prepare(); err != nil {
		t.Fatal(err)
	}
	lock, err := supervisor.AcquireDataDirLock(layout.Supervisor)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := lock.Release(); err != nil {
			t.Error(err)
		}
	})

	if err := serve(t.Context(), cfg); err == nil || !strings.Contains(err.Error(), string(supervisor.CodeDataDirLocked)) {
		t.Fatalf("start without ownership returned %v", err)
	}
	if _, err := service.ReadNodeID(cfg.Data); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("the refused start created a node identity or left invalid state: %v", err)
	}
}

func checkCompetingDesktopStart(t *testing.T, ctx context.Context, cfg service.Config, client *http.Client, id string) {
	t.Helper()
	runDir := supervisor.NewLayout(cfg.Data).RunDir
	before := supervisor.RecordFiles(runDir, "postgres")
	if len(before) != 1 {
		t.Fatalf("expected one PostgreSQL process record, got %d", len(before))
	}
	record, ok := supervisor.ReadRecord(before[0])
	if !ok || !supervisor.SameProcess(ctx, record.Identity) {
		t.Fatal("the recorded PostgreSQL process is not running")
	}

	if err := serve(ctx, cfg); err == nil || !strings.Contains(err.Error(), string(supervisor.CodeDataDirLocked)) {
		t.Fatalf("second node did not report the locked data folder: %v", err)
	}
	if !supervisor.SameProcess(ctx, record.Identity) || !databaseReadyAt(t, ctx, client, "http://localhost") {
		t.Fatal("the second node disturbed the running node or its PostgreSQL process")
	}
	if current, err := service.ReadNodeID(cfg.Data); err != nil || current != id {
		t.Fatalf("the second node disturbed the persisted identity: %v", err)
	}
}

func startDesktopTestNode(t *testing.T, ctx context.Context, run func(context.Context) error) <-chan struct{} {
	t.Helper()
	nodeCtx, stop := context.WithCancel(ctx)
	stopped := make(chan struct{})
	var serveErr error
	go func() {
		defer close(stopped)
		serveErr = run(nodeCtx)
	}()
	t.Cleanup(func() {
		stop()
		select {
		case <-stopped:
			if serveErr != nil {
				t.Errorf("node stopped: %v", serveErr)
			}
		case <-time.After(30 * time.Second):
			t.Error("test node did not shut down")
		}
	})
	return stopped
}

// Use an alias on Unix to exercise the same argv comparison as a macOS /var data folder.
func desktopTestDataFolder(t *testing.T) string {
	t.Helper()
	root := t.TempDir()
	if runtime.GOOS == "windows" {
		return root
	}
	if err := os.Mkdir(filepath.Join(root, "data"), 0o700); err != nil {
		t.Fatal(err)
	}
	alias := filepath.Join(root, "alias")
	if err := os.Symlink("data", alias); err != nil {
		t.Fatal(err)
	}
	return alias
}

func prepareDesktopPostgres(t *testing.T, data string) {
	t.Helper()
	layout := supervisor.NewLayout(data)
	if err := layout.Prepare(); err != nil {
		t.Fatal(err)
	}
	name, ok := pgdist.Archive()
	if !ok {
		t.Fatal("no PostgreSQL archive for this system")
	}
	cache, err := os.UserCacheDir()
	if err != nil {
		t.Fatal(err)
	}
	_, err = pgdist.Install(t.Context(), filepath.Join(layout.Postgres, "bin-"+pgdist.Version+"-"+name), filepath.Join(cache, "appnode-tests"))
	if err != nil {
		t.Fatal(err)
	}
}

func awaitDesktopHealth(t *testing.T, ctx context.Context, client *http.Client, done <-chan struct{}) {
	t.Helper()
	ticks := time.NewTicker(100 * time.Millisecond)
	defer ticks.Stop()
	for {
		select {
		case <-done:
			t.Fatal("serve stopped before health was ready")
		case <-ctx.Done():
			t.Fatal("node did not become healthy")
		case <-ticks.C:
			if databaseReadyAt(t, ctx, client, local.BaseURL()) {
				return
			}
		}
	}
}

func databaseReadyAt(t *testing.T, ctx context.Context, client *http.Client, baseURL string) bool {
	t.Helper()
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, baseURL+"/v1/health", nil)
	if err != nil {
		t.Fatal(err)
	}
	res, err := client.Do(req)
	if err != nil {
		return false
	}
	defer func() { _ = res.Body.Close() }()
	var health struct{ Status, Database string }
	if err := json.NewDecoder(res.Body).Decode(&health); err != nil {
		t.Fatal(err)
	}
	return res.StatusCode == http.StatusOK && health.Status == "ok" && health.Database == "up"
}
