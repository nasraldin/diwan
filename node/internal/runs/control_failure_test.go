package runs

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"node/internal/events"
	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/runner/channel"
)

func TestResumeDispatchFailureLeavesOnlyTheSuccessorRetryable(t *testing.T) {
	for _, state := range []string{"paused", "failed"} {
		t.Run(state, func(t *testing.T) {
			w := newWorld(t)
			ctx := t.Context()
			run := w.create(t, "Continue", "/tmp/continue", "continue")
			id := run.Run.GetId()
			var extra StateChange
			var ended *time.Time
			extra.MachineDone = boolPtr(true)
			if state == "paused" {
				extra.PauseReason = strPtr("requested")
			} else {
				ended = ptrTime(time.Now())
			}
			if _, err := w.store.SetState(ctx, nil, id, state, ended, extra); err != nil {
				t.Fatal(err)
			}
			hub := &fakeHub{startErr: &channel.RunnerUnavailableError{RunnerID: w.runner}}
			svc := &Service{Store: w.store, Runners: w.runners, Hub: hub, Events: w.log}
			_, err := svc.Resume(ctx, id)
			assertRefusal(t, err, 502, "runner_unavailable")
			got, err := w.store.Get(ctx, nil, id, false)
			if err != nil || got == nil || got.Run.GetState() != "handed_off" || !got.Progress.MachineDone {
				t.Fatalf("source became retryable: %v, %v", got, err)
			}
			assertResumeFailureRecords(t, ctx, w, got, hub)
		})
	}
}

func assertResumeFailureRecords(t *testing.T, ctx context.Context, w *world, original *Record, hub *fakeHub) {
	t.Helper()
	if len(hub.specs) != 1 || hub.specs[0].RunID == original.Run.GetId() {
		t.Fatalf("expected a separate continuation, sent %d start commands", len(hub.specs))
	}
	attempted, err := w.store.Get(ctx, nil, hub.specs[0].RunID, false)
	if err != nil || attempted == nil || attempted.Run.GetState() != "failed" ||
		attempted.Run.GetHandoffFrom() != original.Run.GetId() {
		t.Fatalf("continuation has the wrong state or source: %v, %v", attempted, err)
	}
}

func TestResumeRequiresEvidenceBeforeReusingABranch(t *testing.T) {
	t.Run("before launch", func(t *testing.T) { checkResumeBranch(t, false) })
	t.Run("after launch", func(t *testing.T) { checkResumeBranch(t, true) })
}

func checkResumeBranch(t *testing.T, started bool) {
	w := newWorld(t)
	ctx := t.Context()
	id := w.create(t, "Before approval", "/tmp/approval", "do work").Run.GetId()
	var batch []*domainv1.RunEvent
	if started {
		batch = append(batch, runEvent(id, 0, "started", map[string]any{"adapter": "claude-code", "adapterVersion": "1"}))
	}
	batch = append(batch, runEvent(id, float64(len(batch)), "paused", map[string]any{"reason": "requested"}))
	if err := recordRunnerEvents(ctx, w, id, "paused", batch...); err != nil {
		t.Fatal(err)
	}
	hub := &fakeHub{startErr: &channel.RunnerUnavailableError{}}
	svc := &Service{Store: w.store, Runners: w.runners, Hub: hub, Events: w.log}
	_, err := svc.Resume(ctx, id)
	assertRefusal(t, err, 502, "runner_unavailable")
	hub.startErr = nil
	if _, err := svc.Resume(ctx, hub.specs[0].RunID); err != nil {
		t.Fatal(err)
	}
	for _, spec := range hub.specs {
		if spec.NewBranch == nil || *spec.NewBranch == started || (!started && spec.Prompt != "do work") {
			t.Fatalf("wrong branch or instructions after an unstarted retry: %+v", spec)
		}
	}
}

