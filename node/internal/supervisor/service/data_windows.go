//go:build windows

package service

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"unsafe"

	"golang.org/x/sys/windows"
)

// prepareData makes the data folder and the folder above it (%ProgramData%\diwan-node), owned by the
// administrators, with an access list of their own, not inherited from %ProgramData% (where every
// user may create folders): full control for SYSTEM, the administrators and the service's virtual
// account, inherited by everything below; no one else. A folder made now gets it as it is created,
// so no one can open it first; one that exists must already belong to the administrators or the
// system (see trustFolder), and gets it again.
func prepareData(dir string) error {
	sd, err := dataSecurity()
	if err != nil {
		return err
	}
	for _, d := range []string{filepath.Dir(dir), dir} {
		if err := secureFolder(d, sd); err != nil {
			return err
		}
	}
	return nil
}

// dataSecurity is the data folder's security: owned by the administrators, with a protected
// access list.
func dataSecurity() (*windows.SECURITY_DESCRIPTOR, error) {
	account, _, _, err := windows.LookupSID("", serviceAccount())
	if err != nil {
		return nil, err
	}
	return windows.SecurityDescriptorFromString(
		"O:BAD:P(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;FA;;;" + account.String() + ")")
}

// securityAttributesSize is the size Windows expects in SECURITY_ATTRIBUTES' first field.
const securityAttributesSize = uint32(unsafe.Sizeof(windows.SecurityAttributes{}))

func secureFolder(dir string, sd *windows.SECURITY_DESCRIPTOR) error {
	path, err := windows.UTF16PtrFromString(dir)
	if err != nil {
		return err
	}
	sa := windows.SecurityAttributes{
		Length:             securityAttributesSize,
		SecurityDescriptor: sd,
	}
	err = windows.CreateDirectory(path, &sa)
	if err == nil {
		return nil
	}
	if !errors.Is(err, windows.ERROR_ALREADY_EXISTS) {
		return err
	}
	if err := trustFolder(dir); err != nil {
		return err
	}
	owner, _, err := sd.Owner()
	if err != nil {
		return err
	}
	dacl, _, err := sd.DACL()
	if err != nil {
		return err
	}
	return windows.SetNamedSecurityInfo(dir, windows.SE_FILE_OBJECT,
		windows.OWNER_SECURITY_INFORMATION|windows.DACL_SECURITY_INFORMATION|windows.PROTECTED_DACL_SECURITY_INFORMATION,
		owner, nil, dacl, nil)
}

// trustFolder refuses a folder the service would run programs from, or keep its data in, that
// is not a plain folder (a link or a junction can lead anywhere) or that does not belong to the
// system or the administrators (trustedOwner): whoever owns a folder can change its access list, so a folder
// another user made first stays theirs.
func trustFolder(dir string) error {
	fi, err := os.Lstat(dir)
	if err != nil {
		return err
	}
	if fi.Mode().Type() != os.ModeDir {
		return fmt.Errorf("service: %s is not a plain folder; remove it and install again", dir)
	}
	sd, err := windows.GetNamedSecurityInfo(dir, windows.SE_FILE_OBJECT, windows.OWNER_SECURITY_INFORMATION)
	if err != nil {
		return err
	}
	owner, _, err := sd.Owner()
	if err != nil {
		return err
	}
	if !trustedOwner(owner) {
		return fmt.Errorf("service: %s belongs to %s, not to the administrators or the system; remove it and install again", dir, owner)
	}
	return nil
}

// trustedOwner is the system, the administrators, or the administrator running this command
// (Windows can make the creator the owner rather than the administrators' group).
func trustedOwner(owner *windows.SID) bool {
	if owner.IsWellKnown(windows.WinLocalSystemSid) || owner.IsWellKnown(windows.WinBuiltinAdministratorsSid) {
		return true
	}
	user, err := windows.GetCurrentProcessToken().GetTokenUser()
	return err == nil && windows.EqualSid(owner, user.User.Sid)
}

func validateDesktopUserSID(value string) error {
	sid, err := windows.StringToSid(value)
	if err != nil || sid.String() != value {
		return errors.New("invalid desktop user SID")
	}
	_, _, kind, err := sid.LookupAccount("")
	if err != nil || kind != windows.SidTypeUser {
		return errors.New("desktop pipe access requires a user SID")
	}
	return nil
}
