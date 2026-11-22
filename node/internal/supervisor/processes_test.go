package supervisor

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"syscall"
	"testing"
	"time"
)

// The cases of processes.test.ts, records' reapRecords, lock.test.ts and
// lock.regression.test.ts, carried by name. Real processes: the test binary itself, run again
// as a helper (TestMain below).

const helperEnv = "SUPERVISOR_TEST_HELPER"

func TestMain(m *testing.M) {
	switch mode := os.Getenv(helperEnv); mode {
	case "node", "node-initdb":
		runHelperNode(mode)
		os.Exit(0)
	case "sleep":
		time.Sleep(2 * time.Minute)
		os.Exit(0)
	case "lock":
		l, err := AcquireDataDirLock(os.Getenv("SUPERVISOR_TEST_FOLDER"))
		if err != nil {
			fmt.Println("refused")
			os.Exit(3)
		}
		fmt.Println("locked")
		time.Sleep(2 * time.Minute)
		_ = l.Release()
		os.Exit(0)
	}
	os.Exit(m.Run())
}

var stopSteps = []Step{{Signal: syscall.SIGTERM, Wait: 500 * time.Millisecond}}

// spawn runs the helper with args after the program and waits until the process shows them.
func spawn(t *testing.T, mode string, args ...string) (*exec.Cmd, []string) {
	t.Helper()
	self, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	cmd := helperCommand(t, self, args...)
	cmd.Env = append(os.Environ(), helperEnv+"="+mode)
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	reaped := make(chan struct{})
	go func() { _ = cmd.Wait(); close(reaped) }() // reaped as soon as it exits
	t.Cleanup(func() {
		_ = cmd.Process.Kill()
		<-reaped
	})
	argv := append([]string{self}, args...)
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		if id, err := Identify(t.Context(), pid32(cmd.Process.Pid)); err == nil && slices.Equal(id.Command, argv) {
			return cmd, argv
		}
		time.Sleep(20 * time.Millisecond)
	}
	t.Fatal("the helper did not start")
	return nil, nil
}

func pidOf(cmd *exec.Cmd) int32 { return pid32(cmd.Process.Pid) }

func identify(t *testing.T, cmd *exec.Cmd) Identity {
	t.Helper()
	id, err := Identify(t.Context(), pidOf(cmd))
	if err != nil {
		t.Fatal(err)
	}
	return id
}

func writeRaw(t *testing.T, dir, name string, v any) {
	t.Helper()
	data, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, name), data, 0o600); err != nil {
		t.Fatal(err)
	}
}

func alive(t *testing.T, cmd *exec.Cmd) bool { return IsAlive(t.Context(), pidOf(cmd)) }

// process identity (R6 regression)
func TestIsTheExactCommandLineASingleArgumentWithASpaceIsNotTwoArguments(t *testing.T) {
	// The other node's folder is "/x/postgres Other"; ours is "/x/postgres".
	cmd, argv := spawn(t, "sleep", "--pgdata=/x/postgres Other")
	running := identify(t, cmd)
	ours := Identity{PID: running.PID, Command: []string{argv[0], "--pgdata=/x/postgres", "Other"}, StartedAt: running.StartedAt}
	if SameProcess(t.Context(), ours) {
		t.Fatal("two arguments matched one argument with a space")
	}
	// A stale record for our folder whose id now runs the same program for the other folder.
	dir := t.TempDir()
	if _, err := WriteRecord(dir, "initdb", ours); err != nil {
		t.Fatal(err)
	}
	if stopped := Reap(t.Context(), dir, "initdb", ours.Command, stopSteps); len(stopped) != 0 || !alive(t, cmd) {
		t.Fatalf("stopped %v; alive %t", stopped, alive(t, cmd))
	}
}

