package process

import (
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"runtime"
	"testing"
	"time"
)

func TestStreamsStdoutAndStderrLineByLineAndReportsTheExitCode(t *testing.T) {
	agent := start(t, "lines")
	lines := collect(agent)
	if got, want := texts(lines, Stdout), []string{"one", "two", "three"}; !reflect.DeepEqual(got, want) {
		t.Fatalf("stdout %q, want %q", got, want)
	}
	if got, want := texts(lines, Stderr), []string{"warn"}; !reflect.DeepEqual(got, want) {
		t.Fatalf("stderr %q, want %q", got, want)
	}
	if status := agent.Wait(); status != (ExitStatus{Code: 3}) {
		t.Fatalf("status %+v", status)
	}
}

func TestReadsStandardInput(t *testing.T) {
	agent := start(t, "echo-stdin")
	if err := agent.Write("answer\n"); err != nil {
		t.Fatal(err)
	}
	if got, want := texts(collect(agent), Stdout), []string{"got answer"}; !reflect.DeepEqual(got, want) {
		t.Fatalf("got %q, want %q", got, want)
	}
}

func TestAWriteToAnAgentThatAlreadyExitedFailsWithNoUnhandledStreamError(t *testing.T) {
	agent := start(t, "exit", "0")
	agent.Wait()
	big := string(make([]byte, 4<<20))
	if err := agent.Write(big); err == nil {
		if err := agent.Write(big); err == nil {
			t.Fatal("two writes to an agent that exited both succeeded")
		}
	}
}

func TestRefusesToStartAMissingExecutable(t *testing.T) {
	env := []string{"PATH=" + os.Getenv("PATH")}
	for _, command := range []string{"/nonexistent/agent-cli", "no-such-agent-cli-for-the-runner"} {
		_, err := Start(command, nil, Options{Dir: t.TempDir(), Env: env})
		if err == nil || StartFailure(err) != "ENOENT" {
			t.Fatalf("%s: err %v, failure %q", command, err, StartFailure(err))
		}
	}
}

func TestRefusesToStartAFileThatMayNotBeRun(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("a file's mode does not say whether it may be run")
	}
	file := filepath.Join(t.TempDir(), "agent")
	if err := os.WriteFile(file, []byte("#!/bin/sh\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	_, err := Start(file, nil, Options{Dir: t.TempDir(), Env: []string{}})
	if err == nil || StartFailure(err) != "EACCES" {
		t.Fatalf("err %v, failure %q", err, StartFailure(err))
	}
	if StartFailure(errors.New("other")) != "" {
		t.Fatal("an unrelated error has a failure code")
	}
}

func TestLooksACommandUpOnThePathOfTheEnvironmentItIsGivenNotThisProcesses(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("uses a shell script")
	}
	folder := t.TempDir()
	script := "#!/bin/sh\necho found\n"
	root, err := os.OpenRoot(folder)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	if err := root.WriteFile("agent-on-its-own-path", []byte(script), 0o700); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PATH", "/usr/bin:/bin")
	agent, err := Start("agent-on-its-own-path", nil, Options{Dir: folder, Env: []string{"PATH=" + folder + ":/usr/bin:/bin"}})
	if err != nil {
		t.Fatal(err)
	}
	if got, want := texts(collect(agent), Stdout), []string{"found"}; !reflect.DeepEqual(got, want) {
		t.Fatalf("got %q, want %q", got, want)
	}
	if _, err := Start("agent-on-its-own-path", nil, Options{Dir: folder, Env: []string{"PATH=/usr/bin:/bin"}}); err == nil {
		t.Fatal("found the command on a PATH that does not list it")
	}
}

func TestGivesTheAgentOnlyTheEnvironmentItIsTold(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("uses sh")
	}
	t.Setenv("PROCESS_TEST_OWN", "own")
	agent, err := Start("sh", []string{"-c", `pwd -P; echo "${PROCESS_TEST_OWN:-none} $ONLY"`}, Options{
		Dir: t.TempDir(),
		Env: []string{"PATH=" + os.Getenv("PATH"), "ONLY=given"},
	})
	if err != nil {
		t.Fatal(err)
	}
	got := texts(collect(agent), Stdout)
	if len(got) != 2 || got[1] != "none given" {
		t.Fatalf("got %q", got)
	}
}

func TestTerminateAfterExitJustReturnsTheStatus(t *testing.T) {
	agent := start(t, "exit", "0")
	collect(agent)
	status, err := agent.Terminate(5 * time.Second)
	if err != nil || status != (ExitStatus{Code: 0}) {
		t.Fatalf("status %+v, err %v", status, err)
	}
}

