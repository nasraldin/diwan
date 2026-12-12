package main

import (
	"context"
	"crypto/rand"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"testing"
	"time"

	"node/internal/local"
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
	ctx := t.Context()
	cfg := service.Config{Data: t.TempDir()}
	endpoint := local.Default(cfg.Data)
	if endpoint.Network == "npipe" {
		endpoint.Path += "-" + rand.Text()
	}
	cfg.Local = endpoint.String()
	occupied, err := (&net.ListenConfig{}).Listen(ctx, "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = occupied.Close() }()
	cfg.Listen = occupied.Addr().String()

	listeners, err := openListeners(ctx, cfg)
	defer closeListeners(listeners)
	var bindError *net.OpError
	if !errors.As(err, &bindError) || bindError.Op != "listen" || bindError.Net != "tcp" || len(listeners) != 0 {
		t.Fatalf("occupied port returned %d listeners and error %v", len(listeners), err)
	}
	if err := occupied.Close(); err != nil {
		t.Fatal(err)
	}
	listeners, err = openListeners(ctx, cfg)
	if err != nil {
		t.Fatalf("restart could not reopen both endpoints: %v", err)
	}
	defer closeListeners(listeners)
	if len(listeners) != 2 {
		t.Fatalf("restart opened %d listeners, want a local endpoint and TCP", len(listeners))
	}
}
