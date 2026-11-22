package local_test

import (
	"context"
	"io"
	"net"
	"net/http"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"node/internal/api"
	"node/internal/local"
)

func TestDefaultIsALocalEndpointNotTCP(t *testing.T) {
	e := local.Default(t.TempDir())
	if !e.IsLocal() {
		t.Fatalf("default endpoint is not local: %+v", e)
	}
	if e.Network == "tcp" {
		t.Fatal("a browser could reach a TCP listen; the default must not be TCP")
	}
	if runtime.GOOS == "windows" {
		if e.Network != "npipe" || e.Path != `\\.\pipe\`+local.Name {
			t.Fatalf("windows default: %+v", e)
		}
		return
	}
	if e.Network != "unix" || !strings.HasSuffix(e.Path, ".sock") || len(e.Path) > 103 {
		t.Fatalf("unix default: %+v (len %d)", e, len(e.Path))
	}
}

func TestParseRejectsANetworkAddress(t *testing.T) {
	for _, s := range []string{"127.0.0.1:4310", "localhost:80", "0.0.0.0:1", ":4310", "tcp://x"} {
		if _, err := local.Parse(s); err == nil {
			t.Errorf("parse accepted network address %q", s)
		}
	}
}

func TestTheAPIAnswersOverTheLocalEndpoint(t *testing.T) {
	ctx := t.Context()
	e := testEndpoint(t)
	ln, err := listen(ctx, t, e)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = ln.Close() }()

	srv := &http.Server{Handler: api.NewHandler(api.Services{System: &api.System{
		Version: "test", Migrated: func(context.Context) bool { return true },
	}}), ReadHeaderTimeout: time.Second}
	defer func() { _ = srv.Close() }()
	go func() { _ = srv.Serve(ln) }()

	client := local.Client(e, 5*time.Second)
	req, err := http.NewRequestWithContext(t.Context(), http.MethodGet, local.BaseURL()+"/v1/health", nil)
	if err != nil {
		t.Fatal(err)
	}
	res, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(res.Body)
		t.Fatalf("status %d: %s", res.StatusCode, body)
	}
}

func TestABrowserPageCannotReachTheNode(t *testing.T) {
	// The local endpoint is not a TCP address: nothing a browser can Dial exists for it.
	e := local.Default(t.TempDir())
	if e.Network == "tcp" {
		t.Fatal("local default is TCP; a browser page could reach it")
	}
	ctx, cancel := context.WithTimeout(t.Context(), 500*time.Millisecond)
	defer cancel()
	ln, err := listen(ctx, t, e)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = ln.Close() }()
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			_ = c.Close()
		}
	}()
	// A browser uses TCP to 127.0.0.1; with no TCP listen, that fails.
	var d net.Dialer
	if c, err := d.DialContext(ctx, "tcp", "127.0.0.1:1"); err == nil {
		_ = c.Close()
	}
	// And dialling the local path as TCP is meaningless / fails.
	if _, err := d.DialContext(ctx, "tcp", e.Path); err == nil {
		t.Fatal("TCP dial to the local path succeeded; a browser could abuse it")
	}
}

func testEndpoint(t *testing.T) local.Endpoint {
	t.Helper()
	if runtime.GOOS == "windows" {
		// Unique pipe per test so parallel cases do not collide.
		return local.Endpoint{Network: "npipe", Path: `\\.\pipe\` + local.Name + "-" + filepath.Base(t.Name())}
	}
	// A short path: macOS rejects Unix socket paths longer than 103 bytes.
	return local.Default(t.TempDir())
}

func listen(ctx context.Context, t *testing.T, e local.Endpoint) (net.Listener, error) {
	t.Helper()
	return local.Listen(ctx, e)
}