func TestNeverSignalsFromARecordWithoutAStartTime(t *testing.T) {
	cmd, argv := spawn(t, "sleep", "record-without-start-time")
	dir := t.TempDir()
	writeRaw(t, dir, "initdb.1.json", map[string]any{"format": RecordFormat, "service": "initdb", "pid": pidOf(cmd), "command": argv})
	if stopped := Reap(t.Context(), dir, "initdb", argv, stopSteps); len(stopped) != 0 || !alive(t, cmd) {
		t.Fatal("signalled from a record without a start time")
	}
	if len(RecordFiles(dir, "initdb")) != 0 {
		t.Fatal("the incomplete record was kept")
	}
}

func TestNeverSignalsARecordMadeForAnotherCommandLineEvenIfTheProcessMatchesIt(t *testing.T) {
	cmd, argv := spawn(t, "sleep", "another-command")
	dir := t.TempDir()
	if _, err := WriteRecord(dir, "postgres", identify(t, cmd)); err != nil {
		t.Fatal(err)
	}
	expected := []string{argv[0], "what-we-would-start"}
	if stopped := Reap(t.Context(), dir, "postgres", expected, stopSteps); len(stopped) != 0 || !alive(t, cmd) {
		t.Fatal("signalled a process that is not what we would start")
	}
	if len(RecordFiles(dir, "postgres")) != 1 {
		t.Fatal("the record of a running program we did not start was removed")
	}
}

func TestRefusesALivePidWhoseStartTimeDiffersAReusedPidStopsTheRealOne(t *testing.T) {
	cmd, argv := spawn(t, "sleep", "reused")
	id := identify(t, cmd)
	reused := id
	reused.StartedAt -= 1000
	if SameProcess(t.Context(), reused) {
		t.Fatal("a different start time matched")
	}
	TerminateIdentified(t.Context(), reused, stopSteps)
	if !alive(t, cmd) {
		t.Fatal("a reused id was signalled")
	}
	TerminateIdentified(t.Context(), id, stopSteps)
	if !WaitForExit(t.Context(), id.PID, 5*time.Second) {
		t.Fatalf("the real process %v was not stopped", argv)
	}
}

// R10 is the desktop's: its start time was `ps` local time, so a time-zone change made a stored
// one differ. The node stores a point in time; any difference at all is refused, fail-safe.
func TestAStoredStartTimeThatDiffersByAnyAmountIsFailSafeNoSignal(t *testing.T) {
	cmd, _ := spawn(t, "sleep", "time-zone")
	id := identify(t, cmd)
	for _, delta := range []int64{1, -1, 3_600_000} {
		other := id
		other.StartedAt += delta
		TerminateIdentified(t.Context(), other, stopSteps)
	}
	if !alive(t, cmd) {
		t.Fatal("signalled with a start time that differs")
	}
}

// reapRecords goes through every record of a part (R12)
func TestStopsEachExactMatchRemovesRecordsWhoseProgramIsGoneLeavesOtherParts(t *testing.T) {
	dir := t.TempDir()
	a, argv := spawn(t, "sleep", "part")
	b, _ := spawn(t, "sleep", "part")
	other, _ := spawn(t, "sleep", "other")
	for _, c := range []*exec.Cmd{a, b} {
		if _, err := WriteRecord(dir, "temporal", identify(t, c)); err != nil {
			t.Fatal(err)
		}
	}
	gone := identify(t, a)
	gone.PID, gone.StartedAt = 999_999, 1
	writeRaw(t, dir, "temporal.999999.json", Record{Format: RecordFormat, Service: "temporal", Identity: gone})
	if _, err := WriteRecord(dir, "postgres", identify(t, other)); err != nil {
		t.Fatal(err)
	}
	stopped := Reap(t.Context(), dir, "temporal", argv, stopSteps)
	slices.Sort(stopped)
	want := []int32{pidOf(a), pidOf(b)}
	slices.Sort(want)
	if !slices.Equal(stopped, want) {
		t.Fatalf("stopped %v, want %v", stopped, want)
	}
	if len(RecordFiles(dir, "temporal")) != 0 || len(RecordFiles(dir, "postgres")) != 1 || !alive(t, other) {
		t.Fatal("left a part's record, or touched another part")
	}
}

