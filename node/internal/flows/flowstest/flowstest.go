// Package flowstest is the conformance suite every workflow engine must pass (ADR-0026 point 4):
// restart in the middle of a workflow, a timer that fires after a restart, an approval that
// arrives late, cancellation, and at-least-once steps with idempotency keys. After every case the
// suite deletes the engine's history and checks that the state of record, in the node's
// PostgreSQL, is still right (ADR-0026 point 3).
package flowstest

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"node/internal/flows"
)

// Harness gives the suite an engine on one database, and a way to delete its history.
type Harness interface {
	// Open starts an engine that runs reg; running workflows continue on it.
	Open(ctx context.Context, reg flows.Registry) (flows.Engine, error)
	// Erase deletes everything the engine keeps (its history). The engine is closed.
	Erase(ctx context.Context) error
	// DB is the node's database, migrated to the latest version.
	DB() *pgxpool.Pool
}

// recordsTable is where the suite's steps write their state of record.
const recordsTable = `CREATE TABLE IF NOT EXISTS conformance_records (
	"workflow" text NOT NULL, "what" text NOT NULL, "key" text NOT NULL,
	"at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL)`

type record struct{ Workflow, What string }

// suite is one run: its engine, the steps' observations, and the expected record.
type suite struct {
	t       *testing.T
	h       Harness
	reg     flows.Registry
	engine  flows.Engine
	prefix  string
	mu      sync.Mutex
	keys    map[string][]string // flaky step: the key it saw on each attempt, by workflow
	expects map[record]int      // what the state of record must hold at the end
}

// Run runs every case against h.
func Run(t *testing.T, h Harness) {
	ctx := t.Context()
	if _, err := h.DB().Exec(ctx, recordsTable); err != nil {
		t.Fatal(err)
	}
	suffix := make([]byte, 4)
	_, _ = rand.Read(suffix)
	s := &suite{t: t, h: h, prefix: "c-" + hex.EncodeToString(suffix) + "-", keys: map[string][]string{}, expects: map[record]int{}}
	s.reg = s.registry()
	s.open()
	defer func() {
		if s.engine != nil {
			_ = s.engine.Close()
		}
	}()
	t.Run("restart in the middle of a workflow", s.restartInTheMiddle)
	t.Run("a timer that fires after a restart", s.timerAfterRestart)
	t.Run("an approval that arrives late", s.lateApproval)
	t.Run("cancellation", s.cancellation)
	t.Run("at-least-once steps with idempotency keys", s.atLeastOnce)
	t.Run("the state of record stands with the engine's history deleted", s.historyDeleted)
}

func (s *suite) open() {
	s.t.Helper()
	e, err := s.h.Open(s.t.Context(), s.reg)
	if err != nil {
		s.t.Fatalf("opening the engine: %v", err)
	}
	s.engine = e
}

// restart closes the engine, as a stopped or crashed node does, and opens a new one.
func (s *suite) restart(t *testing.T) time.Time {
	t.Helper()
	if err := s.engine.Close(); err != nil {
		t.Fatalf("closing the engine: %v", err)
	}
	s.engine = nil
	at := time.Now()
	s.open()
	return at
}

// --- the steps ---

type recordInput struct{ Workflow, What string }

func (s *suite) writeRecord(ctx context.Context, call flows.Call) ([]byte, error) {
	var in recordInput
	if err := json.Unmarshal(call.Input, &in); err != nil {
		return nil, flows.Permanent(err)
	}
	return flows.Once(ctx, s.h.DB(), "record", call, func(tx pgx.Tx) ([]byte, error) {
		_, err := tx.Exec(ctx, `INSERT INTO conformance_records ("workflow", "what", "key") VALUES ($1, $2, $3)`, in.Workflow, in.What, call.Key)
		return nil, err
	})
}

func (s *suite) registry() flows.Registry {
	return flows.Registry{
		Steps: []flows.Step{{Name: "record", Run: s.writeRecord}, {Name: "flaky", Run: s.flaky}},
		Definitions: []flows.Definition{
			{Name: "restart", Run: restartFlow},
			{Name: "timer", Run: timerFlow},
			{Name: "approval", Run: approval},
			{Name: "cancel", Run: cancelFlow},
			{Name: "idempotent", Run: idempotentFlow},
		},
	}
}

// flaky does its work and commits, then fails on its first attempt, as a node that crashes just
// after a write does: the engine runs it again.
func (s *suite) flaky(ctx context.Context, call flows.Call) ([]byte, error) {
	out, err := s.writeRecord(ctx, call)
	var in recordInput
	_ = json.Unmarshal(call.Input, &in)
	s.mu.Lock()
	s.keys[in.Workflow] = append(s.keys[in.Workflow], call.Key)
	s.mu.Unlock()
	if err == nil && call.Attempt == 1 {
		return nil, errors.New("flowstest: lost the answer after the write")
	}
	return out, err
}

// restartFlow records, waits for a signal (the engine restarts meanwhile), and records again.
func restartFlow(c flows.Context, in []byte) ([]byte, error) {
	id := string(in)
	if err := note(c, id, "before"); err != nil {
		return nil, err
	}
	if _, _, err := c.Await("continue", 0); err != nil {
		return nil, err
	}
	return []byte("done"), note(c, id, "after")
}

