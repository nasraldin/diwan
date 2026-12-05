package e2e

import (
	"testing"
	"time"

	"github.com/google/uuid"

	"node/internal/runner/connection"
)

const patience = 60 * time.Second

// Acceptance: "reconnect without losing events" (DIW-108, carried by DIW-961). A real server
// process on a real PostgreSQL is killed with SIGKILL in the middle of a run; the runner keeps
// the run going, keeps its events on disk, and once the server is back every event is stored
// exactly once, in order.

func TestSurvivesTheServerBeingKilledMidRunEveryEventStoredOnceInOrder(t *testing.T) {
	w := newWorld(t)
	const steps = 60
	a := newAgent(steps, 0, 25*time.Millisecond, nil)
	daemon := w.startDaemon(t, a)
	until(t, "the runner online", patience, func() bool { return online(daemon) && runnerState(t, w.pool, w.runnerID) == "online" })

	runID := uuid.NewString()
	if err := w.server.startRun(w.runnerID, spec(runID)); err != nil {
		t.Fatal(err)
	}
	// Let some events reach the database, then crash the server in the middle of the run.
	until(t, "ten events stored", patience, func() bool { return len(storedSeqs(t, w.pool, runID)) >= 10 })
	w.server.kill()
	if atCrash := len(storedSeqs(t, w.pool, runID)); atCrash >= steps {
		t.Fatalf("the whole run was stored before the crash (%d events)", atCrash)
	}

	// The run goes on and ends while the server is down; its events wait on disk.
	a.wait(t, runID, patience)
	until(t, "the runner to notice the server is gone", patience, func() bool { return !online(daemon) })
	if n := pendingRuns(t, w.outbox()); n != 1 {
		t.Fatalf("runs in the outbox = %d, want 1", n)
	}

	w.restartServer(t)
	// started, 60 activities, finished: seq 0…61, each once, in log order.
	want := sequence(0, steps+1)
	until(t, "every event stored", patience, func() bool { return equal(storedSeqs(t, w.pool, runID), want) })
	until(t, "the outbox empty", patience, func() bool { return pendingRuns(t, w.outbox()) == 0 })
	until(t, "the runner online again", patience, func() bool { return online(daemon) && runnerState(t, w.pool, w.runnerID) == "online" })
	if got := storedSeqs(t, w.pool, runID); !equal(got, want) {
		t.Errorf("stored seqs = %v", got)
	}
}

func TestSurvivesTheRunnerRestartingWhileTheServerIsDownEventsReplayFromDisk(t *testing.T) {
	w := newWorld(t)
	const steps = 20
	first := newAgent(steps, 0, 25*time.Millisecond, nil)
	daemon := w.startDaemon(t, first)
	until(t, "the runner online", patience, func() bool {
		return online(daemon) && runnerState(t, w.pool, w.runnerID) == "online"
	})

	runID := uuid.NewString()
	if err := w.server.startRun(w.runnerID, spec(runID)); err != nil {
		t.Fatal(err)
	}
	until(t, "three events stored", patience, func() bool { return len(storedSeqs(t, w.pool, runID)) >= 3 })
	w.server.kill()
	first.wait(t, runID, patience)
	if err := daemon.Stop(t.Context()); err != nil {
		t.Fatal(err)
	}

	// A new runner process over the same home folder, then the server comes back.
	second := w.startDaemon(t, newAgent(steps, 0, 25*time.Millisecond, nil))
	w.restartServer(t)
	want := sequence(0, steps+1)
	until(t, "every event stored", patience, func() bool { return equal(storedSeqs(t, w.pool, runID), want) })
	until(t, "the outbox empty", patience, func() bool { return pendingRuns(t, w.outbox()) == 0 })
	until(t, "the second runner online", patience, func() bool { return second.State() == connection.StateOnline })
}

func TestReplaysALargeBacklogAfterAnOutageBatchesStayWithinAFrame(t *testing.T) {
	w := newWorld(t)
	// About 2 MB of output: far more than one batch (512 KiB) and one frame (1 MiB).
	const steps, size = 120, 16_000
	gate := make(chan struct{})
	a := newAgent(steps, size, 0, gate)
	daemon := w.startDaemon(t, a)
	until(t, "the runner online", patience, func() bool {
		return online(daemon) && runnerState(t, w.pool, w.runnerID) == "online"
	})

	runID := uuid.NewString()
	if err := w.server.startRun(w.runnerID, spec(runID)); err != nil {
		t.Fatal(err)
	}
	until(t, "the first event stored", patience, func() bool { return len(storedSeqs(t, w.pool, runID)) == 1 })
	// The output piles up while the server is down …
	w.server.kill()
	close(gate)
	a.wait(t, runID, patience)

	// … and goes out in frames the server accepts once it is back.
	w.restartServer(t)
	want := sequence(0, steps+1)
	until(t, "every event stored", patience, func() bool { return equal(storedSeqs(t, w.pool, runID), want) })
	until(t, "the runner online again", patience, func() bool {
		return online(daemon) && runnerState(t, w.pool, w.runnerID) == "online"
	})
	until(t, "the outbox empty", patience, func() bool { return pendingRuns(t, w.outbox()) == 0 })
}