// reapRecords and odd files in run/ (R13)
func TestSkipsAFolderNamedLikeARecordInsteadOfFailingThePartsStart(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "postgres.1.json"), 0o700); err != nil {
		t.Fatal(err)
	}
	if got := Reap(t.Context(), dir, "postgres", []string{"x"}, stopSteps); len(got) != 0 {
		t.Fatal(got)
	}
	if _, err := os.Stat(filepath.Join(dir, "postgres.1.json")); err != nil {
		t.Fatal("the folder named like a record was touched")
	}
}

func TestRemovesThePartsTemporaryRecordFilesLeftFromBeforeThisPassKeepsNewerOnes(t *testing.T) {
	dir := t.TempDir()
	old, fresh := filepath.Join(dir, "postgres.12.json.345.tmp"), filepath.Join(dir, "postgres.13.json.346.tmp")
	for _, f := range []string{old, fresh} {
		if err := os.WriteFile(f, []byte("{}"), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	past := time.Now().Add(-time.Minute)
	if err := os.Chtimes(old, past, past); err != nil {
		t.Fatal(err)
	}
	future := time.Now().Add(time.Minute)
	if err := os.Chtimes(fresh, future, future); err != nil {
		t.Fatal(err)
	}
	Reap(t.Context(), dir, "postgres", []string{"x"}, stopSteps)
	if _, err := os.Stat(old); !errors.Is(err, os.ErrNotExist) {
		t.Fatal("the stale temporary record was kept")
	}
	if _, err := os.Stat(fresh); err != nil {
		t.Fatal("a temporary record newer than the pass was removed")
	}
}

// a record whose pid now runs something else (R14)
func TestIsRemovedAndItsProcessIsNeverSignalledFailSafe(t *testing.T) {
	cmd, argv := spawn(t, "sleep", "now-something-else")
	id := identify(t, cmd)
	dir := t.TempDir()
	writeRaw(t, dir, "postgres.1.json", Record{Format: RecordFormat, Service: "postgres",
		Identity: Identity{PID: id.PID, Command: []string{"/usr/bin/postgres", "-D", "x"}, StartedAt: id.StartedAt}})
	if stopped := Reap(t.Context(), dir, "postgres", argv, stopSteps); len(stopped) != 0 || !alive(t, cmd) {
		t.Fatal("a process that is not the recorded one was signalled")
	}
	if len(RecordFiles(dir, "postgres")) != 0 {
		t.Fatal("the record was kept")
	}
}

// The inverted lifetime rule (ADR-0023 point 3): what a restarted node finds running is
// adopted, once; a duplicate is stopped.
func TestAdoptTakesOverTheRunningExactMatchAndStopsADuplicate(t *testing.T) {
	dir := t.TempDir()
	first, argv := spawn(t, "sleep", "service")
	second, _ := spawn(t, "sleep", "service")
	for _, c := range []*exec.Cmd{first, second} {
		if _, err := WriteRecord(dir, "postgres", identify(t, c)); err != nil {
			t.Fatal(err)
		}
	}
	found := Adopt(t.Context(), dir, "postgres", argv, stopSteps)
	if found.Adopted == nil || len(found.Stopped) != 1 {
		t.Fatalf("found %+v", found)
	}
	survivor, stopped := first, second
	if found.Adopted.PID == pidOf(second) {
		survivor, stopped = second, first
	}
	if !alive(t, survivor) || !WaitForExit(t.Context(), pidOf(stopped), 5*time.Second) {
		t.Fatal("not exactly one copy left running")
	}
	if len(RecordFiles(dir, "postgres")) != 1 {
		t.Fatal("the adopted record is not the only one left")
	}
}

// acquireDataDirLock
func TestLetsOneHolderInRefusesTheNextWithDataDirLockedAndFreesOnRelease(t *testing.T) {
	dir := t.TempDir()
	l, err := AcquireDataDirLock(dir)
	if err != nil {
		t.Fatal(err)
	}
	var f *Failure
	if _, err := AcquireDataDirLock(dir); !errors.As(err, &f) || f.Code != CodeDataDirLocked {
		t.Fatalf("second holder: %v", err)
	}
	if err := l.Release(); err != nil {
		t.Fatal(err)
	}
	again, err := AcquireDataDirLock(dir)
	if err != nil {
		t.Fatalf("not freed: %v", err)
	}
	_ = again.Release()
}

func TestGivesAFolderToExactlyOneOfManyConcurrentTakers(t *testing.T) {
	dir := t.TempDir()
	results := make(chan DataDirLock, 20)
	for range 20 {
		go func() {
			l, err := AcquireDataDirLock(dir)
			if err != nil {
				results <- nil
				return
			}
			results <- l
		}()
	}
	var held []DataDirLock
	for range 20 {
		if l := <-results; l != nil {
			held = append(held, l)
		}
	}
	if len(held) != 1 {
		t.Fatalf("%d holders", len(held))
	}
	_ = held[0].Release()
}

func lockHolder(t *testing.T, dir string) (*exec.Cmd, string) {
	t.Helper()
	self, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	cmd := helperCommand(t, self)
	cmd.Env = append(os.Environ(), helperEnv+"=lock", "SUPERVISOR_TEST_FOLDER="+dir)
	out, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_ = cmd.Process.Kill()
		_ = cmd.Wait()
	})
	line, _ := bufio.NewReader(out).ReadString('\n')
	return cmd, line
}

