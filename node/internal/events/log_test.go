package events

import (
	"errors"
	"slices"
	"sync"
	"testing"
	"time"

	domainv1 "node/internal/gen/app/domain/v1"
)

// The cases of apps/server/src/events/log.test.ts, carried by name. Its "events table is
// append-only" case is node/internal/store's TestEventsAreAppendOnly.

func TestAppend(t *testing.T) {
	t.Run("assigns seq and at, and returns the published shape", appendCase1)
	t.Run("hands out gapless seqs in commit order under concurrent appends", appendCase2)
	t.Run("writes a replayed run event once and returns the stored copy", appendCase3)
	t.Run("keeps runs apart: the same run seq in two runs are two events", appendCase4)
	t.Run("commits with the caller's transaction and leaves no gap when it rolls back", appendCase5)
	t.Run("takes several appends in one caller transaction, in order", appendCase6)
	t.Run("refuses an event that does not match its contract, writing nothing", appendCase7)
	t.Run("returns an empty list for an empty append", appendCase8)
}

func appendCase1(t *testing.T) {
	l := &Log{DB: database(t)}
	out, err := l.Append(t.Context(), nil, device("MacBook"))
	if err != nil {
		t.Fatal(err)
	}
	e := out[0]
	at, perr := time.Parse(time.RFC3339Nano, e.GetAt())
	if len(out) != 1 || e.GetSeq() != 1 || e.GetType() != "device.updated" || perr != nil || time.Since(at) > time.Minute {
		t.Fatalf("%v (at: %v)", out, perr)
	}
	if name := e.GetPayload().GetFields()["name"].GetStringValue(); name != "MacBook" {
		t.Fatalf("payload %v", e.GetPayload())
	}
	// revokedAt is nullable: written as null, as packages/contracts writes it.
	if _, ok := e.GetPayload().GetFields()["revokedAt"]; !ok {
		t.Fatalf("revokedAt left out: %v", e.GetPayload())
	}
}

func appendCase2(t *testing.T) {
	l := &Log{DB: database(t)}
	const writers, each = 8, 10
	var wg sync.WaitGroup
	errs := make(chan error, writers)
	for range writers {
		wg.Go(func() {
			for range each {
				if _, err := l.Append(t.Context(), nil, device("burst")); err != nil {
					errs <- err
					return
				}
			}
		})
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Fatal(err)
	}
	page, err := l.List(t.Context(), 0, 500)
	if err != nil {
		t.Fatal(err)
	}
	want := make([]int64, writers*each)
	for i := range want {
		want[i] = int64(i + 1)
	}
	if got := seqs(page.Events); !slices.Equal(got, want) {
		t.Fatalf("seqs %v", got)
	}
	// Commit order: each event's time is no earlier than the one before it.
	for i := 1; i < len(page.Events); i++ {
		if page.Events[i].GetAt() < page.Events[i-1].GetAt() {
			t.Fatalf("seq %d at %s is before seq %d at %s", i+1, page.Events[i].GetAt(), i, page.Events[i-1].GetAt())
		}
	}
}

func appendCase3(t *testing.T) {
	l := &Log{DB: database(t)}
	first, err := l.Append(t.Context(), nil, runEvent(t, runA, 1, "first"))
	if err != nil {
		t.Fatal(err)
	}
	again, err := l.Append(t.Context(), nil, runEvent(t, runA, 1, "replayed"), runEvent(t, runA, 2, "next"))
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(seqs(again), []int64{1, 2}) || again[0].GetPayload().GetFields()["payload"].GetStructValue().GetFields()["summary"].GetStringValue() != "first" {
		t.Fatalf("the stored copy is returned for the replay: %v", again)
	}
	if first[0].GetAt() != again[0].GetAt() {
		t.Fatalf("not the stored copy: %v vs %v", first[0], again[0])
	}
	head, _ := l.Head(t.Context())
	if head != 2 {
		t.Fatalf("head %d", head)
	}
}

