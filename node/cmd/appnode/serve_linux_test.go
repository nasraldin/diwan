//go:build linux

package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"syscall"
	"testing"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"

	authv1 "node/internal/gen/app/auth/v1"
	"node/internal/gen/app/auth/v1/authv1connect"
	"node/internal/local"
	"node/internal/supervisor"
	"node/internal/supervisor/pgdist"
	"node/internal/supervisor/service"
)

// Exercise installed-node bring-up on Linux, where the node key lives entirely in the isolated data folder.
func TestServeCommandBringsUpAMigratedDesktopNode(t *testing.T) {
	cfg := installedDesktopConfig(t)
	ctx, cancel := context.WithTimeout(t.Context(), 2*time.Minute)
	done := make(chan struct{})
	var serveErr error
	go func() {
		defer close(done)
		serveErr = serveCommand(ctx, nil, io.Discard)
	}()
	defer func() {
		cancel()
		select {
		case <-done:
			if serveErr != nil {
				t.Errorf("serve stopped: %v", serveErr)
			}
		case <-time.After(30 * time.Second):
			t.Error("node did not stop after cancellation")
		}
	}()
	transport := &http.Transport{DialContext: desktopDial(cfg)}
	defer transport.CloseIdleConnections()
	client := &http.Client{Transport: transport, Timeout: 5 * time.Second}
	awaitDesktopHealth(t, ctx, client, done)

	auth := authv1connect.NewAuthServiceClient(connect.NewClient(connecthttp.NewTransport(client, "http://localhost")))
	assertExternalOwner(t, ctx, auth, false)
	_, err := auth.CreateFirstAccount(ctx, &authv1.CreateFirstAccountRequest{
		FullName: "Test User", PreferredName: "Test", Email: "owner@example.com", Timezone: "UTC",
		Password: "long disposable test passphrase",
		Device:   &authv1.DeviceInfo{Name: "Integration Test", Platform: "cli", Locale: "en"},
	})
	if err != nil {
		t.Fatalf("create the owner: %v", err)
	}
	before := desktopPostmaster(t, ctx, cfg)
	postmaster, err := os.FindProcess(int(before.PID))
	if err != nil {
		t.Fatal(err)
	}
	// PostgreSQL handles SIGINT as a fast shutdown and closes its active sessions.
	if err := postmaster.Signal(syscall.SIGINT); err != nil {
		t.Fatal(err)
	}
	awaitPostmasterExit(t, ctx, before)
	awaitDesktopHealth(t, ctx, client, done)
	after := desktopPostmaster(t, ctx, cfg)
	if after.PID == before.PID && after.StartedAt == before.StartedAt {
		t.Fatal("the node did not start a replacement postmaster")
	}
	assertExternalOwner(t, ctx, auth, true)
}

func desktopPostmaster(t *testing.T, ctx context.Context, cfg service.Config) supervisor.Record {
	t.Helper()
	for _, path := range supervisor.RecordFiles(supervisor.NewLayout(cfg.Data).RunDir, "postgres") {
		if r, ok := supervisor.ReadRecord(path); ok && supervisor.SameProcess(ctx, r.Identity) {
			return r
		}
	}
	t.Fatal("no live PostgreSQL process in the test installation")
	return supervisor.Record{}
}

func awaitPostmasterExit(t *testing.T, ctx context.Context, record supervisor.Record) {
	t.Helper()
	ticks := time.NewTicker(50 * time.Millisecond)
	defer ticks.Stop()
	for supervisor.SameProcess(ctx, record.Identity) {
		select {
		case <-ctx.Done():
			t.Fatal("the original PostgreSQL process did not stop")
		case <-ticks.C:
		}
	}
}

func installedDesktopConfig(t *testing.T) service.Config {
	t.Helper()
	t.Setenv("APPNODE_ROOT", t.TempDir())
	in, err := service.Here()
	if err != nil {
		t.Fatal(err)
	}
	layout := supervisor.NewLayout(in.Paths.Data)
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
	cfg := service.Config{Data: in.Paths.Data, Local: local.Default(in.Paths.Data).Path, RPID: "localhost", Origins: []string{"http://localhost"}}
	raw, err := json.Marshal(cfg)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(in.Paths.Program, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(in.Paths.ConfigFile(), raw, 0o600); err != nil {
		t.Fatal(err)
	}
	return cfg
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
			if desktopDatabaseReady(t, ctx, client) {
				return
			}
		}
	}
}

func desktopDatabaseReady(t *testing.T, ctx context.Context, client *http.Client) bool {
	t.Helper()
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://localhost/v1/health", nil)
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
