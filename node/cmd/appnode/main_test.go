package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"node/internal/local"
	"node/internal/supervisor/service"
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
	for _, args := range [][]string{nil, {"run"}, {"version", "extra"}, {"install", "--bogus"},
		{"configure-desktop", "--bundle", "unused"}, {"configure-desktop", "--desktop-user-sid", "unused"}, {"upgrade"}, {"status", "x"},
		{"runner"}, {"runner", "bogus"}, {"runner", "enroll"}, {"runner", "enroll", "--server", "http://127.0.0.1:1"},
		{"runner", "enroll", "--server", "http://127.0.0.1:1", "--token", "x", "--key-store", "vault"},
		{"runner", "start", "--log-level", "loud"}, {"runner", "start", "--max-concurrency", "-1"}, {"runner", "start", "extra"},
		{"mcp", "--bogus"}, {"mcp", "extra"},
	} {
		var stdout, stderr bytes.Buffer
		if code := run(args, &stdout, &stderr); code != 2 {
			t.Errorf("%q: exit code %d, want 2", args, code)
		}
		if stdout.Len() != 0 {
			t.Errorf("%q: stdout %q, want nothing", args, stdout.String())
		}
		if !strings.Contains(stderr.String(), "Usage: diwan") {
			t.Errorf("%q: stderr %q, want the usage", args, stderr.String())
		}
	}
}

// serve with no installation and no configuration says what is missing and fails (exit 1).
func TestServeWithoutAConfigurationFails(t *testing.T) {
	var stdout, stderr bytes.Buffer
	if code := run([]string{"serve", "--config", t.TempDir() + "/none.json"}, &stdout, &stderr); code != 1 {
		t.Fatalf("exit code %d, want 1 (stderr %q)", code, stderr.String())
	}
	if !strings.Contains(stderr.String(), "none.json") {
		t.Errorf("stderr %q does not name the missing file", stderr.String())
	}
}

func TestMCPWithNoInputExitsQuietly(t *testing.T) {
	r, w, err := os.Pipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	old := os.Stdin
	os.Stdin = r
	t.Cleanup(func() {
		os.Stdin = old
		_ = r.Close()
	})
	var stdout, stderr bytes.Buffer
	if code := run([]string{"mcp", "--addr", "http://127.0.0.1:1"}, &stdout, &stderr); code != 0 {
		t.Fatalf("exit code %d, want 0 (stderr %q)", code, stderr.String())
	}
	if stdout.Len() != 0 || stderr.Len() != 0 {
		t.Fatalf("stdout %q stderr %q", stdout.String(), stderr.String())
	}
}

func TestDesktopMachineAcceptsOnlyMachineServiceCommands(t *testing.T) {
	for _, cmd := range []string{"install", configureDesktop, "start"} {
		if !desktopMachineCommand([]string{cmd}) {
			t.Errorf("desktop machine refused %s", cmd)
		}
	}
	var output bytes.Buffer
	for _, args := range [][]string{{"desktop-machine"}, {"desktop-machine", "version"}, {"desktop-machine", "runner", "start"}} {
		if code := run(args, &output, &output); code != 2 {
			t.Fatalf("unexpected result %d for %s", code, strings.Join(args, " "))
		}
	}
}

func TestConfigureDesktopReportsAnUnconfiguredInstallation(t *testing.T) {
	t.Setenv("DIWAN_NODE_ROOT", t.TempDir())
	var stdout, stderr bytes.Buffer
	if code := run([]string{configureDesktop, "--port", "4310", "--rp-id", "localhost", "--origin", "http://localhost:4310", "--origin", "https://localhost"}, &stdout, &stderr); code != 1 {
		t.Fatalf("unexpected configure exit %d", code)
	}
	var health map[string]any
	if err := json.Unmarshal(stdout.Bytes(), &health); err != nil || health == nil {
		t.Fatal("missing structured health on configuration failure")
	}
	if code := run([]string{configureDesktop, "--origin", ""}, io.Discard, io.Discard); code != 2 {
		t.Fatal("empty origin accepted")
	}
}

func TestPublicCommand(t *testing.T) {
	for _, arg := range []string{"help", "--help", "-h", "--version", "-v"} {
		var out, errOut bytes.Buffer
		if code := run([]string{arg}, &out, &errOut); code != 0 || errOut.Len() != 0 {
			t.Fatalf("%s: exit %d: %s", arg, code, errOut.String())
		}
		if arg == "-v" || arg == "--version" {
			if out.String() != version+"\n" {
				t.Errorf("%s: %q", arg, out.String())
			}
			continue
		}
		for _, want := range []string{"Usage: diwan <command>", "runner enroll", "runner start", "status", "mcp", "healthcheck"} {
			if !strings.Contains(out.String(), want) {
				t.Errorf("%s missing %q", arg, want)
			}
		}
	}
}

func TestPublicErrorPrefix(t *testing.T) {
	for _, cmd := range []string{"runner", "logs", "mcp"} {
		var errOut bytes.Buffer
		if code := run([]string{cmd, "--bogus"}, io.Discard, &errOut); code != 2 || !strings.HasPrefix(errOut.String(), "diwan "+cmd+":") {
			t.Errorf("%s: exit %d: %s", cmd, code, errOut.String())
		}
	}
}

func TestServeRefusesRetiredOrConflictingInstallBeforePreparingData(t *testing.T) {
	t.Setenv("DIWAN_NODE_ROOT", t.TempDir())
	in, err := service.Here()
	if err != nil {
		t.Fatal(err)
	}
	p := in.Paths
	if err := os.MkdirAll(p.Program, 0o700); err != nil {
		t.Fatal(err)
	}
	previous := filepath.Join(t.TempDir(), "node.json")
	cfg := service.Config{DesktopVersion: 1, Data: p.Data, Local: local.Default(p.Data).String()}
	write := func(path string) {
		t.Helper()
		raw, err := json.Marshal(cfg)
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, raw, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	check := func(args ...string) {
		t.Helper()
		var stderr bytes.Buffer
		if code := run(args, io.Discard, &stderr); code != 1 || !strings.Contains(stderr.String(), "previous beta") {
			t.Fatalf("%v did not refuse the previous beta: %d, %s", args, code, stderr.String())
		}
		if _, err := os.Stat(p.Data); !errors.Is(err, os.ErrNotExist) {
			t.Fatal("serve touched the data folder")
		}
	}
	write(previous)
	check("serve", "--config", previous)
	cfg.DesktopVersion = service.DesktopVersion
	write(p.ConfigFile())
	write(previous)
	helper := "appnode"
	if runtime.GOOS == "windows" {
		helper += ".exe"
	}
	if err := os.WriteFile(filepath.Join(p.Program, helper), nil, 0o600); err != nil {
		t.Fatal(err)
	}
	check("serve")
	check("serve", "--config", p.ConfigFile())
	check("serve", "--config", previous)
	check("system.get-health", "--json")
	check("mcp")
}