// timerFlow records, sleeps 3 s on a durable timer (the engine restarts meanwhile), records again.
func timerFlow(c flows.Context, in []byte) ([]byte, error) {
	id := string(in)
	if err := note(c, id, "before"); err != nil {
		return nil, err
	}
	if err := c.Sleep(3 * time.Second); err != nil {
		return nil, err
	}
	return nil, note(c, id, "after")
}

// cancelFlow records, sleeps an hour, and on cancellation records that it was cancelled, on a
// context the cancellation does not stop.
func cancelFlow(c flows.Context, in []byte) ([]byte, error) {
	id := string(in)
	if err := note(c, id, "started"); err != nil {
		return nil, err
	}
	err := c.Sleep(time.Hour)
	if errors.Is(err, flows.ErrCanceled) {
		if cerr := note(c.Detached(), id, "cancelled"); cerr != nil {
			return nil, cerr
		}
	}
	return nil, err
}

// idempotentFlow calls the flaky step once.
func idempotentFlow(c flows.Context, in []byte) ([]byte, error) {
	input, err := json.Marshal(recordInput{Workflow: string(in), What: "written"})
	if err != nil {
		return nil, err
	}
	_, err = c.Call("flaky", input)
	return nil, err
}

func note(c flows.Context, workflow, what string) error {
	input, err := json.Marshal(recordInput{Workflow: workflow, What: what})
	if err != nil {
		return err
	}
	_, err = c.Call("record", input)
	return err
}

// approval asks, reminds once when no answer comes within its deadline, then waits on.
func approval(c flows.Context, in []byte) ([]byte, error) {
	id := string(in)
	if err := c.SetQuery("state", []byte("waiting")); err != nil {
		return nil, err
	}
	if err := note(c, id, "asked"); err != nil {
		return nil, err
	}
	answer, ok, err := c.Await("approval", time.Second)
	if err != nil {
		return nil, err
	}
	if !ok {
		if err := note(c, id, "reminded"); err != nil {
			return nil, err
		}
		if answer, _, err = c.Await("approval", 0); err != nil {
			return nil, err
		}
	}
	if err := c.SetQuery("state", []byte("decided")); err != nil {
		return nil, err
	}
	return answer, note(c, id, "decided:"+string(answer))
}

// --- the cases ---

func (s *suite) restartInTheMiddle(t *testing.T) {
	ctx := t.Context()
	id := s.prefix + "restart"
	s.start(t, id, "restart")
	s.waitRecord(t, id, "before")
	s.restart(t)
	if err := s.engine.Signal(ctx, id, "continue", nil); err != nil {
		t.Fatalf("signal after the restart: %v", err)
	}
	if out, err := s.engine.Wait(ctx, id); err != nil || string(out) != "done" {
		t.Fatalf("Wait = %q, %v", out, err)
	}
	s.expect(id, "before", "after")
	s.checkRecords(t, id)
}

func (s *suite) timerAfterRestart(t *testing.T) {
	ctx := t.Context()
	id := s.prefix + "timer"
	s.start(t, id, "timer")
	s.waitRecord(t, id, "before")
	reopened := s.restart(t)
	if _, err := s.engine.Wait(ctx, id); err != nil {
		t.Fatalf("Wait: %v", err)
	}
	before, after := s.recordedAt(t, id, "before"), s.recordedAt(t, id, "after")
	if after.Sub(before) < 3*time.Second {
		t.Fatalf("the timer fired %v after it was set, before its 3 s", after.Sub(before))
	}
	if !after.After(reopened) {
		t.Fatalf("the step after the timer ran at %v, before the restart at %v", after, reopened)
	}
	s.expect(id, "before", "after")
	s.checkRecords(t, id)
}

func (s *suite) lateApproval(t *testing.T) {
	ctx := t.Context()
	id := s.prefix + "approval"
	s.start(t, id, "approval")
	s.waitRecord(t, id, "reminded") // past its deadline: late
	s.restart(t)                    // and later still: after a restart
	if state, err := s.engine.Query(ctx, id, "state"); err != nil || string(state) != "waiting" {
		t.Fatalf("Query(state) before the answer = %q, %v", state, err)
	}
	if err := s.engine.Signal(ctx, id, "approval", []byte("approved")); err != nil {
		t.Fatal(err)
	}
	if out, err := s.engine.Wait(ctx, id); err != nil || string(out) != "approved" {
		t.Fatalf("Wait = %q, %v", out, err)
	}
	if state, err := s.engine.Query(ctx, id, "state"); err != nil || string(state) != "decided" {
		t.Fatalf("Query(state) after the answer = %q, %v", state, err)
	}
	if _, err := s.engine.Query(ctx, id, "nothing"); !errors.Is(err, flows.ErrUnknownQuery) {
		t.Fatalf("Query of an unknown name = %v, want ErrUnknownQuery", err)
	}
	s.expect(id, "asked", "reminded", "decided:approved")
	s.checkRecords(t, id)
}

