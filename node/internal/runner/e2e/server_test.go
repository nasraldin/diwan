package e2e

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"os/signal"
	"strconv"
	"sync/atomic"
	"syscall"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"node/internal/api"
	"node/internal/events"
	"node/internal/runner/channel"
	"node/internal/runs"
)

// The environment that makes the test binary run as the server.
const (
	serverDSN  = "RUNNER_E2E_SERVER_DSN"
	serverPort = "RUNNER_E2E_SERVER_PORT"
)

// runServer is the node's runner channel on a database: the API with the runner service, and a
// test-only route that dispatches a run to a runner. It runs until it is killed.
func runServer(dsn, port string) int {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		fmt.Fprintln(os.Stderr, "server:", err)
		return 1
	}
	defer pool.Close()
	runners := &channel.Store{DB: pool}
	log := &events.Log{DB: pool}
	runStore := &runs.Store{DB: pool}
	hubOpts := channel.HubOptions{Store: runners, EventLog: log}
	runs.Wire(&hubOpts, runStore, log)
	hub := channel.NewHub(hubOpts)
	if err := hub.Start(ctx); err != nil {
		fmt.Fprintln(os.Stderr, "server:", err)
		return 1
	}
	defer hub.Stop()

	node := api.New(api.Options{
		Services: api.Services{Runner: &api.RunnerServer{Store: runners, Hub: hub, EventLog: log, OnRevoked: runs.OnRevoked(runStore, log)}},
		Guard:    api.GuardOptions{Listen: "127.0.0.1"},
	})
	mux := http.NewServeMux()
	mux.Handle("/", node)
	mux.HandleFunc("POST /test/start-run", func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			RunnerID string          `json:"runnerId"`
			Spec     channel.RunSpec `json:"spec"`
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		// Only this pre-dispatch response is safe for the client to retry.
		if !hub.ReadyForCommands(request.RunnerID) {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		if err := hub.StartRun(r.Context(), request.RunnerID, &request.Spec); err != nil {
			http.Error(w, err.Error(), http.StatusConflict)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})

	listener, err := (&net.ListenConfig{}).Listen(ctx, "tcp", "127.0.0.1:"+port)
	if err != nil {
		fmt.Fprintln(os.Stderr, "server:", err)
		return 1
	}
	httpServer := &http.Server{Handler: mux, ReadHeaderTimeout: 10 * time.Second}
	go func() { <-ctx.Done(); _ = httpServer.Close() }()
	fmt.Println("ready")
	if err := httpServer.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
		fmt.Fprintln(os.Stderr, "server:", err)
		return 1
	}
	return 0
}

// serverProcess is the server as a separate process, killable with SIGKILL.
type serverProcess struct {
	URL  string
	cmd  *exec.Cmd
	done chan struct{}
}

// command is the program at path with args; the caller names the program.
func command(ctx context.Context, path string, args ...string) *exec.Cmd {
	cmd := exec.CommandContext(ctx, path)
	cmd.Args = append(cmd.Args, args...)
	return cmd
}

// freePort is a port nothing listens on now.
func freePort(t *testing.T) int {
	t.Helper()
	listener, err := (&net.ListenConfig{}).Listen(t.Context(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = listener.Close() }()
	return listener.Addr().(*net.TCPAddr).Port
}

// startServer starts the server on port over the database and waits until it listens.
func startServer(t *testing.T, dsn string, port int) *serverProcess {
	t.Helper()
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	cmd := command(context.Background(), exe)
	cmd.Env = append(os.Environ(), serverDSN+"="+dsn, serverPort+"="+strconv.Itoa(port))
	if dir := os.Getenv(subprocessCoverageDir); dir != "" {
		cmd.Env = append(cmd.Environ(), "GOCOVERDIR="+dir)
	}
	cmd.Stderr = os.Stderr
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	s := &serverProcess{URL: "http://127.0.0.1:" + strconv.Itoa(port), cmd: cmd, done: make(chan struct{})}
	go func() { _ = cmd.Wait(); close(s.done) }()
	t.Cleanup(s.stop)

	ready := make(chan error, 1)
	go func() {
		line, err := bufio.NewReader(stdout).ReadString('\n')
		if err == nil && line != "ready\n" {
			err = fmt.Errorf("the server said %q", line)
		}
		ready <- err
		_, _ = io.Copy(io.Discard, stdout)
	}()
	select {
	case err := <-ready:
		if err != nil {
			t.Fatalf("the server did not start: %v", err)
		}
	case <-time.After(60 * time.Second):
		t.Fatal("the server did not start in time")
	}
	return s
}

// stop lets the fixture close its listeners and write its coverage counters. Tests that
// require a crash still call kill explicitly before cleanup.
func (s *serverProcess) stop() {
	select {
	case <-s.done:
		return
	default:
	}
	_ = s.cmd.Process.Signal(syscall.SIGTERM)
	select {
	case <-s.done:
	case <-time.After(15 * time.Second):
		s.kill()
	}
}

// kill is a crash: no shutdown, no close frames, no last acks.
func (s *serverProcess) kill() {
	_ = s.cmd.Process.Signal(syscall.SIGKILL)
	<-s.done
}

// startRun dispatches a run to the runner, as the server does for an agent run.
func (s *serverProcess) startRun(t *testing.T, runnerID string, spec channel.RunSpec) {
	t.Helper()
	body, err := json.Marshal(map[string]any{"runnerId": runnerID, "spec": spec})
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(t.Context(), patience)
	defer cancel()
	until(t, "the runner to accept the run", patience, func() bool {
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.URL+"/test/start-run", bytes.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		response, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = response.Body.Close() }()
		switch response.StatusCode {
		case http.StatusServiceUnavailable:
			return false
		case http.StatusNoContent:
			return true
		default:
			text, _ := io.ReadAll(response.Body)
			t.Fatalf("the server answered %d: %s", response.StatusCode, text)
			return false
		}
	})
}

func TestStartRunWaitsForRegistration(t *testing.T) {
	var attempts atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			Spec channel.RunSpec
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil || request.Spec.RunID != "same-run" {
			t.Errorf("invalid run on attempt %d: %v", attempts.Load()+1, err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if attempts.Add(1) == 1 {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}))
	defer server.Close()

	process := &serverProcess{URL: server.URL}
	process.startRun(t, "runner", channel.RunSpec{RunID: "same-run"})
	if got := attempts.Load(); got != 2 {
		t.Errorf("dispatch attempts = %d, want 2", got)
	}
}
