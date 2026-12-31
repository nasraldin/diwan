package runs

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"google.golang.org/protobuf/types/known/structpb"

	"node/internal/events"
	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/runner/channel"
	"node/internal/store"
	"node/internal/store/pgtest"
)

// The database cases carry apps/server/src/runs and apps/server/src/routes/runs.test.ts.

var cluster *pgtest.Cluster

func TestMain(m *testing.M) { os.Exit(runTests(m)) }

func runTests(m *testing.M) int {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()
	c, err := pgtest.Start(ctx)
	if err != nil {
		fmt.Fprintln(os.Stderr, "run tests need PostgreSQL and could not start it:", err)
		return 1
	}
	cluster = c
	code := m.Run()
	_ = c.Stop(context.Background())
	return code
}

func database(t *testing.T) *pgxpool.Pool {
	t.Helper()
	ctx := t.Context()
	suffix := make([]byte, 6)
	_, _ = rand.Read(suffix)
	name := "t_" + hex.EncodeToString(suffix)
	admin, err := pgx.Connect(ctx, cluster.DSN("postgres"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := admin.Exec(ctx, `CREATE DATABASE "`+name+`"`); err != nil {
		t.Fatal(err)
	}
	_ = admin.Close(ctx)
	conn, err := pgx.Connect(ctx, cluster.DSN(name))
	if err != nil {
		t.Fatal(err)
	}
	ms, err := store.Migrations()
	if err != nil {
		t.Fatal(err)
	}
	if _, err := store.Migrate(ctx, conn, ms); err != nil {
		t.Fatal(err)
	}
	_ = conn.Close(ctx)
	pool, err := pgxpool.New(ctx, cluster.DSN(name))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		pool.Close()
		if c, err := pgx.Connect(context.Background(), cluster.DSN("postgres")); err == nil {
			_, _ = c.Exec(context.Background(), `DROP DATABASE IF EXISTS "`+name+`" WITH (FORCE)`)
			_ = c.Close(context.Background())
		}
	})
	return pool
}

type world struct {
	pool    *pgxpool.Pool
	store   *Store
	log     *events.Log
	runners *channel.Store
	runner  string
	account string
}

func newWorld(t *testing.T) *world {
	t.Helper()
	pool := database(t)
	w := &world{
		pool: pool, store: &Store{DB: pool}, log: &events.Log{DB: pool}, runners: &channel.Store{DB: pool},
		runner: "00000000-0000-4000-8000-0000000000a1", account: "00000000-0000-4000-8000-0000000000a2",
	}
	if _, err := pool.Exec(t.Context(), `
		INSERT INTO runners (id, name, os, public_key, home_folder) VALUES ($1, 'Mac', 'macos', 'k', '/tmp')`, w.runner); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(t.Context(), `
		INSERT INTO provider_accounts (id, provider, kind, label, state, secret_ref, runner_id, tool)
		VALUES ($1, 'claude', 'localCli', 'Claude', 'active', 'claude-api', $2, 'claude-code')`, w.account, w.runner); err != nil {
		t.Fatal(err)
	}
	return w
}

