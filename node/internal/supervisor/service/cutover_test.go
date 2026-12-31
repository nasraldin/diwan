package service

import (
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

// Reproduce the beta.89 default folder layout without starting a real service or
// touching a machine's existing installation.
func TestPreviousBetaBlocksStatusAndInstallBeforeAnyWrite(t *testing.T) {
	t.Setenv("DIWAN_NODE_ROOT", "")
	root := t.TempDir()
	program := filepath.Join(root, Name, "program")
	markers := []string{filepath.Join(root, previousName, "data")}
	switch runtime.GOOS {
	case "windows":
		program = filepath.Join(root, "Program Files", Name)
		markers = append(markers, filepath.Join(filepath.Dir(program), previousName, "node.json"))
	case "linux":
		markers = append(markers, filepath.Join(root, previousName+".service"))
	case "darwin":
		markers = append(markers, filepath.Join(root, "local."+previousName+".plist"))
	}
	in := &Installation{Paths: Paths{Program: program, Data: filepath.Join(root, Name, "data"), Definition: filepath.Join(root, "new.service")}}
	manager := &fakeManager{in: in}
	in.manager = manager
	for _, marker := range markers {
		checkPreviousMarker(t, in, manager, marker)
	}
	if h := in.Status(t.Context()); h.Service != StateNotInstalled {
		t.Fatalf("clean install blocked: %+v", h)
	}
}

func checkPreviousMarker(t *testing.T, in *Installation, manager *fakeManager, marker string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(marker), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(marker, []byte("untouched"), 0o600); err != nil {
		t.Fatal(err)
	}
	if h := in.Status(t.Context()); h.Service != StateInstallBlocked || h.Problem == "" || h.Answers {
		t.Fatalf("unexpected status with old installation: %+v", h)
	}
	if _, err := in.Install(t.Context(), InstallOptions{}); !errors.Is(err, errPreviousInstall) {
		t.Fatalf("expected clean-install refusal, got %v", err)
	}
	checkInterruptedInstall(t, in, manager, errPreviousInstall)
	if _, err := os.Stat(in.Paths.Program); !errors.Is(err, os.ErrNotExist) {
		t.Fatal("created a second installation")
	}
	previous, err := os.OpenRoot(filepath.Dir(marker))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := previous.Close(); err != nil {
			t.Error(err)
		}
	})
	if data, err := previous.ReadFile(filepath.Base(marker)); err != nil || string(data) != "untouched" {
		t.Fatal("changed previous beta data")
	}
	if err := os.Remove(marker); err != nil {
		t.Fatal(err)
	}
}

func checkInterruptedInstall(t *testing.T, in *Installation, manager *fakeManager, want error) {
	t.Helper()
	// Setup may have registered the new service before it was interrupted.
	// A second launch must not start or reconfigure it while an old marker remains.
	manager.installed = true
	if h := in.Status(t.Context()); h.Service != StateInstallBlocked {
		t.Fatalf("pending installation bypassed the previous beta: %+v", h)
	}
	if _, err := in.Start(t.Context()); !errors.Is(err, want) {
		t.Fatalf("pending service started: %v", err)
	}
	if _, err := in.ConfigureDesktop(t.Context(), InstallOptions{RPID: "localhost", Origins: []string{"http://localhost"}, Port: 4300}); !errors.Is(err, want) {
		t.Fatalf("pending service configured: %v", err)
	}
	if _, err := in.Upgrade(t.Context(), "unused"); !errors.Is(err, want) {
		t.Fatalf("pending service upgraded: %v", err)
	}
	manager.installed = false
}

func TestIsolatedInstallChecksOnlyItsOwnProgram(t *testing.T) {
	root := t.TempDir()
	t.Setenv("DIWAN_NODE_ROOT", filepath.Join(root, Name))
	p, ok := isolatedPaths()
	if !ok {
		t.Fatal("expected isolated paths")
	}
	if err := os.MkdirAll(filepath.Join(root, previousName, "data"), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := p.checkPreviousInstall(); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(p.Program, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(p.Program, exeName(previousName)), nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if !errors.Is(p.checkPreviousInstall(), errPreviousInstall) {
		t.Fatal("isolated install accepted an old helper in its own root")
	}
}

// An older node.json may be copied into the new program directory, or passed
// directly to serve. Reject it before any upgrade or configuration write.
func TestOnlyCurrentServiceConfigurationCanStart(t *testing.T) {
	t.Setenv("DIWAN_NODE_ROOT", t.TempDir())
	p, _ := isolatedPaths()
	if err := os.MkdirAll(p.Program, 0o700); err != nil {
		t.Fatal(err)
	}
	in := &Installation{Paths: p}
	manager := &fakeManager{in: in}
	in.manager = manager
	current, err := in.config(InstallOptions{})
	if err != nil {
		t.Fatal(err)
	}
	if current.DesktopVersion != DesktopVersion || current.Listen != "" {
		t.Fatal("a socket-only install must write a current configuration")
	}
	for version, want := range map[int]error{0: errPreviousInstall, 1: errPreviousInstall, DesktopVersion + 1: errNewerConfig} {
		cfg := current
		cfg.DesktopVersion = version
		if err := writeConfig(p.ConfigFile(), cfg); err != nil {
			t.Fatal(err)
		}
		if h := in.Status(t.Context()); h.Service != StateInstallBlocked {
			t.Fatalf("unregistered configuration version %d: %+v", version, h)
		}
		checkUnregisteredConfig(t, in, want)
		if _, err := p.StartupConfig(p.ConfigFile()); !errors.Is(err, want) {
			t.Fatalf("serve with version %d: %v", version, err)
		}
		checkInterruptedInstall(t, in, manager, want)
	}
	if err := writeConfig(p.ConfigFile(), current); err != nil {
		t.Fatal(err)
	}
	if _, err := p.StartupConfig(p.ConfigFile()); err != nil {
		t.Fatalf("valid current socket-only configuration: %v", err)
	}
}

func checkUnregisteredConfig(t *testing.T, in *Installation, want error) {
	t.Helper()
	if h, err := in.Install(t.Context(), InstallOptions{}); !errors.Is(err, want) || h.Service != StateInstallBlocked {
		t.Fatalf("install with an incompatible configuration: %+v, %v", h, err)
	}
	if h, err := in.Upgrade(t.Context(), "unused"); !errors.Is(err, want) || h.Service != StateInstallBlocked {
		t.Fatalf("upgrade with an incompatible configuration: %+v, %v", h, err)
	}
}
