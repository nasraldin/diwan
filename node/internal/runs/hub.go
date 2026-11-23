package runs

import (
	"context"

	"node/internal/events"
	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/runner/channel"
)

// Wire sets the hub callbacks that keep each run's row in step with the events its machine
// sends, and that reconcile a machine's hello and heartbeats.
func Wire(opts *channel.HubOptions, store *Store, log *events.Log) {
	opts.OnRunEvents = func(ctx context.Context, runID string, evts []*domainv1.RunEvent, tx channel.Executor) error {
		run, err := store.ApplyEvents(ctx, tx, runID, evts)
		if err != nil || run == nil || log == nil {
			return err
		}
		_, err = log.Append(ctx, tx, events.Event{Type: "run.updated", Payload: run})
		return err
	}
	opts.OnRunnerHello = func(ctx context.Context, runnerID string, active []string, tx channel.Executor) ([]string, error) {
		return ReconcileHello(ctx, store, log, runnerID, active, tx)
	}
	opts.OnRunnerHeartbeat = func(ctx context.Context, runnerID string, active []string) ([]string, error) {
		return store.EndedRunning(ctx, nil, runnerID, active)
	}
}

// OnRevoked is the runner service's callback: a removed machine's runs pause.
func OnRevoked(store *Store, log *events.Log) func(ctx context.Context, runnerID string, tx channel.Executor) error {
	return func(ctx context.Context, runnerID string, tx channel.Executor) error {
		return PauseRevoked(ctx, store, log, runnerID, tx)
	}
}
