package cli

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"node/internal/supervisor"
	"node/internal/supervisor/service"
)

func TestLogsAndDoctorWorkWithTheNodeStopped(t *testing.T) {
	root := t.TempDir()
	paths := service.Paths{Program: filepath.Join(root, "program"), Data: filepath.Join(root, "data")}
	if err := os.MkdirAll(paths.Program, 0o700); err != nil {
		t.Fatal(err)
	}
	layout := supervisor.NewLayout(paths.Data)
	if err := layout.Prepare(); err != nil {
		t.Fatal(err)
	}
	cfg := []byte("{\n  \"data\": " + jsonQuote(paths.Data) + ",\n  \"listen\": \"127.0.0.1:9\"\n}\n")
	if err := os.WriteFile(paths.ConfigFile(), cfg, 0o600); err != nil {
		t.Fatal(err)
	}
	logBody := "node was here\n"
	if err := os.WriteFile(filepath.Join(layout.LogsDir, "node.log"), []byte(logBody), 0o600); err != nil {
		t.Fatal(err)
	}
	id := supervisor.Identity{PID: 4242, Command: []string{"/bin/false"}, StartedAt: 1}
	if _, err := supervisor.WriteRecord(layout.RunDir, "postgres", id); err != nil {
		t.Fatal(err)
	}

	in := &Installation{Paths: paths}
	var out bytes.Buffer
	if err := Logs(in, &out, "node.log"); err != nil {
		t.Fatal(err)
	}
	if out.String() != logBody {
		t.Fatalf("logs %q", out.String())
	}

	rep := doctorFromDisk(t.Context(), paths)
	if rep.Config == "" || !strings.Contains(strings.Join(rep.Logs, ","), "node.log") {
		t.Fatalf("doctor disk: %+v", rep)
	}
	if len(rep.ProcessRecords) != 1 || rep.ProcessRecords[0].Service != "postgres" || rep.ProcessRecords[0].Alive {
		t.Fatalf("records: %+v", rep.ProcessRecords)
	}
	if rep.Answers {
		t.Fatal("node must not answer: it is stopped")
	}

	// CLI entry points for logs and doctor (doctor still needs a manager for Status — use disk path via Run only for logs).
	var stdout, stderr bytes.Buffer
	if code := Run(t.Context(), []string{"logs", "--file", "node.log"}, Env{
		Stdout: &stdout, Stderr: &stderr, Installation: in,
	}); code != 0 {
		t.Fatalf("logs exit %d stderr %q", code, stderr.String())
	}
	if stdout.String() != logBody {
		t.Fatalf("run logs %q", stdout.String())
	}
}

func jsonQuote(s string) string {
	b, _ := json.Marshal(s)
	return string(b)
}
