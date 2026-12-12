package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"net/http/httputil"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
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

func TestBrowserExitWithoutReportFailsBeforeTimeout(t *testing.T) {
	binary, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(t.Context(), 2*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, binary, "-test.timeout=not-a-duration")
	var exit *exec.ExitError
	if err := untilResult(ctx, cmd, newSink(), "test-browser"); !errors.As(err, &exit) {
		t.Fatalf("untilResult = %v, want a browser exit error before the timeout", err)
	}
}

func TestClientReportsRejectedResultSubmission(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusBadRequest)
	}))
	defer server.Close()
	env := clientEnv{results: server.URL}
	if err := env.post(t.Context(), result{Client: "browser"}); err == nil {
		t.Fatal("the harness rejected the report, but the client reported success")
	}
}

func TestCollectorRejectsAReportWhenTheClientReceivesNoAcknowledgement(t *testing.T) {
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, `{"latestSequence":"42"}`)
	}))
	defer api.Close()
	results := newSink()
	backend := httptest.NewServer(results)
	defer backend.Close()
	upstream, err := url.Parse(backend.URL)
	if err != nil {
		t.Fatal(err)
	}
	proxy := httputil.NewSingleHostReverseProxy(upstream)
	proxy.ModifyResponse = func(response *http.Response) error {
		response.StatusCode = http.StatusBadGateway
		response.Status = "502 Bad Gateway"
		return nil
	}
	boundary := httptest.NewServer(proxy)
	defer boundary.Close()

	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	env := clientEnv{api: api.URL, results: boundary.URL}
	pending, completed, err := launchAll(ctx, []string{"curl"}, env, results)
	if err != nil {
		t.Fatal(err)
	}
	summary, err := collect(ctx, results, pending, completed, 42, time.Now(), 5*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	if stored, ok := results.get("curl"); !ok || !check(stored, 42).Pass {
		t.Fatal("the sink did not receive the successful status result")
	}
	if summary["curl"].(map[string]any)["error"] != "did not run" || verifySummary(summary) == nil {
		t.Fatalf("the collector passed a result the client could not confirm: %v", summary)
	}
}

func TestBrowserReportWakesHarnessAndReapsChild(t *testing.T) {
	binary, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	results := newSink()
	server := httptest.NewServer(results)
	defer server.Close()
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, binary, "-test.run=^TestPostingBrowserChild$")
	cmd.Env = append(os.Environ(), "DIWAN_TEST_BROWSER_RESULT_URL="+server.URL)
	if err := untilResult(ctx, cmd, results, "test-browser"); err != nil {
		t.Fatal(err)
	}
	if cmd.ProcessState == nil {
		t.Fatal("the browser process was not reaped")
	}
	if r, ok := results.get("test-browser"); !ok || len(r.Sequences) != 1 || r.Sequences[0] != 1 {
		t.Fatal("the browser result was not recorded")
	}
}

func TestPostingBrowserChild(t *testing.T) {
	endpoint := os.Getenv("DIWAN_TEST_BROWSER_RESULT_URL")
	if endpoint == "" {
		return
	}
	env := clientEnv{results: endpoint}
	if err := env.post(t.Context(), result{Client: "test-browser", Sequences: []uint64{1}}); err != nil {
		t.Fatal(err)
	}
	// The harness must stop an otherwise live browser once it receives the result.
	timer := time.NewTimer(30 * time.Second)
	defer timer.Stop()
	<-timer.C
}

func TestCurlReportsTheActualResponse(t *testing.T) {
	for _, item := range []struct {
		name    string
		status  int
		body    string
		failure string
	}{
		{"known sequence", http.StatusOK, `{"latestSequence":"42"}`, ""},
		{"zero sequence", http.StatusOK, `{"latestSequence":"0"}`, "no latestSequence"},
		{"invalid body", http.StatusOK, "not a status message", "not JSON"},
		{"service refused", http.StatusServiceUnavailable, "starting", "curl:"},
	} {
		t.Run(item.name, func(t *testing.T) {
			requests := make(chan string, 1)
			service := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				requests <- r.Method + " " + r.URL.Path
				w.WriteHeader(item.status)
				_, _ = io.WriteString(w, item.body)
			}))
			defer service.Close()
			results := newSink()
			reports := httptest.NewServer(results)
			defer reports.Close()
			ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
			defer cancel()
			if err := curl(ctx, clientEnv{api: service.URL, results: reports.URL}, results); err != nil {
				t.Fatal(err)
			}
			select {
			case got := <-requests:
				if got != "POST /spike.events.v1.EventService/GetStatus" {
					t.Fatalf("request = %q", got)
				}
			case <-ctx.Done():
				t.Fatal("curl did not call the status endpoint")
			}
			report, ok := results.get("curl")
			if !ok || check(report, 1).Pass != (item.failure == "") || !strings.HasPrefix(report.Error, item.failure) {
				t.Fatalf("failure = %q, want prefix %q", report.Error, item.failure)
			}
		})
	}
}