func TestStopRecordsWhetherTheRunnerStillHasTheRun(t *testing.T) {
	for _, tc := range []struct {
		name string
		err  error
		done bool
	}{
		{"offline", &channel.RunnerUnavailableError{}, false},
		{"no answer", &channel.RunnerCommandTimeoutError{}, false},
		{"runner no longer has it", &channel.RunnerCommandFailedError{ErrorDetail: channel.RunnerCommandError{Code: "unknown_run"}}, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			w := newWorld(t)
			r := w.create(t, "Stop", "/tmp/stop", "stop")
			id := r.Run.GetId()
			svc := &Service{Store: w.store, Runners: w.runners, Hub: &fakeHub{stopErr: tc.err}, Events: w.log}
			// Before the first event, a missing stop reply cannot prove Start won't arrive later.
			_, err := svc.Stop(t.Context(), id)
			assertRefusal(t, err, 502, "runner_unavailable")
			pending, err := w.store.Get(t.Context(), nil, id, false)
			if err != nil || pending.Run.GetState() != "starting" || pending.Progress.MachineDone {
				t.Fatalf("stop prematurely settled the dispatch: %v, %v", pending, err)
			}
			if err := recordRunnerEvents(t.Context(), w, id, "running", runEvent(id, 0, "activity", map[string]any{"summary": "working"})); err != nil {
				t.Fatal(err)
			}
			got, err := svc.Stop(t.Context(), r.Run.GetId())
			if err != nil || got.Run.GetState() != "cancelled" || got.Progress.MachineDone != tc.done {
				t.Fatalf("stop result = %v, %v", got, err)
			}
			_, err = svc.Stop(t.Context(), r.Run.GetId())
			assertRefusal(t, err, 409, "run_not_active")
			_, err = svc.Stop(t.Context(), randomID(t))
			assertRefusal(t, err, 404, "not_found")
		})
	}
}

func TestPauseRecordsARunTheMachineNoLongerHas(t *testing.T) {
	for _, tc := range []struct {
		name string
		err  error
	}{
		{"already gone", &channel.RunnerCommandFailedError{ErrorDetail: channel.RunnerCommandError{Code: "unknown_run"}}},
		{"ownership gone", &channel.RunOwnershipError{}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			w := newWorld(t)
			ctx := t.Context()
			run := w.create(t, "Pause", "/tmp/pause", "pause")
			id := run.Run.GetId()
			if err := recordRunnerEvents(ctx, w, id, "running", runEvent(id, 0, "activity", map[string]any{"summary": "working"})); err != nil {
				t.Fatal(err)
			}
			svc := &Service{Store: w.store, Runners: w.runners, Hub: &fakeHub{pauseErr: tc.err}, Events: w.log}
			if _, err := svc.Pause(ctx, id); err != nil {
				t.Fatal(err)
			}
			saved, err := w.store.Get(ctx, nil, id, false)
			if err != nil || saved == nil {
				t.Fatalf("read run after pause: %v", err)
			}
			if saved.Run.GetState() != "paused" || saved.Run.GetPauseReason() != "machine_lost" || !saved.Progress.MachineDone {
				t.Fatalf("lost run did not become resumable: %v", saved)
			}
			_, err = svc.Pause(ctx, id)
			assertRefusal(t, err, 409, "run_already_paused")
		})
	}
}

func TestRefusingAPauseKeepsTheRunActive(t *testing.T) {
	w := newWorld(t)
	ctx := t.Context()
	run := w.create(t, "Pause refused", "/tmp/pause-refused", "pause")
	id := run.Run.GetId()
	refused := &channel.RunnerCommandFailedError{ErrorDetail: channel.RunnerCommandError{Code: "checkpoint_failed"}}
	svc := &Service{Store: w.store, Runners: w.runners, Hub: &fakeHub{pauseErr: refused}, Events: w.log}
	_, err := svc.Pause(ctx, id)
	assertRefusal(t, err, 409, "run_refused")
	saved, err := w.store.Get(ctx, nil, id, false)
	if err != nil || saved == nil {
		t.Fatalf("read run after pause refusal: %v", err)
	}
	if saved.Run.GetState() != run.Run.GetState() || saved.Progress.MachineDone {
		t.Fatalf("refusal changed the run: %v", saved)
	}
}

