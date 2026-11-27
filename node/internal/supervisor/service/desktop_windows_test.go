//go:build windows

package service

import (
	"os"
	"path/filepath"
	"testing"

	"golang.org/x/sys/windows"
)

func TestWindowsDesktopPathsAndMissingService(t *testing.T) {
	t.Setenv("APPNODE_ROOT", "")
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

	t.Setenv("APPNODE_ROOT", t.TempDir())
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
	t.Setenv("APPNODE_ROOT", t.TempDir())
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
