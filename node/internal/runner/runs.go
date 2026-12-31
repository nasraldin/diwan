package runner

import (
	"context"
	"fmt"
	"log/slog"

	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/runner/channel"
	"node/internal/runner/home"
	"node/internal/runner/keystore"
	"node/internal/runner/outbox"
)

// Runs is what the daemon asks of the part that starts, steers and ends runs. Command methods
// return the reason the runner could not do what was asked, or nil when it did.
type Runs interface {
	// Recover closes the runs a previous process left open.
	Recover(ctx context.Context) error
	// Adapters are the agent adapters this runner has, for hello.
	Adapters() []*domainv1.RunnerAdapter
	// ActiveRuns are the IDs of the runs going on, for hello and heartbeats.
	ActiveRuns() []string
	ReserveStart(ctx context.Context, spec *channel.RunSpec) channel.PendingCommand
	Send(ctx context.Context, runID, message string) (*channel.RunnerCommandError, error)
	Pause(ctx context.Context, runID string) (*channel.RunnerCommandError, error)
	Stop(ctx context.Context, runID string) (*channel.RunnerCommandError, error)
	// Discard stops a run the server will never take events for, before its outbox is dropped.
	Discard(ctx context.Context, runID string) error
	// Redact removes the secret values injected into runs from text.
	Redact(text string) string
	// Shutdown pauses the runs so they checkpoint, and waits for their last events to reach
	// the outbox.
	Shutdown(ctx context.Context) error
}

// RunsEnv is what the daemon gives the part that manages runs.
type RunsEnv struct {
	Home           *home.Folder
	Outbox         *outbox.Outbox
	Secrets        keystore.Store
	Logger         *slog.Logger
	MachineName    string
	MaxConcurrency int
	AuthorizeRun   Authorizer
}

// NewRuns builds the run manager for a daemon.
type NewRuns func(RunsEnv) (Runs, error)

// NoRuns is the run manager of a runner that has no adapter: it holds no run, refuses every
// start with unknown_adapter and every other command with unknown_run, and has no secret to
// redact. It is what a daemon has until adapters are registered.
type NoRuns struct{}

// Recover has nothing to recover.
func (NoRuns) Recover(context.Context) error { return nil }

// Adapters is empty: no adapter is registered.
func (NoRuns) Adapters() []*domainv1.RunnerAdapter { return []*domainv1.RunnerAdapter{} }

// ActiveRuns is empty.
func (NoRuns) ActiveRuns() []string { return []string{} }

// ReserveStart refuses because no adapter is registered.
func (NoRuns) ReserveStart(_ context.Context, spec *channel.RunSpec) channel.PendingCommand {
	return func() (*channel.RunnerCommandError, error) {
		return &channel.RunnerCommandError{Code: "unknown_adapter", Message: fmt.Sprintf("This runner has no adapter named %q", spec.Adapter)}, nil
	}
}

// Send refuses: there is no such run here.
func (NoRuns) Send(_ context.Context, runID, _ string) (*channel.RunnerCommandError, error) {
	return unknownRun(runID), nil
}

// Pause refuses: there is no such run here.
func (NoRuns) Pause(_ context.Context, runID string) (*channel.RunnerCommandError, error) {
	return unknownRun(runID), nil
}

// Stop refuses: there is no such run here.
func (NoRuns) Stop(_ context.Context, runID string) (*channel.RunnerCommandError, error) {
	return unknownRun(runID), nil
}

// Discard has nothing to stop.
func (NoRuns) Discard(context.Context, string) error { return nil }

// Redact returns text as it is: no secret was injected.
func (NoRuns) Redact(text string) string { return text }

// Shutdown has nothing to wait for.
func (NoRuns) Shutdown(context.Context) error { return nil }

func unknownRun(runID string) *channel.RunnerCommandError {
	return &channel.RunnerCommandError{Code: "unknown_run", Message: fmt.Sprintf("This runner has no run %s", runID)}
}
