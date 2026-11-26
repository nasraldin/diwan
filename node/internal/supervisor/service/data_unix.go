//go:build !windows

package service

import (
	"fmt"
	"os"
	"path/filepath"
	"syscall"
)

// prepareData creates the data folder, readable by its owner only (the service runs as the
// user who installed it), also when an earlier installation left it with other permissions. A
// folder that exists must be the user's own (see trustFolder).
func prepareData(dir string) error {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	if err := trustFolder(dir); err != nil {
		return err
	}
	root, err := os.OpenRoot(filepath.Dir(dir))
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	return root.Chmod(filepath.Base(dir), os.ModeDir|0o700)
}

// trustFolder refuses a folder the service would run programs from, or keep its data in, that
// is not a plain folder (a link can lead anywhere) or that is not the user's own: the service
// runs as the user, so no one else may own or write what it runs.
func trustFolder(dir string) error {
	fi, err := os.Lstat(dir)
	if err != nil {
		return err
	}
	if fi.Mode().Type() != os.ModeDir {
		return fmt.Errorf("service: %s is not a plain folder; remove it and install again", dir)
	}
	st, ok := fi.Sys().(*syscall.Stat_t)
	if !ok || int(st.Uid) != os.Getuid() || fi.Mode().Perm()&0o022 != 0 {
		return fmt.Errorf("service: %s is not yours alone (owner or permissions); remove it and install again", dir)
	}
	return nil
}

func validateDesktopUserSID(string) error {
	return fmt.Errorf("a desktop user SID is only valid on Windows")
}