func TestExitedIsClosedWhenTheProcessHasExitedWhetherOrNotItsOutputWasRead(t *testing.T) {
	agent := start(t, "lines")
	select {
	case <-agent.Exited():
	case <-time.After(10 * time.Second):
		t.Fatal("the process exited, but Exited stayed open")
	}
	if got := collect(agent); len(got) == 0 {
		t.Fatal("the output was lost")
	}
}

func TestBoundsWhatItBuffersWhileNobodyReadsAndLosesNothing(t *testing.T) {
	// About 20 MB of output; the reader takes nothing for a while.
	agent := start(t, "flood", "20000", "1000")
	time.Sleep(500 * time.Millisecond)
	limit := OutputBufferMax + 64*1024
	if got := agent.Buffered(); got > limit {
		t.Fatalf("buffered %d bytes before anyone read, limit %d", got, limit)
	}
	count := 0
	for line := range agent.Output() {
		if line.Stream == Stdout {
			count++
		}
		if got := agent.Buffered(); got > limit {
			t.Fatalf("buffered %d bytes while reading, limit %d", got, limit)
		}
	}
	if count != 20000 {
		t.Fatalf("read %d lines, want 20000", count)
	}
}

func TestALineWithNoNewlineIsSplitAtTheLineLimitAndNeverBuffersPastTheCap(t *testing.T) {
	const size = 8 << 20
	agent := start(t, "no-newline", "8388608")
	waitFor(t, "output", func() bool { return agent.Buffered() > 0 })
	time.Sleep(300 * time.Millisecond)
	limit := OutputBufferMax + OutputLineMax
	if got := agent.Buffered(); got > limit {
		t.Fatalf("buffered %d bytes, limit %d", got, limit)
	}
	total, longest, cuts, last := 0, 0, 0, ""
	for line := range agent.Output() {
		if line.Cut {
			cuts++
		}
		if got := agent.Buffered(); got > limit {
			t.Fatalf("buffered %d bytes while reading, limit %d", got, limit)
		}
		total += len(line.Text)
		longest = max(longest, len(line.Text))
		last = line.Text
	}
	if longest > OutputLineMax || total != size+len("end") || last != "end" || cuts != 8 {
		t.Fatalf("longest %d, total %d, last %q, cuts %d", longest, total, last, cuts)
	}
}

func TestUnfinishedLinesOnBothStreamsNeverStallTheReader(t *testing.T) {
	// 650,000 bytes with no newline on each stream: together over the cap, each under the line
	// limit.
	agent := start(t, "both-streams", "650000")
	total := 0
	for line := range agent.Output() {
		total += len(line.Text)
		if got := agent.Buffered(); got > OutputBufferMax+OutputLineMax {
			t.Fatalf("buffered %d bytes", got)
		}
	}
	if total != 1_300_000 {
		t.Fatalf("read %d bytes, want 1300000", total)
	}
}

func TestNoPieceIsLongerThanTheLineLimitEvenWhenItsNewlineComesLate(t *testing.T) {
	// Just under the limit, then (in a later write) 20 more bytes and the newline.
	agent := start(t, "late-newline", "1048566", "20")
	total, longest := 0, 0
	for line := range agent.Output() {
		if !line.Cut {
			t.Fatalf("a piece of a cut line is not marked: %d bytes", len(line.Text))
		}
		total += len(line.Text)
		longest = max(longest, len(line.Text))
	}
	if longest > OutputLineMax || total != OutputLineMax+10 {
		t.Fatalf("longest %d, total %d", longest, total)
	}
}

func TestAReaderThatDrainedEverythingQueuedStillGetsTheRestWhileOutputIsPaused(t *testing.T) {
	// Short lines first (queued), then 900,000 bytes without a newline: the cap is crossed with
	// pieces queued, so nothing is cut yet. The process stays alive and writes nothing more.
	agent := start(t, "lines-then-partial")
	waitFor(t, "the cap to be crossed", func() bool { return agent.Buffered() > OutputBufferMax })
	total := 0
	lines := agent.Output()
	// Beyond the queued lines, the part of the unfinished line that holds the cap must arrive
	// while the process is still alive and writing nothing (it was stuck here once).
	for line := range lines {
		total += len(line.Text)
		if total >= 3000*99+500_000 {
			break
		}
	}
	if total < 3000*99+500_000 {
		t.Fatalf("only %d bytes arrived", total)
	}
	// Once the line ends (the process finishes it and exits), the rest arrives.
	if err := agent.Write("done\n"); err != nil {
		t.Fatal(err)
	}
	for line := range lines {
		total += len(line.Text)
	}
	if total != 3000*99+900_000 {
		t.Fatalf("read %d bytes, want %d", total, 3000*99+900_000)
	}
}