func TestIsHeldAcrossProcessesAndFreedByTheKernelWhenTheHolderIsKilled9(t *testing.T) {
	dir := t.TempDir()
	holder, line := lockHolder(t, dir)
	if line != "locked\n" {
		t.Fatalf("holder said %q", line)
	}
	if _, err := AcquireDataDirLock(dir); err == nil {
		t.Fatal("taken while another process holds it")
	}
	_ = holder.Process.Kill()
	_ = holder.Wait()
	l, err := AcquireDataDirLock(dir)
	if err != nil {
		t.Fatalf("not freed by the holder's death: %v", err)
	}
	_ = l.Release()
}

func TestThreeProcessesContendingNeverTwoHoldersAtOnce(t *testing.T) {
	dir := t.TempDir()
	lines := make(chan string, 3)
	for range 3 {
		go func() {
			_, line := lockHolder(t, dir)
			lines <- line
		}()
	}
	locked := 0
	for range 3 {
		if <-lines == "locked\n" {
			locked++
		}
	}
	if locked != 1 {
		t.Fatalf("%d holders at once", locked)
	}
}

// data-folder lock (R1 regression): the lock must not depend on a file anyone can move.
func TestALiveHolderKeepsTheFolderEvenIfItsLockFileIsMovedAwayMidTakeover(t *testing.T) {
	dir := t.TempDir()
	writeRaw(t, dir, "lock", map[string]any{"pid": 999_999, "startedAt": "gone"})
	a, err := AcquireDataDirLock(dir)
	if err != nil {
		t.Fatal(err)
	}
	// A late takeover moves whatever is in the folder aside (on Windows the held lock file
	// refuses to move; that is the point).
	entries, _ := os.ReadDir(dir)
	for _, e := range entries {
		_ = os.Rename(filepath.Join(dir, e.Name()), filepath.Join(dir, e.Name()+".aside"))
	}
	var f *Failure
	if _, err := AcquireDataDirLock(dir); !errors.As(err, &f) || f.Code != CodeDataDirLocked {
		t.Fatalf("a newcomer took a held folder: %v", err)
	}
	_ = a.Release()
	again, err := AcquireDataDirLock(dir)
	if err != nil {
		t.Fatal(err)
	}
	_ = again.Release()
}

// helperCommand runs this test binary again (path is os.Executable) with args after it.
func helperCommand(t *testing.T, path string, args ...string) *exec.Cmd {
	t.Helper()
	cmd := exec.CommandContext(context.WithoutCancel(t.Context()), path)
	cmd.Args = append(cmd.Args, args...)
	return cmd
}
