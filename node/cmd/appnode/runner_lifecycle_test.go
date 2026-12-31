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

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"

	domainv1 "node/internal/gen/app/domain/v1"
	runnersv1 "node/internal/gen/app/runners/v1"
	"node/internal/gen/app/runners/v1/runnersv1connect"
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
	rpc := connect.NewServer()
	runnersv1connect.RegisterRunnerServiceHandler(rpc, enrollmentFixture{})
	connecthttp.Mount(mux, rpc)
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

type enrollmentFixture struct {
	runnersv1connect.UnimplementedRunnerServiceHandler
}

func (enrollmentFixture) EnrollRunner(context.Context, *runnersv1.EnrollRunnerRequest) (*runnersv1.EnrollRunnerResponse, error) {
	return &runnersv1.EnrollRunnerResponse{Runner: &domainv1.Runner{
		Id: "00000000-0000-4000-8000-000000000001", Name: "Fixture", Os: runner.CurrentOS(), HomeFolder: "~/Diwan", MaxConcurrency: 2, State: "offline",
	}}, nil
}
