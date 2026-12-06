package program

import (
	"path/filepath"
	"runtime"
	"testing"
	"time"
)

func TestRunCollectsOutputAndTheExitCode(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("uses sh")
	}
	r := Run(t.Context(), "sh", []string{"-c", "cat; echo err >&2; exit 3"}, Options{Input: "in"})
	if r.Code != 3 || r.Stdout != "in" || r.Stderr != "err\n" || r.Missing || r.TimedOut {
		t.Fatalf("unexpected result %+v", r)
	}
}

func TestRunReportsAMissingProgramWithoutAnError(t *testing.T) {
	for _, command := range []string{"no-such-program-for-the-runner", "/no/such/dir/program"} {
		if r := Run(t.Context(), command, nil, Options{}); !r.Missing || r.Code != -1 {
			t.Fatalf("%s: unexpected result %+v", command, r)
		}
	}
}

func TestRunKillsAProgramAfterItsTimeout(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("uses sh")
	}
	start := time.Now()
	r := Run(t.Context(), "sh", []string{"-c", "sleep 30"}, Options{Timeout: 100 * time.Millisecond})
	if !r.TimedOut || time.Since(start) > 10*time.Second {
		t.Fatalf("unexpected result %+v after %s", r, time.Since(start))
	}
}

func TestRunFailsAProgramThatPrintsPastItsLimit(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("uses sh")
	}
	r := Run(t.Context(), "sh", []string{"-c", "yes"}, Options{MaxOutput: 1024, Timeout: 5 * time.Second})
	if r.Code == 0 || len(r.Stdout) > 1024 {
		t.Fatalf("unexpected result: code %d, %d bytes", r.Code, len(r.Stdout))
	}
}

func TestRunGivesTheProgramTheFolderAndEnvironmentItIsTold(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("uses sh")
	}
	t.Setenv("RUNNER_PROGRAM_TEST_OWN", "own")
	dir := t.TempDir()
	r := Run(t.Context(), "sh", []string{"-c", `pwd -P; echo "${RUNNER_PROGRAM_TEST_OWN:-none} $ONLY"`}, Options{Dir: dir, Env: []string{"ONLY=given"}})
	resolvedPath, err := filepath.EvalSymlinks(dir)
	if err != nil {
		t.Fatal(err)
	}
	if want := resolvedPath + "\nnone given\n"; r.Stdout != want {
		t.Fatalf("got %q, want %q", r.Stdout, want)
	}
	// Without Env the program gets this process's own.
	r = Run(t.Context(), "sh", []string{"-c", `echo "$RUNNER_PROGRAM_TEST_OWN"`}, Options{})
	if r.Stdout != "own\n" {
		t.Fatalf("got %q", r.Stdout)
	}
}