func (s *suite) cancellation(t *testing.T) {
	ctx := t.Context()
	id := s.prefix + "cancel"
	s.start(t, id, "cancel")
	s.waitRecord(t, id, "started")
	if err := s.engine.Cancel(ctx, id); err != nil {
		t.Fatal(err)
	}
	if _, err := s.engine.Wait(ctx, id); !errors.Is(err, flows.ErrCanceled) {
		t.Fatalf("Wait of a cancelled workflow = %v, want ErrCanceled", err)
	}
	if err := s.engine.Cancel(ctx, "no-such-workflow-"+s.prefix); !errors.Is(err, flows.ErrNotFound) {
		t.Fatalf("Cancel of an unknown id = %v, want ErrNotFound", err)
	}
	s.expect(id, "started", "cancelled")
	s.checkRecords(t, id)
}

func (s *suite) atLeastOnce(t *testing.T) {
	ctx := t.Context()
	id := s.prefix + "idempotent"
	s.start(t, id, "idempotent")
	// Starting the same id again does nothing.
	if err := s.engine.Start(ctx, id, "idempotent", []byte(id)); err != nil {
		t.Fatalf("a second Start of %s: %v", id, err)
	}
	if _, err := s.engine.Wait(ctx, id); err != nil {
		t.Fatalf("Wait: %v", err)
	}
	s.mu.Lock()
	attempts := append([]string(nil), s.keys[id]...)
	s.mu.Unlock()
	if len(attempts) < 2 {
		t.Fatalf("the step ran %d times, want at least 2 (it fails once after its write)", len(attempts))
	}
	for _, k := range attempts {
		if k != attempts[0] {
			t.Fatalf("the idempotency key changed between attempts: %v", attempts)
		}
	}
	s.expect(id, "written")
	s.checkRecords(t, id)
}

// historyDeleted closes the engine, deletes its history, and checks every case's record again;
// a new engine on the emptied history no longer knows the workflows.
func (s *suite) historyDeleted(t *testing.T) {
	ctx := t.Context()
	if err := s.engine.Close(); err != nil {
		t.Fatal(err)
	}
	s.engine = nil
	if err := s.h.Erase(ctx); err != nil {
		t.Fatalf("erasing the engine's history: %v", err)
	}
	s.mu.Lock()
	ids := map[string]bool{}
	for r := range s.expects {
		ids[r.Workflow] = true
	}
	s.mu.Unlock()
	for id := range ids {
		s.checkRecords(t, id)
	}
	s.open()
	if _, err := s.engine.Query(ctx, s.prefix+"approval", "state"); !errors.Is(err, flows.ErrNotFound) {
		t.Fatalf("Query after the history was deleted = %v, want ErrNotFound", err)
	}
}

// --- helpers ---

func (s *suite) start(t *testing.T, id, def string) {
	t.Helper()
	if err := s.engine.Start(t.Context(), id, def, []byte(id)); err != nil {
		t.Fatalf("Start %s: %v", def, err)
	}
}

func (s *suite) expect(id string, whats ...string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, w := range whats {
		s.expects[record{id, w}] = 1
	}
}

// checkRecords requires the state of record of workflow id to be exactly what is expected:
// each expected row once, and nothing else.
func (s *suite) checkRecords(t *testing.T, id string) {
	t.Helper()
	rows, err := s.h.DB().Query(t.Context(), `SELECT "what", count(*) FROM conformance_records WHERE "workflow" = $1 GROUP BY "what"`, id)
	if err != nil {
		t.Fatal(err)
	}
	got := map[string]int{}
	for rows.Next() {
		var what string
		var n int
		if err := rows.Scan(&what, &n); err != nil {
			t.Fatal(err)
		}
		got[what] = n
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	s.mu.Lock()
	want := map[string]int{}
	for r, n := range s.expects {
		if r.Workflow == id {
			want[r.What] = n
		}
	}
	s.mu.Unlock()
	if len(got) != len(want) {
		t.Fatalf("state of record of %s = %v, want %v", id, got, want)
	}
	for what, n := range want {
		if got[what] != n {
			t.Fatalf("state of record of %s = %v, want %v", id, got, want)
		}
	}
}

func (s *suite) waitRecord(t *testing.T, id, what string) {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), 2*time.Minute)
	defer cancel()
	for {
		var n int
		if err := s.h.DB().QueryRow(ctx, `SELECT count(*) FROM conformance_records WHERE "workflow" = $1 AND "what" = $2`, id, what).Scan(&n); err != nil {
			t.Fatalf("waiting for %s %s: %v", id, what, err)
		}
		if n > 0 {
			return
		}
		select {
		case <-ctx.Done():
			t.Fatalf("%s did not record %q in 2 minutes", id, what)
		case <-time.After(100 * time.Millisecond):
		}
	}
}

func (s *suite) recordedAt(t *testing.T, id, what string) time.Time {
	t.Helper()
	var at time.Time
	if err := s.h.DB().QueryRow(t.Context(), `SELECT "at" FROM conformance_records WHERE "workflow" = $1 AND "what" = $2`, id, what).Scan(&at); err != nil {
		t.Fatalf("%s %s: %v", id, what, err)
	}
	return at
}
