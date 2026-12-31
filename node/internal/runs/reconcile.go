package runs

import (
	"context"

	"node/internal/events"
)

// endedStates are the states a run does not leave.
var endedStates = []string{"handed_off", "succeeded", "failed", "cancelled"}

// ReconcileHello applies a machine's hello (docs/03 §2.4). Each run the server still expects
// there, which sent progress but no last event and that the machine does not have, becomes paused
// (machine_lost), or, when the owner already paused it, just has its machine marked done.
// Events the machine still holds are applied after the hello, so a paused or finished it stored
// before stopping still wins. The caller publishes the updates in its transaction and stops
// the stale runs on the machine after commit.
func ReconcileHello(ctx context.Context, store *Store, runnerID string, active []string, tx events.Executor) (stale []string, updates []events.Event, err error) {
	has := map[string]bool{}
	for _, id := range active {
		has[id] = true
	}
	unsettled, err := store.UnsettledOn(ctx, tx, runnerID)
	if err != nil {
		return nil, nil, err
	}
	for _, record := range unsettled {
		// A missing start can still be executing on the previous connection.
		if has[record.Run.GetId()] || record.Progress.LastEventSeq < 0 {
			continue
		}
		reason := "machine_lost"
		if record.Run.GetState() == "paused" {
			reason = record.Progress.PauseReason
			if reason == "" {
				reason = "requested"
			}
		}
		updated, err := store.SetState(ctx, tx, record.Run.GetId(), "paused", nil, StateChange{
			PauseReason: &reason, MachineDone: boolPtr(true),
		})
		if err != nil {
			return nil, nil, err
		}
		updates = append(updates, events.Event{Type: "run.updated", Payload: updated.Run})
	}
	stale, err = store.EndedRunning(ctx, tx, runnerID, active)
	return stale, updates, err
}

// EndedRunning returns the runs a machine says it still has that ended here. Used on hello and
// on every heartbeat.
func (s *Store) EndedRunning(ctx context.Context, tx events.Executor, runnerID string, active []string) ([]string, error) {
	if len(active) == 0 {
		return nil, nil
	}
	rows, err := execOf(s.DB, tx).Query(ctx, `
		SELECT id::text FROM runs
		WHERE runner_id = $1 AND id = ANY($2::uuid[]) AND state = ANY($3::text[])`,
		runnerID, active, endedStates)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

// PauseRevoked pauses every run still going on a machine that was removed: it can never report
// again, and the runs can be stopped here. The caller publishes the updates in its transaction.
func (s *Store) PauseRevoked(ctx context.Context, runnerID string, tx events.Executor) ([]events.Event, error) {
	active, err := s.ActiveOn(ctx, tx, runnerID)
	if err != nil {
		return nil, err
	}
	updates := make([]events.Event, 0, len(active))
	reason := "machine_revoked"
	for _, record := range active {
		updated, err := s.SetState(ctx, tx, record.Run.GetId(), "paused", nil, StateChange{
			PauseReason: &reason, MachineDone: boolPtr(true),
		})
		if err != nil {
			return nil, err
		}
		updates = append(updates, events.Event{Type: "run.updated", Payload: updated.Run})
	}
	return updates, nil
}

func boolPtr(value bool) *bool { return &value }
