package main

import (
	"bytes"
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"node/internal/runner"
	"node/internal/runner/connection"
)

func TestRunnerCLIStartsTheEnrollmentItWroteAndStopsOnCancellation(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("PATH", t.TempDir())
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	connected := make(chan struct{}, 1)
	mux := http.NewServeMux()
	mux.HandleFunc("POST /v1/runners", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		_, _ = io.WriteString(w, `{"id":"00000000-0000-4000-8000-000000000001","name":"Fixture","os":"`+runner.CurrentOS()+`","homeFolder":"~/Diwan","maxConcurrency":2,"state":"offline"}`)
	})
	mux.HandleFunc("GET "+connection.ChannelPath, func(w http.ResponseWriter, _ *http.Request) {
		select {
		case connected <- struct{}{}:
		default:
		}
		http.Error(w, "fixture stopping", http.StatusServiceUnavailable)
		cancel()
	})
	server := httptest.NewServer(mux)
	defer server.Close()
	var stdout bytes.Buffer
	args := []string{"enroll", "--home", dir, "--name", "Fixture", "--key-store", "file", "--server", server.URL, "--token", "dwe_" + strings.Repeat("a", 43)}
	if err := runnerCommand(ctx, args, &stdout); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(stdout.String(), "Enrolled Fixture") || !strings.Contains(stdout.String(), dir) {
		t.Fatal("the CLI did not identify the enrolled home")
	}
	if err := runnerStart(ctx, []string{"--home", dir}, io.Discard); err != nil {
		t.Fatal(err)
	}
	select {
	case <-connected:
	default:
		t.Fatal("the enrolled runner never contacted its local server")
	}
}