func appendCase4(t *testing.T) {
	l := &Log{DB: database(t)}
	out, err := l.Append(t.Context(), nil, runEvent(t, runA, 1, "a"), runEvent(t, runB, 1, "b"))
	if err != nil || !slices.Equal(seqs(out), []int64{1, 2}) {
		t.Fatalf("%v %v", out, err)
	}
}

func appendCase5(t *testing.T) {
	pool := database(t)
	l := &Log{DB: pool}
	ctx := t.Context()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := l.Append(ctx, tx, device("rolled back")); err != nil {
		t.Fatal(err)
	}
	_ = tx.Rollback(ctx)
	tx, err = pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := l.Append(ctx, tx, device("committed")); err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	page, err := l.List(ctx, 0, 10)
	if err != nil || !slices.Equal(seqs(page.Events), []int64{1}) || page.Events[0].GetPayload().GetFields()["name"].GetStringValue() != "committed" {
		t.Fatalf("%v %v", page, err)
	}
}

func appendCase6(t *testing.T) {
	pool := database(t)
	l := &Log{DB: pool}
	ctx := t.Context()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	a, err := l.Append(ctx, tx, device("one"))
	if err != nil {
		t.Fatal(err)
	}
	b, err := l.Append(ctx, tx, device("two"), device("three"))
	if err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	if got := seqs(append(a, b...)); !slices.Equal(got, []int64{1, 2, 3}) {
		t.Fatalf("%v", got)
	}
}

func appendCase7(t *testing.T) {
	l := &Log{DB: database(t)}
	bad := device("")                                                  // a device has a name
	wrong := Event{Type: "device.updated", Payload: &domainv1.Owner{}} // another message
	unknown := Event{Type: "task.exploded", Payload: &domainv1.Device{}}
	for _, e := range []Event{bad, wrong, unknown} {
		if _, err := l.Append(t.Context(), nil, device("fine"), e); !errors.Is(err, ErrInvalidEvent) {
			t.Fatalf("%s %T: %v", e.Type, e.Payload, err)
		}
	}
	if head, _ := l.Head(t.Context()); head != 0 {
		t.Fatalf("written: head %d", head)
	}
}

func appendCase8(t *testing.T) {
	l := &Log{DB: database(t)}
	if out, err := l.Append(t.Context(), nil); err != nil || len(out) != 0 {
		t.Fatalf("%v %v", out, err)
	}
}

func TestList(t *testing.T) {
	t.Run("pages oldest first with lastSeq and hasMore", func(t *testing.T) {
		l := &Log{DB: database(t)}
		for range 5 {
			if _, err := l.Append(t.Context(), nil, device("d")); err != nil {
				t.Fatal(err)
			}
		}
		first, err := l.List(t.Context(), 0, 2)
		if err != nil || !slices.Equal(seqs(first.Events), []int64{1, 2}) || first.LastSeq != 2 || !first.HasMore {
			t.Fatalf("%+v %v", first, err)
		}
		last, err := l.List(t.Context(), 4, 2)
		if err != nil || !slices.Equal(seqs(last.Events), []int64{5}) || last.LastSeq != 5 || last.HasMore {
			t.Fatalf("%+v %v", last, err)
		}
		empty, err := l.List(t.Context(), 5, 2)
		if err != nil || len(empty.Events) != 0 || empty.LastSeq != 5 || empty.HasMore {
			t.Fatalf("%+v %v", empty, err)
		}
	})
}

// A stored event that no longer matches its contract stops a reader rather than being skipped.
func TestAStoredEventThatBreaksItsContractStopsTheReader(t *testing.T) {
	pool := database(t)
	l := &Log{DB: pool}
	if _, err := l.Append(t.Context(), nil, device("fine")); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(t.Context(), `UPDATE event_log_head SET seq = 2 WHERE id = 1`); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(t.Context(), `INSERT INTO events (seq, type, payload) VALUES (2, 'device.updated', '{"id":"not a device"}')`); err != nil {
		t.Fatal(err)
	}
	_, err := l.List(t.Context(), 0, 10)
	var stored *StoredEventError
	if !errors.As(err, &stored) || stored.Seq != 2 {
		t.Fatalf("%v", err)
	}
}