func (w *world) create(t *testing.T, title, folder, prompt string) *Record {
	t.Helper()
	var record *Record
	err := w.store.InTx(t.Context(), func(tx events.Executor) error {
		created, err := w.store.Create(t.Context(), tx, NewRun{
			ID: randomID(t), RunnerID: w.runner, ProviderAccountID: w.account, Adapter: "claude-code",
			Title: title, Slug: Slugify(title, "run"), Workspace: "local", Project: Slugify(folder, "folder"),
			Folder: &folder, Prompt: prompt,
		})
		record = created
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	return record
}

func TestCreateGivesARunItsTaskKeyAndPublishes(t *testing.T) {
	w := newWorld(t)
	record := w.create(t, "Refund rules", "/tmp/Refund Rules", "Add the refund rules.")
	if record.Run.GetTaskKey() != "RUN-1" || record.Run.GetBranch() != "diwan/RUN-1-refund-rules" || record.Run.GetState() != "starting" {
		t.Fatalf("created = %s %s %s", record.Run.GetTaskKey(), record.Run.GetBranch(), record.Run.GetState())
	}
	if err := Publish(t.Context(), w.log, nil, record); err != nil {
		t.Fatal(err)
	}
}

func TestApplyEventsKeepsTheRowAndUsage(t *testing.T) {
	w := newWorld(t)
	record := w.create(t, "Refund rules", "/tmp/Refund Rules", "Add the refund rules.")
	id := record.Run.GetId()
	err := w.store.InTx(t.Context(), func(tx events.Executor) error {
		updated, err := w.store.ApplyEvents(t.Context(), tx, id, []*domainv1.RunEvent{
			runEvent(id, 0, "started", map[string]any{"adapter": "claude-code", "adapterVersion": "1"}),
			runEvent(id, 1, "usage", map[string]any{"inputTokens": 1, "outputTokens": 2, "cacheTokens": 3, "costUsd": 0.1, "exact": false}),
		})
		if err != nil {
			return err
		}
		if updated.GetState() != "running" || updated.GetUsage().GetInputTokens() != 1 || updated.GetUsage().GetCostUsd() != 0.1 {
			t.Fatalf("updated = %s %+v", updated.GetState(), updated.GetUsage())
		}
		again, err := w.store.ApplyEvents(t.Context(), tx, id, []*domainv1.RunEvent{
			runEvent(id, 1, "usage", map[string]any{"inputTokens": 1, "outputTokens": 2, "cacheTokens": 3, "costUsd": 0.1, "exact": false}),
		})
		if err != nil || again != nil {
			t.Fatalf("replay = %v %v", again, err)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	var cost *int64
	if err := w.pool.QueryRow(t.Context(), `SELECT cost_micro_usd FROM usage_records WHERE run_id = $1 AND seq = 1`, id).Scan(&cost); err != nil {
		t.Fatal(err)
	}
	if cost == nil || *cost != 100_000 {
		t.Fatalf("usage cost = %v", cost)
	}
}

func TestReconcileHelloPausesARunTheMachineNoLongerHas(t *testing.T) {
	w := newWorld(t)
	kept := w.create(t, "Kept", "/tmp/kept", "keep")
	lost := w.create(t, "Lost", "/tmp/lost", "lose")
	if err := recordRunnerEvents(t.Context(), w, lost.Run.GetId(), "running", runEvent(lost.Run.GetId(), 0, "activity", map[string]any{"summary": "working"})); err != nil {
		t.Fatal(err)
	}
	var stale []string
	err := w.store.InTx(t.Context(), func(tx events.Executor) error {
		var err error
		var updates []events.Event
		stale, updates, err = ReconcileHello(t.Context(), w.store, w.runner, []string{kept.Run.GetId()}, tx)
		if err != nil {
			return err
		}
		_, err = w.log.Append(t.Context(), tx, updates...)
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(stale) != 0 {
		t.Fatalf("stale = %v", stale)
	}
	got, err := w.store.Get(t.Context(), nil, lost.Run.GetId(), false)
	if err != nil {
		t.Fatal(err)
	}
	if got.Run.GetState() != "paused" || got.Run.GetPauseReason() != "machine_lost" || !got.Progress.MachineDone {
		t.Fatalf("lost = %s %s %v", got.Run.GetState(), got.Run.GetPauseReason(), got.Progress.MachineDone)
	}
	still, err := w.store.Get(t.Context(), nil, kept.Run.GetId(), false)
	if err != nil || still.Run.GetState() != "starting" {
		t.Fatalf("kept = %+v %v", still, err)
	}
}

func TestPauseRevokedPausesEveryActiveRun(t *testing.T) {
	w := newWorld(t)
	record := w.create(t, "Going", "/tmp/going", "go")
	err := w.store.InTx(t.Context(), func(tx events.Executor) error {
		updates, err := w.store.PauseRevoked(t.Context(), w.runner, tx)
		if err != nil {
			return err
		}
		_, err = w.log.Append(t.Context(), tx, updates...)
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	got, err := w.store.Get(t.Context(), nil, record.Run.GetId(), false)
	if err != nil {
		t.Fatal(err)
	}
	if got.Run.GetPauseReason() != "machine_revoked" || !got.Progress.MachineDone {
		t.Fatalf("revoked = %s %v", got.Run.GetPauseReason(), got.Progress.MachineDone)
	}
}

func TestPauseResumeAndStop(t *testing.T) {
	w := newWorld(t)
	hub := &fakeHub{}
	svc := &Service{Store: w.store, Runners: w.runners, Hub: hub, Events: w.log}
	folder := "/tmp/Refund Rules"
	started, err := svc.Start(t.Context(), StartInput{RunnerID: w.runner, ProviderAccountID: w.account, Title: "Refund rules", Folder: folder, Prompt: "Add the refund rules."})
	if err != nil {
		t.Fatal(err)
	}
	if len(hub.specs) != 1 || hub.specs[0].NewBranch == nil || !*hub.specs[0].NewBranch {
		t.Fatalf("spec = %+v", hub.specs)
	}
	paused, err := svc.Pause(t.Context(), started.Run.GetId())
	if err != nil {
		t.Fatal(err)
	}
	if paused.Run.GetState() != "paused" || paused.Run.GetPauseReason() != "requested" || paused.Progress.MachineDone {
		t.Fatalf("paused = %s %s done=%v", paused.Run.GetState(), paused.Run.GetPauseReason(), paused.Progress.MachineDone)
	}
	// The machine then says it paused, so the run can be continued.
	if err := w.store.InTx(t.Context(), func(tx events.Executor) error {
		_, err := w.store.ApplyEvents(t.Context(), tx, paused.Run.GetId(), []*domainv1.RunEvent{
			runEvent(paused.Run.GetId(), 0, "started", map[string]any{"adapter": "claude-code", "adapterVersion": "1"}),
			runEvent(paused.Run.GetId(), 1, "paused", map[string]any{"reason": "requested"}),
		})
		return err
	}); err != nil {
		t.Fatal(err)
	}
	continued, err := svc.Resume(t.Context(), paused.Run.GetId())
	if err != nil {
		t.Fatal(err)
	}
	if continued.Run.GetHandoffFrom() != paused.Run.GetId() || continued.Run.GetTaskKey() != paused.Run.GetTaskKey() {
		t.Fatalf("continued = %s from %s", continued.Run.GetTaskKey(), continued.Run.GetHandoffFrom())
	}
	if len(hub.specs) != 2 || hub.specs[1].NewBranch == nil || *hub.specs[1].NewBranch {
		t.Fatal("a continued run asked for a new branch")
	}
	if !strings.Contains(hub.specs[1].Prompt, "continues a paused run") {
		t.Fatal("the continuation prompt was not added")
	}
	stopped, err := svc.Stop(t.Context(), continued.Run.GetId())
	if err != nil {
		t.Fatal(err)
	}
	if stopped.Run.GetState() != "starting" {
		t.Fatalf("a stop the machine accepted is ended by its finished event, got %s", stopped.Run.GetState())
	}
}

func TestMachineRefusalFailsTheRun(t *testing.T) {
	w := newWorld(t)
	hub := &fakeHub{startErr: &channel.RunnerCommandFailedError{ErrorDetail: channel.RunnerCommandError{Code: "at_capacity", Message: "full"}}}
	svc := &Service{Store: w.store, Runners: w.runners, Hub: hub, Events: w.log}
	ctx := t.Context()
	_, err := svc.Start(ctx, StartInput{RunnerID: w.runner, ProviderAccountID: w.account, Title: "Refund rules", Folder: "/tmp/rules", Prompt: "go"})
	assertRefusal(t, err, 409, "run_refused")
	if len(hub.specs) != 1 {
		t.Fatalf("expected one start command, got %d", len(hub.specs))
	}
	id := hub.specs[0].RunID
	run, err := w.store.Get(ctx, nil, id, false)
	if err != nil || run == nil || run.Run.GetState() != "failed" || !run.Progress.MachineDone {
		t.Fatalf("refused run remained active: %v, %v", run, err)
	}
	page, err := w.log.List(ctx, 0, 10)
	if err != nil || len(page.Events) != 2 {
		t.Fatalf("expected a creation and failure event, got %d: %v", len(page.Events), err)
	}
	for index, state := range []string{"starting", "failed"} {
		event := page.Events[index]
		fields := event.GetPayload().GetFields()
		if event.GetType() != "run.updated" || fields["id"].GetStringValue() != id || fields["state"].GetStringValue() != state {
			t.Fatalf("expected a %s update for %s, got %v", state, id, event)
		}
	}
}

func TestResumeOfARemovedMachineIsRefused(t *testing.T) {
	w := newWorld(t)
	record := w.create(t, "Gone", "/tmp/gone", "go")
	reason := "machine_revoked"
	if _, err := w.store.SetState(t.Context(), nil, record.Run.GetId(), "paused", nil, StateChange{PauseReason: &reason, MachineDone: boolPtr(true)}); err != nil {
		t.Fatal(err)
	}
	svc := &Service{Store: w.store, Runners: w.runners, Hub: &fakeHub{}, Events: w.log}
	_, err := svc.Resume(t.Context(), record.Run.GetId())
	var refusal *Refusal
	if !errors.As(err, &refusal) || refusal.Code != "run_machine_removed" {
		t.Fatalf("err = %#v", err)
	}
}

func TestStopOfAPausedRunEndsItHere(t *testing.T) {
	w := newWorld(t)
	record := w.create(t, "Paused", "/tmp/paused", "go")
	reason := "requested"
	if _, err := w.store.SetState(t.Context(), nil, record.Run.GetId(), "paused", nil, StateChange{PauseReason: &reason, MachineDone: boolPtr(true)}); err != nil {
		t.Fatal(err)
	}
	hub := &fakeHub{}
	svc := &Service{Store: w.store, Runners: w.runners, Hub: hub, Events: w.log}
	stopped, err := svc.Stop(t.Context(), record.Run.GetId())
	if err != nil {
		t.Fatal(err)
	}
	if stopped.Run.GetState() != "cancelled" || !stopped.Progress.MachineDone {
		t.Fatalf("stopped = %s done=%v", stopped.Run.GetState(), stopped.Progress.MachineDone)
	}
	if hub.stopped {
		t.Fatal("a paused run was stopped on its machine")
	}
}

type fakeHub struct {
	startErr error
	pauseErr error
	stopErr  error
	specs    []*channel.RunSpec
	stopped  bool
}

func (h *fakeHub) StartRun(_ context.Context, _ string, spec *channel.RunSpec) error {
	h.specs = append(h.specs, spec)
	return h.startErr
}

func (h *fakeHub) PauseRun(context.Context, string) error { return h.pauseErr }

func (h *fakeHub) StopRun(context.Context, string) error {
	h.stopped = true
	return h.stopErr
}

func runEvent(id string, seq float64, kind string, payload map[string]any) *domainv1.RunEvent {
	body, err := structpb.NewStruct(payload)
	if err != nil {
		panic(err)
	}
	return &domainv1.RunEvent{RunId: id, Seq: seq, At: "2026-11-09T10:00:00.000Z", Type: kind, Payload: body}
}

func randomID(t *testing.T) string {
	t.Helper()
	raw := make([]byte, 16)
	if _, err := rand.Read(raw); err != nil {
		t.Fatal(err)
	}
	raw[6] = (raw[6] & 0x0f) | 0x40
	raw[8] = (raw[8] & 0x3f) | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", raw[0:4], raw[4:6], raw[6:8], raw[8:10], raw[10:16])
}

func TestR9RetryKeepsTheBranchAndExplainsTheFailure(t *testing.T) {
	w := newWorld(t)
	hub := &fakeHub{}
	svc := &Service{Store: w.store, Runners: w.runners, Hub: hub, Events: w.log}
	ctx := t.Context()
	first, err := svc.Start(ctx, StartInput{RunnerID: w.runner, ProviderAccountID: w.account, Title: "Refund rules", Folder: "/tmp/rules", Prompt: "Check refunds"})
	if err != nil {
		t.Fatal(err)
	}
	id := first.Run.GetId()
	if err := w.store.InTx(ctx, func(tx events.Executor) error {
		_, err := w.store.ApplyEvents(ctx, tx, id, []*domainv1.RunEvent{
			runEvent(id, 0, "started", map[string]any{"adapter": "claude-code", "adapterVersion": "1"}),
			runEvent(id, 1, "finished", map[string]any{"outcome": "failed"}),
		})
		return err
	}); err != nil {
		t.Fatal(err)
	}
	retry, err := svc.Resume(ctx, id)
	if err != nil {
		t.Fatal(err)
	}
	if retry.Run.GetHandoffFrom() != id || retry.Run.GetBranch() != first.Run.GetBranch() || len(hub.specs) != 2 {
		t.Fatal("retry lost its parent or branch")
	}
	original, next := hub.specs[0], hub.specs[1]
	if original.NewBranch == nil || !*original.NewBranch || next.NewBranch == nil || *next.NewBranch || next.RunID != retry.Run.GetId() {
		t.Fatal("only the first run should create the branch")
	}
	if !strings.HasPrefix(next.Prompt, original.Prompt) || !strings.Contains(next.Prompt, "retries a run that failed") {
		t.Fatal("retry did not explain the failed attempt")
	}
}

func TestRunProjectionRejectsGapAndCommitsReplayedUsageOnce(t *testing.T) {
	w := newWorld(t)
	ctx := t.Context()
	id := w.create(t, "Usage", "/tmp/usage", "work").Run.GetId()
	if _, err := w.pool.Exec(ctx, `UPDATE runs SET adapter='codex' WHERE id=$1`, id); err != nil {
		t.Fatal(err)
	}
	usage := func(seq float64, cost any, exact bool) *domainv1.RunEvent {
		return runEvent(id, seq, "usage", map[string]any{"inputTokens": 1, "outputTokens": 0, "cacheTokens": 0, "costUsd": cost, "exact": exact})
	}
	first, middle, last := usage(0, 0, false), usage(1, 0, true), usage(2, nil, false)
	err := w.store.InTx(ctx, func(tx events.Executor) error {
		_, err := w.store.ApplyEvents(ctx, tx, id, []*domainv1.RunEvent{first, last})
		return err
	})
	if err == nil {
		t.Fatal("committed a batch with a gap")
	}
	current, err := w.store.Get(ctx, nil, id, false)
	if err != nil || current.Progress.LastEventSeq != -1 || current.Progress.InputTokens != 0 {
		t.Fatalf("gap moved cursor: %v, %v", current, err)
	}
	if err := recordRunnerEvents(ctx, w, id, "starting", first, middle); err != nil {
		t.Fatal(err)
	}
	current, err = w.store.Get(ctx, nil, id, false)
	if err != nil || current.Progress.CostUnpriced || current.Run.GetUsage().CostUsd == nil {
		t.Fatalf("lost a zero price: %v, %v", current, err)
	}
	if err := recordRunnerEvents(ctx, w, id, "starting", first, middle, last); err != nil {
		t.Fatal(err)
	}
	current, err = w.store.Get(ctx, nil, id, false)
	if err != nil || current.Progress.LastEventSeq != 2 || current.Progress.InputTokens != 3 || !current.Progress.CostUnpriced || current.Run.GetUsage().CostUsd != nil {
		t.Fatalf("wrong replay: %v, %v", current, err)
	}
	var count, zeros, unknown int
	if err := w.pool.QueryRow(ctx, `SELECT count(*), count(*) FILTER (WHERE cost_micro_usd = 0), count(*) FILTER (WHERE cost_micro_usd IS NULL) FROM usage_records WHERE run_id=$1`, id).Scan(&count, &zeros, &unknown); err != nil || count != 3 || zeros != 2 || unknown != 1 {
		t.Fatalf("usage records: %d %d %d, %v", count, zeros, unknown, err)
	}
}