func TestConcurrentResumeOnlyHandsOffOnce(t *testing.T) {
	w := newWorld(t)
	ctx := t.Context()
	original := w.create(t, "Resume once", "/tmp/resume-once", "resume")
	id := original.Run.GetId()
	hub := &fakeHub{}
	svc := &Service{Store: w.store, Runners: w.runners, Hub: hub, Events: w.log}
	if _, err := svc.Pause(ctx, id); err != nil {
		t.Fatal(err)
	}
	_, err := svc.Resume(ctx, id)
	assertRefusal(t, err, 409, "run_still_stopping")
	if len(hub.specs) != 0 {
		t.Fatal("dispatch happened before the machine saved its checkpoint")
	}
	err = w.store.InTx(ctx, func(tx events.Executor) error {
		_, err := w.store.ApplyEvents(ctx, tx, id, []*domainv1.RunEvent{
			runEvent(id, 0, "paused", map[string]any{"reason": "requested"}),
		})
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	type attempt struct {
		record *Record
		err    error
	}
	results := make(chan attempt, 2)
	resume := func() {
		record, err := svc.Resume(ctx, id)
		results <- attempt{record, err}
	}
	go resume()
	go resume()
	first, second := <-results, <-results
	if first.err != nil {
		first, second = second, first
	}
	if first.err != nil || first.record == nil || first.record.Run.GetHandoffFrom() != id ||
		first.record.Run.GetTaskKey() != original.Run.GetTaskKey() {
		t.Fatalf("continuation = %v, %v", first.record, first.err)
	}
	assertRefusal(t, second.err, 409, "run_not_active")
	saved, err := w.store.Get(ctx, nil, id, false)
	if err != nil || saved == nil || saved.Run.GetState() != "handed_off" {
		t.Fatalf("source run = %v, %v", saved, err)
	}
	if len(hub.specs) != 1 || hub.specs[0].RunID != first.record.Run.GetId() {
		t.Fatalf("expected exactly one dispatch, got %d", len(hub.specs))
	}
}

func assertRefusal(t *testing.T, err error, status int, code string) {
	t.Helper()
	var refusal *Refusal
	if !errors.As(err, &refusal) || refusal.Code != code || refusal.Status != status {
		t.Fatalf("refusal = %v, want %d %s", err, status, code)
	}
}

func TestListEventsPaginatesOnlyTheSelectedRun(t *testing.T) {
	w := newWorld(t)
	ctx := t.Context()
	id := w.create(t, "Selected", "/tmp/selected", "work").Run.GetId()
	other := w.create(t, "Other", "/tmp/other", "work").Run.GetId()
	activity := func(run string, seq float64) events.Event {
		return events.Event{Type: "run.event", Payload: runEvent(run, seq, "started", map[string]any{
			"adapter": "claude-code", "adapterVersion": "1",
		})}
	}
	if _, err := w.log.Append(ctx, nil, activity(id, 0), activity(other, 0), activity(id, 1), activity(id, 2)); err != nil {
		t.Fatal(err)
	}
	assertEventPage(t, w.store, id, -1, -1, pageWant{0, -1, true})
	assertEventPage(t, w.store, id, -1, 2, pageWant{2, 1, true})
	assertEventPage(t, w.store, id, 1, 2, pageWant{1, 2, false})
	assertEventPage(t, w.store, id, 2, 2, pageWant{0, 2, false})
}

type pageWant struct {
	count int
	last  int64
	more  bool
}

func assertEventPage(t *testing.T, store *Store, id string, after int64, limit int, want pageWant) {
	t.Helper()
	page, err := store.ListEvents(t.Context(), id, after, limit)
	if err != nil || len(page.Events) != want.count || page.LastSeq != want.last || page.HasMore != want.more {
		t.Fatalf("events after %d: %v, %v", after, page, err)
	}
	for i, event := range page.Events {
		if event.GetRunId() != id || int64(event.GetSeq()) != after+1+int64(i) {
			t.Fatalf("unexpected event on page: %v", event)
		}
	}
}

type completedCommandHub struct {
	fakeHub
	complete func(context.Context, string) error
}

func (h *completedCommandHub) PauseRun(ctx context.Context, id string) error {
	return h.complete(ctx, id)
}

func (h *completedCommandHub) StopRun(ctx context.Context, id string) error {
	return h.complete(ctx, id)
}

func TestRunControlPreservesACompletionRecordedWhileTheRunnerWasAnswering(t *testing.T) {
	t.Run("pause", func(t *testing.T) { assertControlPreservesCompletion(t, (*Service).Pause) })
	t.Run("stop", func(t *testing.T) { assertControlPreservesCompletion(t, (*Service).Stop) })
}

func assertControlPreservesCompletion(t *testing.T, command func(*Service, context.Context, string) (*Record, error)) {
	t.Helper()
	w := newWorld(t)
	run := w.create(t, "Finish pending control", "/tmp/finish", "finish")
	id := run.Run.GetId()
	hub := &completedCommandHub{complete: func(ctx context.Context, id string) error {
		if err := recordRunnerEvents(ctx, w, id, "succeeded",
			runEvent(id, 0, "finished", map[string]any{"outcome": "succeeded"}),
		); err != nil {
			return err
		}
		return &channel.RunnerCommandFailedError{ErrorDetail: channel.RunnerCommandError{Code: "unknown_run"}}
	}}
	svc := &Service{Store: w.store, Runners: w.runners, Hub: hub, Events: w.log}
	got, err := command(svc, t.Context(), id)
	if err != nil {
		t.Fatal(err)
	}
	if got.Run.GetState() != "succeeded" || !got.Progress.MachineDone {
		t.Fatalf("command returned state %q with machine done %t", got.Run.GetState(), got.Progress.MachineDone)
	}
	saved, err := w.store.Get(t.Context(), nil, id, false)
	if err != nil || saved == nil || saved.Run.GetState() != "succeeded" {
		t.Fatalf("completion was overwritten: %v, %v", saved, err)
	}
}

func TestStopKeepsTheMachineCheckpointReportedBeforeTheCommandTimesOut(t *testing.T) {
	w := newWorld(t)
	run := w.create(t, "Stop during checkpoint", "/tmp/stop-checkpoint", "stop")
	id := run.Run.GetId()
	hub := &completedCommandHub{complete: func(ctx context.Context, id string) error {
		if err := recordRunnerEvents(ctx, w, id, "paused",
			runEvent(id, 0, "checkpoint", map[string]any{"sha": "b04841a23b5bc901d40d68cf76fa6bad279927a1"}),
			runEvent(id, 1, "paused", map[string]any{"reason": "requested"}),
		); err != nil {
			return err
		}
		return &channel.RunnerCommandTimeoutError{}
	}}
	svc := &Service{Store: w.store, Runners: w.runners, Hub: hub, Events: w.log}
	got, err := svc.Stop(t.Context(), id)
	if err != nil {
		t.Fatal(err)
	}
	if got.Run.GetState() != "cancelled" || !got.Progress.MachineDone {
		t.Fatalf("stop lost confirmation that the machine finished: %q, machine done %t", got.Run.GetState(), got.Progress.MachineDone)
	}
	if got.Progress.CheckpointSHA == "" {
		t.Fatal("stop lost the recorded checkpoint")
	}
}

func recordRunnerEvents(ctx context.Context, w *world, id, want string, received ...*domainv1.RunEvent) error {
	return w.store.InTx(ctx, func(tx events.Executor) error {
		projected, err := w.store.ApplyEvents(ctx, tx, id, received)
		if err != nil {
			return err
		}
		if projected.GetState() != want {
			return fmt.Errorf("runner events projected %q, want %q", projected.GetState(), want)
		}
		return nil
	})
}

func checkUnansweredStartOnReconnect(t *testing.T, w *world) {
	t.Helper()
	ctx := t.Context()
	if err := w.store.InTx(ctx, func(tx events.Executor) error {
		_, updates, err := ReconcileHello(ctx, w.store, w.runner, nil, tx)
		if len(updates) != 0 {
			t.Fatal("a reconnect alone released an outstanding dispatch")
		}
		return err
	}); err != nil {
		t.Fatal(err)
	}
}

func TestUnansweredStartKeepsItsIdentityUntilRunnerEvidence(t *testing.T) {
	for _, failure := range []error{&channel.RunnerCommandTimeoutError{}, &channel.RunnerUnavailableError{Sent: true}} {
		t.Run(fmt.Sprintf("%T", failure), func(t *testing.T) {
			w := newWorld(t)
			ctx := t.Context()
			hub := &fakeHub{startErr: failure, pauseErr: &channel.RunnerCommandFailedError{ErrorDetail: channel.RunnerCommandError{Code: "unknown_run"}}}
			svc := &Service{Store: w.store, Runners: w.runners, Hub: hub, Events: w.log}
			run, err := svc.Start(ctx, StartInput{RunnerID: w.runner, ProviderAccountID: w.account, Title: "Hold", Folder: "/tmp/hold", Prompt: "work"})
			if err != nil || run.Run.GetState() != "starting" || run.Progress.MachineDone {
				t.Fatalf("unknown start = %v, %v", run, err)
			}
			id := run.Run.GetId()
			checkUnansweredStartOnReconnect(t, w)
			_, err = svc.Pause(ctx, id)
			assertRefusal(t, err, 502, "runner_unavailable")
			_, err = svc.Resume(ctx, id)
			assertRefusal(t, err, 409, "run_not_paused")
			if len(hub.specs) != 1 || hub.specs[0].RunID != id {
				t.Fatal("started more than one execution")
			}
			if err := recordRunnerEvents(ctx, w, id, "succeeded", runEvent(id, 0, "finished", map[string]any{"outcome": "succeeded"})); err != nil {
				t.Fatal(err)
			}
		})
	}
}

func TestUnansweredResumeKeepsItsParentHandedOff(t *testing.T) {
	w := newWorld(t)
	ctx := t.Context()
	id := w.create(t, "Hold", "/tmp/hold", "work").Run.GetId()
	if err := recordRunnerEvents(ctx, w, id, "paused", runEvent(id, 0, "paused", map[string]any{"reason": "requested"})); err != nil {
		t.Fatal(err)
	}
	hub := &fakeHub{startErr: &channel.RunnerCommandTimeoutError{}}
	svc := &Service{Store: w.store, Runners: w.runners, Hub: hub, Events: w.log}
	child, err := svc.Resume(ctx, id)
	if err != nil || child.Progress.MachineDone || child.Run.GetState() != "starting" {
		t.Fatalf("successor = %v, %v", child, err)
	}
	_, err = svc.Resume(ctx, id)
	assertRefusal(t, err, 409, "run_not_active")
	_, err = svc.Resume(ctx, child.Run.GetId())
	assertRefusal(t, err, 409, "run_not_paused")
	if len(hub.specs) != 1 {
		t.Fatal("handed off twice")
	}
}

func (h *completedCommandHub) StartRun(ctx context.Context, _ string, spec *channel.RunSpec) error {
	h.specs = append(h.specs, spec)
	return h.complete(ctx, spec.RunID)
}

func TestLateStartOutcomeCannotOverwriteCompletion(t *testing.T) {
	for _, late := range []error{&channel.RunnerCommandTimeoutError{}, &channel.RunnerCommandFailedError{ErrorDetail: channel.RunnerCommandError{Code: "at_capacity"}}} {
		t.Run(fmt.Sprintf("%T", late), func(t *testing.T) {
			w := newWorld(t)
			ctx := t.Context()
			hub := &completedCommandHub{complete: func(ctx context.Context, id string) error {
				if err := recordRunnerEvents(ctx, w, id, "succeeded", runEvent(id, 0, "finished", map[string]any{"outcome": "succeeded"})); err != nil {
					return err
				}
				return late
			}}
			svc := &Service{Store: w.store, Runners: w.runners, Hub: hub, Events: w.log}
			result, err := svc.Start(ctx, StartInput{RunnerID: w.runner, ProviderAccountID: w.account, Title: "Finish", Folder: "/tmp/finish", Prompt: "work"})
			if err != nil || len(hub.specs) != 1 || result.Run.GetState() != "succeeded" {
				t.Fatalf("start did not return the committed result: %v, %v", result, err)
			}
			id := hub.specs[0].RunID
			current, err := w.store.Get(ctx, nil, id, false)
			if err != nil || current.Run.GetState() != "succeeded" || !current.Progress.MachineDone {
				t.Fatalf("lost completion: %v, %v", current, err)
			}
			_, err = svc.Resume(ctx, id)
			assertRefusal(t, err, 409, "run_not_active")
		})
	}
}
