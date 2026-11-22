package program

import (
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
