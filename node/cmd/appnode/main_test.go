package main

import (
	"bytes"
	"strings"
	"testing"
)

func TestVersionPrintsTheBuildVersion(t *testing.T) {
	var stdout, stderr bytes.Buffer
	if code := run([]string{"version"}, &stdout, &stderr); code != 0 {
		t.Fatalf("exit code %d, want 0", code)
	}
	if got := stdout.String(); got != version+"\n" {
		t.Errorf("stdout %q, want %q", got, version+"\n")
	}
	if stderr.Len() != 0 {
		t.Errorf("stderr %q, want nothing", stderr.String())
	}
}

func TestAnythingElsePrintsUsageAndFails(t *testing.T) {
	for _, args := range [][]string{nil, {"serve"}, {"version", "extra"}} {
		var stdout, stderr bytes.Buffer
		if code := run(args, &stdout, &stderr); code != 2 {
			t.Errorf("%q: exit code %d, want 2", args, code)
		}
		if stdout.Len() != 0 {
			t.Errorf("%q: stdout %q, want nothing", args, stdout.String())
		}
		if !strings.HasPrefix(stderr.String(), "Usage: appnode") {
			t.Errorf("%q: stderr %q, want the usage", args, stderr.String())
		}
	}
}
