package cli

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"os"
	"strings"
	"testing"

	"node/internal/supervisor/service"
)

func TestCLIRejectsInvalidInvocationsBeforeContactingTheNode(t *testing.T) {
	for _, args := range [][]string{
		nil, {"unknown"}, {"start", "extra"}, {"stop", "extra"}, {"status", "extra"},
		{"logs", "--file"}, {"doctor", "--unknown"}, {"system.get-health"},
	} {
		t.Run(strings.Join(args, " "), func(t *testing.T) {
			var stderr bytes.Buffer
			env := Env{Stderr: &stderr, LookupAddr: func(context.Context) (string, error) {
				t.Fatal("bad arguments reached address lookup")
				return "", nil
			}}
			if exit := Run(t.Context(), args, env); exit != 2 || !strings.Contains(stderr.String(), "Usage: diwan") {
				t.Fatalf("exit %d, stderr %q", exit, stderr.String())
			}
		})
	}
}

func TestStatusAndDoctorReportASeparateUninstalledNode(t *testing.T) {
	t.Setenv("DIWAN_NODE_ROOT", t.TempDir())
	for _, command := range []string{"status", "doctor"} {
		t.Run(command, func(t *testing.T) {
			var stdout, stderr bytes.Buffer
			exit := Run(t.Context(), []string{command}, Env{Stdout: &stdout, Stderr: &stderr})
			if exit != 0 {
				t.Fatalf("exit %d, stderr %q", exit, stderr.String())
			}
			var result struct {
				Service service.State
				Answers bool
			}
			if err := json.Unmarshal(stdout.Bytes(), &result); err != nil {
				t.Fatal(err)
			}
			if result.Service != service.StateNotInstalled || result.Answers {
				t.Fatalf("unexpected state %+v", result)
			}
		})
	}
}

func TestCLIReportsLookupAndLogErrorsWithoutWritingJSON(t *testing.T) {
	t.Setenv("DIWAN_NODE_ROOT", t.TempDir())
	for _, tt := range []struct {
		args []string
		want string
	}{
		{[]string{"system.get-health", "--json"}, "no HTTP endpoint"},
		{[]string{"logs", "--file", "../node.log"}, "log name must be a plain file"},
	} {
		var stdout, stderr bytes.Buffer
		exit := Run(t.Context(), tt.args, Env{Stdout: &stdout, Stderr: &stderr, LookupAddr: func(context.Context) (string, error) {
			return "", errors.New("no HTTP endpoint")
		}})
		if exit != 1 || !strings.Contains(stderr.String(), tt.want) || stdout.Len() != 0 {
			t.Errorf("%v: exit %d, stdout %q, stderr %q", tt.args, exit, stdout.String(), stderr.String())
		}
	}
}

func TestReadInputReadsStdinOnlyForDash(t *testing.T) {
	r, w, err := os.Pipe()
	if err != nil {
		t.Fatal(err)
	}
	previous := os.Stdin
	os.Stdin = r
	t.Cleanup(func() { os.Stdin = previous; _ = r.Close() })
	if _, err := io.WriteString(w, "{}\n"); err != nil {
		_ = w.Close()
		t.Fatal(err)
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	data, err := readInput("-")
	if err != nil || string(data) != "{}\n" {
		t.Fatalf("input %q, error %v", data, err)
	}
}
