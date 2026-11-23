//go:build !windows

package process

import (
	"errors"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"
)

func alive(pid int) bool { return syscall.Kill(pid, 0) == nil }

func pidOf(t *testing.T, line Line) int {
	t.Helper()
	pid, err := strconv.Atoi(strings.TrimSpace(line.Text))
	if err != nil {
		t.Fatalf("not a pid: %q", line.Text)
	}
	return pid
}

func TestTerminateEndsTheWholeProcessGroupChildrenIncluded(t *testing.T) {
	// The agent starts a child that would outlive it, like a test runner it launched.
	agent := start(t, "spawn-child")
	child := pidOf(t, first(t, agent))
	if !alive(child) {
		t.Fatal("the child is not running")
	}
	status, err := agent.Terminate(2 * time.Second)
	if err != nil || status.Signal != "SIGTERM" {
		t.Fatalf("status %+v, err %v", status, err)
	}
	waitFor(t, "the child to end", func() bool { return !alive(child) })
}

func TestKillsAProcessThatIgnoresSIGTERMOnceTheGracePeriodIsOver(t *testing.T) {
	agent := start(t, "ignore-term")
	first(t, agent)
	started := time.Now()
	status, err := agent.Terminate(300 * time.Millisecond)
	if err != nil || status.Signal != "SIGKILL" {
		t.Fatalf("status %+v, err %v", status, err)
	}
	if took := time.Since(started); took < 250*time.Millisecond {
		t.Fatalf("killed after %s, before the grace period", took)
	}
}

func TestInterruptSendsSIGINT(t *testing.T) {
	agent := start(t, "on-interrupt")
	first(t, agent)
	agent.Interrupt()
	lines := collect(agent)
	if len(lines) != 1 || lines[0].Text != "interrupted" {
		t.Fatalf("lines %+v", lines)
	}
	if status := agent.Wait(); status.Code != 130 {
		t.Fatalf("status %+v", status)
	}
}

func TestTerminateTwiceAtOnceAStopRacingTheAbortSignalIsSafe(t *testing.T) {
	agent := start(t, "ready")
	first(t, agent)
	type result struct {
		status ExitStatus
		err    error
	}
	results := make(chan result, 2)
	for range 2 {
		go func() {
			status, err := agent.Terminate(500 * time.Millisecond)
			results <- result{status, err}
		}()
	}
	one, two := <-results, <-results
	if one.err != nil || two.err != nil || one.status.Signal != "SIGTERM" || one.status != two.status {
		t.Fatalf("%+v and %+v", one, two)
	}
	// And once more after it has gone.
	if again, err := agent.Terminate(5 * time.Second); err != nil || again != one.status {
		t.Fatalf("%+v, %v", again, err)
	}
}

func TestTerminateKillsAGrandchildLeftInTheGroupAfterTheLeaderAlreadyExited(t *testing.T) {
	// The leader starts a child with its output detached from ours, prints its pid and exits.
	agent := start(t, "spawn-orphan")
	lines := collect(agent)
	if len(lines) != 1 {
		t.Fatalf("lines %+v", lines)
	}
	grandchild := pidOf(t, lines[0])
	agent.Wait()
	if !alive(grandchild) {
		t.Fatal("the grandchild is not running")
	}
	if _, err := agent.Terminate(500 * time.Millisecond); err != nil {
		t.Fatal(err)
	}
	waitFor(t, "the grandchild to end", func() bool { return !alive(grandchild) })
}

func TestNeverSignalsAGroupAgainOnceItIsGoneHoweverLateTerminateIsCalled(t *testing.T) {
	agent := start(t, "exit", "0")
	collect(agent)
	if _, err := agent.Terminate(100 * time.Millisecond); err != nil {
		t.Fatal(err)
	}
	calls := 0
	agent.signalGroup = func(int, syscall.Signal) error { calls++; return nil }
	for range 2 {
		if _, err := agent.Terminate(100 * time.Millisecond); err != nil {
			t.Fatal(err)
		}
		time.Sleep(150 * time.Millisecond)
	}
	agent.Interrupt()
	// Not even a liveness probe: the id may be reused by an unrelated group.
	if calls != 0 {
		t.Fatalf("the group was signalled or probed %d times after it was gone", calls)
	}
}

func TestDrainsOutputThatWasPausedWhenTheProcessEndedWithoutFailing(t *testing.T) {
	agent := start(t, "flood-until-interrupt")
	waitFor(t, "the cap to be crossed", func() bool { return agent.Buffered() > OutputBufferMax })
	agent.Interrupt()
	count := 0
	for line := range agent.Output() {
		if line.Stream == Stdout {
			count++
		}
	}
	if count == 0 {
		t.Fatal("no output was read")
	}
	if status := agent.Wait(); status.Code != 0 {
		t.Fatalf("status %+v", status)
	}
	// An adapter that ends with Terminate (as the runner's do) must not fail here either.
	if status, err := agent.Terminate(100 * time.Millisecond); err != nil || status.Code != 0 {
		t.Fatalf("status %+v, err %v", status, err)
	}
}

// refuseGroup makes every signal to the agent's group, and every probe, fail as if a member
// belonged to another user.
func refuseGroup(t *testing.T, agent *Agent) {
	t.Helper()
	agent.signalGroup = func(int, syscall.Signal) error { return syscall.EPERM }
	// The cleanup that ends the agent must reach its group for real.
	t.Cleanup(func() { agent.signalGroup = killGroup })
}

func asGroupError(t *testing.T, err error) {
	t.Helper()
	var group *GroupError
	if !errors.As(err, &group) {
		t.Fatalf("err %v is not a *GroupError", err)
	}
}

func TestEPERMFromTheGroupWhileTheLeaderLivesTheLeaderStillGetsSIGKILLAndTerminateFails(t *testing.T) {
	agent := start(t, "ignore-term")
	first(t, agent)
	refuseGroup(t, agent)
	_, err := agent.Terminate(100 * time.Millisecond)
	asGroupError(t, err)
	// The leader itself was killed regardless.
	if status := agent.Wait(); status.Signal != "SIGKILL" {
		t.Fatalf("status %+v", status)
	}
}

func TestEPERMFirstSeenAfterTheLeadersExitCannotConfirmTheGroupIsGoneAndFailsClosed(t *testing.T) {
	agent := start(t, "exit", "0")
	collect(agent)
	refuseGroup(t, agent)
	_, err := agent.Terminate(50 * time.Millisecond)
	asGroupError(t, err)
}

func TestOnceRefusedALaterEPERMAfterTheLeaderExitsNeverTurnsIntoSuccess(t *testing.T) {
	agent := start(t, "ignore-term")
	first(t, agent)
	// Every group signal and probe is refused, before and after the leader is gone.
	refuseGroup(t, agent)
	_, err := agent.Terminate(100 * time.Millisecond)
	asGroupError(t, err)
	// Later calls (the leader long reaped, probes still refused) must not report success.
	_, err = agent.Terminate(50 * time.Millisecond)
	asGroupError(t, err)
}
