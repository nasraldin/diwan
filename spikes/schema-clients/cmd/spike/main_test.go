package main

import (
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestNativeClientsResumeAcrossProxyDisconnects(t *testing.T) {
	for _, test := range []struct {
		name string
		tls  bool
	}{
		{name: "cleartext"},
		{name: "TLS", tls: true},
	} {
		t.Run(test.name, func(t *testing.T) {
			root := t.TempDir()
			t.Chdir(root)
			c := config{
				clients: []string{"go-connect", "go-grpc"},
				seed:    4, events: 32, every: 20 * time.Millisecond,
				burst: time.Second, heartbeat: 50 * time.Millisecond, watchdog: time.Second,
				minLife: 180 * time.Millisecond, maxLife: 180 * time.Millisecond,
				timeout: 15 * time.Second, label: "native-reconnect", tls: test.tls,
			}
			if err := run(t.Context(), c); err != nil {
				t.Fatal(err)
			}
			summary, err := os.ReadFile(filepath.Join(root, "results", c.label+".json"))
			if err != nil {
				t.Fatal(err)
			}
			var report struct {
				Target uint64 `json:"target"`
			}
			if err := json.Unmarshal(summary, &report); err != nil {
				t.Fatal(err)
			}
			if report.Target != c.seed+c.events {
				t.Fatalf("reported target %d, want %d", report.Target, c.seed+c.events)
			}
		})
	}
}

func TestBrowserPolicyAllowsOnlyTheRunProxy(t *testing.T) {
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "index.html"), []byte("<title>Spike</title>"), 0o600); err != nil {
		t.Fatal(err)
	}
	response := httptest.NewRecorder()
	browserPage(root, "https://127.0.0.1:41317").ServeHTTP(response, httptest.NewRequest("GET", "/", nil))
	want := "default-src 'self'; connect-src 'self' https://127.0.0.1:41317"
	if got := response.Header().Get("Content-Security-Policy"); got != want {
		t.Fatalf("Content-Security-Policy = %q, want %q", got, want)
	}
	if response.Code != 200 {
		t.Fatalf("browser page returned %d", response.Code)
	}
}
