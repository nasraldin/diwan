package channel

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
)

type runnerCommandCase struct {
	kind    string
	call    func() error
	wantRun string
	refusal bool
}

func TestRunnerCommandsRouteToTheOwnerAndReturnTheReply(t *testing.T) {
	env := newTestEnv(t, func(opts *HubOptions) { opts.CommandTimeout = 20 * time.Second })
	runner, _, client := onlineTestRunner(t, env)
	run := uuid.NewString()
	ctx := t.Context()
	if ok, err := env.store.AssignRun(ctx, nil, run, runner, "claude-code"); err != nil || !ok {
		t.Fatalf("assign run: %t, %v", ok, err)
	}

	for _, tc := range []runnerCommandCase{
		{"run.send", func() error { return env.hub.SendToRun(ctx, run, "continue work") }, run, false},
		{"run.pause", func() error { return env.hub.PauseRun(ctx, run) }, run, false},
		{"run.stop", func() error { return env.hub.StopRun(ctx, run) }, run, true},
		{"scan.request", func() error { return env.hub.RequestScan(ctx, runner) }, "", false},
	} {
		t.Run(tc.kind, func(t *testing.T) {
			assertRunnerReply(t, client, tc)
		})
	}
}

func assertRunnerReply(t *testing.T, client *mockClient, tc runnerCommandCase) {
	t.Helper()
	result := make(chan error, 1)
	go func() { result <- tc.call() }()
	got := receivedCommand(t, client, tc.kind)
	if tc.wantRun != "" && got["runId"] != tc.wantRun {
		t.Fatalf("unexpected run for %s: %v", tc.kind, got)
	}
	if tc.kind == "run.send" && got["message"] != "continue work" {
		t.Fatalf("message was not delivered: %v", got)
	}
	var reply any
	if tc.refusal {
		reply = map[string]any{"code": "unknown_run", "message": "runner no longer has this run"}
	}
	client.Send(map[string]any{"kind": "command.result", "commandId": got["commandId"], "error": reply})
	err := <-result
	var failed *RunnerCommandFailedError
	if tc.refusal {
		if !errors.As(err, &failed) || failed.ErrorDetail.Code != "unknown_run" {
			t.Fatalf("refused command returned %v", err)
		}
	} else if err != nil {
		t.Fatal(err)
	}
}

func TestRequestsForAnUnownedRunOrOfflineRunnerAreRefused(t *testing.T) {
	env := newTestEnv(t)
	ctx := t.Context()
	unowned := uuid.NewString()
	for _, call := range []func(context.Context, string) error{
		env.hub.PauseRun, env.hub.StopRun,
		func(ctx context.Context, run string) error { return env.hub.SendToRun(ctx, run, "continue") },
	} {
		var ownership *RunOwnershipError
		if err := call(ctx, unowned); !errors.As(err, &ownership) || ownership.RunID != unowned {
			t.Fatalf("unowned run returned %v", err)
		}
	}
	var unavailable *RunnerUnavailableError
	if err := env.hub.RequestScan(ctx, uuid.NewString()); !errors.As(err, &unavailable) {
		t.Fatalf("scan for offline runner returned %v", err)
	}
}

func TestUnansweredRunnerCommandTimesOut(t *testing.T) {
	env := newTestEnv(t, func(opts *HubOptions) { opts.CommandTimeout = 100 * time.Millisecond })
	runner, _, client := onlineTestRunner(t, env)
	result := make(chan error, 1)
	go func() { result <- env.hub.RequestScan(t.Context(), runner) }()
	command := receivedCommand(t, client, "scan.request")

	var timeout *RunnerCommandTimeoutError
	if err := <-result; !errors.As(err, &timeout) || timeout.CommandID != command["commandId"] {
		t.Fatalf("unanswered command returned %v", err)
	}
}

func TestDisconnectReleasesPendingRunnerCommand(t *testing.T) {
	env := newTestEnv(t, func(opts *HubOptions) { opts.CommandTimeout = 20 * time.Second })
	runner, _, client := onlineTestRunner(t, env)
	result := make(chan error, 1)
	go func() { result <- env.hub.RequestScan(t.Context(), runner) }()
	receivedCommand(t, client, "scan.request")
	client.Close()

	var unavailable *RunnerUnavailableError
	if err := <-result; !errors.As(err, &unavailable) || unavailable.RunnerID != runner {
		t.Fatalf("disconnected runner returned %v", err)
	}
}

func TestHeartbeatRequestsStopForAStaleRun(t *testing.T) {
	stale := uuid.NewString()
	env := newTestEnv(t, func(opts *HubOptions) {
		opts.OnRunnerHeartbeat = func(_ context.Context, _ string, active []string) ([]string, error) {
			if len(active) == 1 && active[0] == stale {
				return []string{stale}, nil
			}
			return nil, nil
		}
	})
	_, _, client := onlineTestRunner(t, env)
	client.Send(map[string]any{"kind": "heartbeat", "activeRuns": []string{stale}})
	stop := receivedCommand(t, client, "run.stop")
	if stop["runId"] != stale {
		t.Fatalf("stop targeted run %v, want %s", stop["runId"], stale)
	}
	client.Send(map[string]any{"kind": "command.result", "commandId": stop["commandId"], "error": nil})
}

func receivedCommand(t *testing.T, client *mockClient, kind string) map[string]any {
	t.Helper()
	var msg map[string]any
	err := client.Until(func() bool {
		client.mu.Lock()
		defer client.mu.Unlock()
		for _, candidate := range client.messages {
			if candidate["kind"] == kind {
				msg = candidate
				return true
			}
		}
		return false
	})
	if id, _ := msg["commandId"].(string); err != nil || id == "" {
		t.Fatalf("no command %s: %v", kind, err)
	}
	return msg
}
