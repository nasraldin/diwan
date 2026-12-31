package main

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"node/internal/auth"
)

func TestExternalServeRefusesAMissingDatabase(t *testing.T) {
	t.Setenv("DATABASE_URL", "")
	t.Setenv("APP_SECRET_KEY_FILE", "")
	err := serveExternal(context.Background())
	if err == nil || strings.Contains(err.Error(), "password=") {
		t.Fatal(err)
	}
}

func TestExternalServeDoesNotReturnTheDatabasePassword(t *testing.T) {
	const password = "supersecretpassword"
	dir := t.TempDir()
	keyPath := filepath.Join(dir, "diwan-secret-key")
	raw := make([]byte, auth.SecretKeyBytes)
	if _, err := rand.Read(raw); err != nil {
		t.Fatal(err)
	}
	text := base64.StdEncoding.EncodeToString(raw)
	if err := os.WriteFile(keyPath, []byte(text+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("DATABASE_URL", "postgres://diwan:"+password+"@127.0.0.1:1/diwan?sslmode=disable")
	t.Setenv("APP_SECRET_KEY_FILE", keyPath)
	t.Setenv("APP_HOST", "127.0.0.1")
	t.Setenv("APP_PORT", "4310")
	err := serveExternal(context.Background())
	if err == nil || strings.Contains(err.Error(), password) || strings.Contains(err.Error(), text) {
		t.Fatal(err)
	}
}

func listenLoopback(t *testing.T) net.Listener {
	t.Helper()
	ln, err := (&net.ListenConfig{}).Listen(t.Context(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	return ln
}

func TestHealthcheckReadsTheHealthRoute(t *testing.T) {
	ln := listenLoopback(t)
	_, port, err := net.SplitHostPort(ln.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /v1/health", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ok","database":"up"}`))
	})
	srv := &http.Server{Handler: mux, ReadHeaderTimeout: time.Second}
	go func() { _ = srv.Serve(ln) }()
	t.Cleanup(func() { _ = srv.Close() })
	t.Setenv("APP_PORT", port)
	if healthcheck() != 0 {
		t.Fatal("a 200 health route was not healthy")
	}
	if _, err := strconv.Atoi(port); err != nil {
		t.Fatal(err)
	}
}

func TestHealthcheckFailsWhenNothingListens(t *testing.T) {
	ln := listenLoopback(t)
	_, port, err := net.SplitHostPort(ln.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	if err := ln.Close(); err != nil {
		t.Fatal(err)
	}
	t.Setenv("APP_PORT", port)
	if healthcheck() == 0 {
		t.Fatal("nothing was listening and the check passed")
	}
}

func TestHealthcheckRefusesARedirectOrNotReadyNode(t *testing.T) {
	for _, tc := range []struct {
		name   string
		status int
	}{
		{"redirect", http.StatusTemporaryRedirect},
		{"database not ready", http.StatusServiceUnavailable},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var reached atomic.Bool
			mux := http.NewServeMux()
			mux.HandleFunc("GET /v1/health", func(w http.ResponseWriter, _ *http.Request) {
				w.Header().Set("Location", "/elsewhere")
				w.WriteHeader(tc.status)
			})
			mux.HandleFunc("GET /elsewhere", func(w http.ResponseWriter, _ *http.Request) {
				reached.Store(true)
				w.WriteHeader(http.StatusOK)
			})
			server := httptest.NewServer(mux)
			t.Cleanup(server.Close)
			_, port, err := net.SplitHostPort(server.Listener.Addr().String())
			if err != nil {
				t.Fatal(err)
			}
			t.Setenv("APP_PORT", port)
			if got := run([]string{"healthcheck"}, io.Discard, io.Discard); got != 1 {
				t.Fatalf("healthcheck exited %d, want 1", got)
			}
			if reached.Load() {
				t.Fatal("the CLI requested the redirect target")
			}
		})
	}
}

func TestExternalServeReportsTheVariableToCorrect(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://localhost/example")
	keyPath := filepath.Join(t.TempDir(), "invalid-key")
	if err := os.WriteFile(keyPath, []byte("invalid"), 0o600); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name, port, path, want string
	}{
		{"invalid port", "65536", keyPath, "APP_PORT is not a port number"},
		{"missing key setting", "4310", "", "APP_SECRET_KEY_FILE is not set"},
		{"key setting names no file", "4310", ".", "APP_SECRET_KEY_FILE is not a file"},
		{"malformed key", "4310", keyPath, "APP_SECRET_KEY_FILE must hold base64 of 32 bytes"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Setenv("APP_PORT", tc.port)
			t.Setenv("APP_SECRET_KEY_FILE", tc.path)
			if err := serveExternal(t.Context()); err == nil || err.Error() != tc.want {
				t.Fatalf("expected configuration error %q, got %v", tc.want, err)
			}
		})
	}
}

func TestExternalServeDiagnosesLegacyConfigurationBeforeConnecting(t *testing.T) {
	t.Setenv("DATABASE_URL", "")
	t.Setenv("DIWAN_BINARY", "desktop")
	t.Setenv("DIWAN_NODE_ROOT", t.TempDir())
	t.Setenv("DIWAN_PORT", "do-not-echo")
	err := serveExternal(t.Context())
	if err == nil || err.Error() != "unsupported server setting DIWAN_PORT. Use APP_PORT" {
		t.Fatal("missing diagnostic for unsupported server setting")
	}
}

func TestExternalServerRejectsRetiredProxySettings(t *testing.T) {
	for _, setting := range []string{"APP_TRUSTED_PROXY_ADDRESSES", "DIWAN_TRUSTED_PROXY_ADDRESSES"} {
		t.Run(setting, func(t *testing.T) {
			t.Setenv(setting, "do-not-echo")
			if _, err := externalConfigFromEnv(); err == nil || err.Error() != "unsupported server setting "+setting {
				t.Fatal("missing diagnostic for retired proxy setting")
			}
		})
	}
}

func TestExternalServerIgnoresDesktopAndServiceVariables(t *testing.T) {
	t.Setenv("DIWAN_NODE_ROOT", t.TempDir())
	t.Setenv("DIWAN_BINARY", "")
	t.Setenv("DATABASE_URL", "")
	if _, err := externalConfigFromEnv(); err == nil || err.Error() != "DATABASE_URL is not set" {
		t.Fatalf("desktop settings blocked external server validation: %v", err)
	}
}
