//go:build windows

package service

import (
	"crypto/rand"
	"encoding/hex"
	"os"
	"path/filepath"
	"strings"

	"golang.org/x/sys/windows"
)

// releaseSelf lets dir be removed when the running program is in it (`appnode uninstall` run
// from the installed program): Windows refuses to delete a running program but lets it be
// renamed, so it is moved to the temporary folder and deleted when the machine next starts.
func releaseSelf(dir string) error {
	self, err := os.Executable()
	if err != nil {
		return err
	}
	rel, err := filepath.Rel(dir, self)
	if err != nil || strings.HasPrefix(rel, "..") || filepath.IsAbs(rel) {
		return nil // not inside dir
	}
	raw := make([]byte, 8)
	if _, err := rand.Read(raw); err != nil {
		return err
	}
	moved := filepath.Join(os.TempDir(), Name+"-removed-"+hex.EncodeToString(raw)+".exe")
	if err := os.Rename(self, moved); err != nil {
		return err
	}
	p, err := windows.UTF16PtrFromString(moved)
	if err != nil {
		return err
	}
	return windows.MoveFileEx(p, nil, windows.MOVEFILE_DELAY_UNTIL_REBOOT)
}

// allowStoppingServiceProcesses turns on the administrator's SeDebugPrivilege for this command, so
// it can read the identity of, and stop, the PostgreSQL that the service runs under its own
// account (removal and upgrade stop one a killed node left). Administrators hold the privilege
// but it starts disabled; without it, a process of another account cannot be identified, and an
// unidentified process is never signalled. Nothing is reported if it cannot be turned on: the
// leftover then stays, as before.
func allowStoppingServiceProcesses() {
	var token windows.Token
	if err := windows.OpenProcessToken(windows.CurrentProcess(),
		windows.TOKEN_ADJUST_PRIVILEGES|windows.TOKEN_QUERY, &token); err != nil {
		return
	}
	defer func() { _ = token.Close() }()
	var luid windows.LUID
	name, err := windows.UTF16PtrFromString("SeDebugPrivilege")
	if err != nil || windows.LookupPrivilegeValue(nil, name, &luid) != nil {
		return
	}
	privileges := windows.Tokenprivileges{
		PrivilegeCount: 1,
		Privileges:     [1]windows.LUIDAndAttributes{{Luid: luid, Attributes: windows.SE_PRIVILEGE_ENABLED}},
	}
	_ = windows.AdjustTokenPrivileges(token, false, &privileges, 0, nil, nil)
}
