//go:build windows

package service

import (
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/svc/mgr"
)

func TestWindowsDesktopPathsAndMissingService(t *testing.T) {
	t.Setenv("DIWAN_NODE_ROOT", "")
	program, err := windows.KnownFolderPath(windows.FOLDERID_ProgramFiles, 0)
	if err != nil {
		t.Fatal(err)
	}
	data, err := windows.KnownFolderPath(windows.FOLDERID_ProgramData, 0)
	if err != nil {
		t.Fatal(err)
	}
	paths, err := systemPaths()
	if err != nil || paths.Program != filepath.Join(program, Name) || paths.Data != filepath.Join(data, Name, "data") {
		t.Fatalf("unexpected system installation paths: %v", err)
	}

	t.Setenv("DIWAN_NODE_ROOT", t.TempDir())
	state, err := (scm{}).state(t.Context())
	if err != nil || state != StateNotInstalled {
		t.Fatalf("fresh isolated service state = %v, %v", state, err)
	}
}

func TestWindowsDesktopPipeRequiresUserAccount(t *testing.T) {
	user, err := windows.GetCurrentProcessToken().GetTokenUser()
	if err != nil {
		t.Fatal(err)
	}
	if err := validateDesktopUserSID(user.User.Sid.String()); err != nil {
		t.Fatalf("current desktop user refused: %v", err)
	}
	group, err := windows.CreateWellKnownSid(windows.WinBuiltinAdministratorsSid)
	if err != nil {
		t.Fatal(err)
	}
	for _, sid := range []string{"invalid", group.String()} {
		if validateDesktopUserSID(sid) == nil {
			t.Fatal("accepted a non-user identity for desktop pipe access")
		}
	}
}

func TestWindowsServiceDataRequiresOwnedDirectory(t *testing.T) {
	dir := t.TempDir()
	if err := trustFolder(dir); err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(dir, "file")
	if err := os.WriteFile(path, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if trustFolder(path) == nil {
		t.Fatal("accepted a regular file as the service data directory")
	}
}

func TestWindowsDesktopReinstallKeepsPipeAndRelyingParty(t *testing.T) {
	t.Setenv("DIWAN_NODE_ROOT", t.TempDir())
	paths, err := systemPaths()
	if err != nil {
		t.Fatal(err)
	}
	in := Installation{Paths: paths}
	user, err := windows.GetCurrentProcessToken().GetTokenUser()
	if err != nil {
		t.Fatal(err)
	}
	first, err := in.config(InstallOptions{
		DesktopUserSID: user.User.Sid.String(), Port: 4321,
		RPID: "localhost", Origins: []string{"https://localhost"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Dir(paths.ConfigFile()), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := writeConfig(paths.ConfigFile(), first); err != nil {
		t.Fatal(err)
	}
	next, err := in.config(InstallOptions{})
	if err != nil {
		t.Fatal(err)
	}
	if next.AccessSID != user.User.Sid.String() || next.Local != first.Local || next.Listen != "127.0.0.1:4321" ||
		next.RPID != first.RPID || len(next.Origins) != 1 || next.Origins[0] != first.Origins[0] {
		t.Fatal("reinstall changed desktop pipe access, listening address or relying party")
	}
	if _, err := in.config(InstallOptions{DesktopUserSID: "invalid"}); err == nil {
		t.Fatal("accepted an invalid desktop identity during reinstall")
	}
}

func TestWindowsInstalledServiceRecoversFromReportedFailures(t *testing.T) {
	if !windows.GetCurrentProcessToken().IsElevated() {
		t.Skip("installing an isolated SCM service requires elevation")
	}
	t.Setenv("DIWAN_NODE_ROOT", t.TempDir())
	sys, err := windows.GetSystemDirectory()
	if err != nil {
		t.Fatal(err)
	}
	c := scm{}
	// Query the installed policy without starting a service or invoking a test binary as a service.
	if err := c.install(t.Context(), Definition{Executable: filepath.Join(sys, "whoami.exe")}); err != nil {
		t.Fatal(err)
	}
	defer func() {
		if err := c.uninstall(t.Context()); err != nil {
			t.Error(err)
		}
	}()
	m, s, err := c.open(windows.SERVICE_QUERY_CONFIG | windows.SERVICE_CHANGE_CONFIG)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = m.Disconnect() }()
	defer func() { _ = s.Close() }()
	checkWindowsRecoveryPolicy(t, s)
	// Upgrading an older installation repairs its crash-only recovery policy.
	if err := s.SetRecoveryActionsOnNonCrashFailures(false); err != nil {
		t.Fatal(err)
	}
	restore, err := c.pauseRecovery(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	restore()
	checkWindowsRecoveryPolicy(t, s)
}

func checkWindowsRecoveryPolicy(t *testing.T, s *mgr.Service) {
	t.Helper()
	enabled, err := s.RecoveryActionsOnNonCrashFailures()
	if err != nil || !enabled {
		t.Fatalf("recovery on reported failure = %t, %v", enabled, err)
	}
	actions, err := s.RecoveryActions()
	restart := mgr.RecoveryAction{Type: mgr.ServiceRestart, Delay: 5 * time.Second}
	want := []mgr.RecoveryAction{restart, restart, restart, {Type: mgr.NoAction}}
	if err != nil || !slices.Equal(actions, want) {
		t.Fatalf("recovery actions = %v, %v", actions, err)
	}
}
