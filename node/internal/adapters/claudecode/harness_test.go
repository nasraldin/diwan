package claudecode_test

import (
	"strings"
	"testing"
	"time"

	"node/internal/adapters/claudecode"
	"node/internal/adapters/contract"
)

// These two carry the cases of the TypeScript harness's own tests that still apply. The other four
// are about its file-watching barrier; the Go barrier polls the record, so there is no watcher to
// miss a change.

func TestHarnessDisposeEndsTheCLIEvenWhileAReadIsStillPendingAfterATimeout(t *testing.T) {
	s := launch(t, fixture("unresponsive.synthesised"), claudecode.Options{InterruptGrace: time.Minute}, contract.StartOptions{})
	s.run.Until("started")
	// The fake hangs, so the next read never comes back.
	if _, _, err := s.run.Next(200 * time.Millisecond); err == nil || !strings.Contains(err.Error(), "no event within") {
		t.Fatalf("got %v", err)
	}
	began := time.Now()
	s.run.Dispose()
	if took := time.Since(began); took > 10*time.Second {
		t.Fatalf("dispose took %s", took)
	}
	if !contract.AllExited(s.run.Registered(), time.Second) {
		t.Fatal("a process is still running")
	}
}

func TestHarnessReadinessBarrierGivesUpAfterItsTimeoutWithWhatItSaw(t *testing.T) {
	cli := contract.NewFakeCLI(t, fixture("ok"))
	_, err := cli.Until(func(contract.Record) bool { return false }, 100*time.Millisecond)
	if err == nil || !strings.Contains(err.Error(), "didn't get there within 100ms") {
		t.Fatalf("got %v", err)
	}
}

func TestHarnessReadinessBarrierSeesWhatTheFakeRecordsLater(t *testing.T) {
	s := launch(t, fixture("ok"), claudecode.Options{}, contract.StartOptions{})
	s.run.Until("started")
	record, err := s.cli.Until(func(r contract.Record) bool { return len(r.Stdin) > 0 }, 10*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(record.Stdin[0], s.run.Spec.Prompt) {
		t.Fatalf("the first stdin line is %q", record.Stdin[0])
	}
	s.run.Rest()
}
