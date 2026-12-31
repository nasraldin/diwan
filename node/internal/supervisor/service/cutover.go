package service

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
)

// A previous beta has a different service identity, store and credential namespace.
// Inspect only registration and path metadata. Never open, copy or remove the old store.
const previousName = "appnode"

var errPreviousInstall = errors.New("service: previous beta installation found. Stop it, verify a separate backup of data and credentials, then retire it before a clean install. See docs/user-guide/update-and-uninstall.md")

func (p Paths) checkPreviousInstall() error {
	if isolated() {
		// An explicitly isolated root must never inspect the host installation.
		return refuseExisting(filepath.Join(p.Program, exeName(previousName)))
	}
	if err := checkPreviousService(p); err != nil {
		return err
	}
	// On every platform data is stored under <platform data root>/<service>/data.
	return refuseExisting(filepath.Join(filepath.Dir(filepath.Dir(p.Data)), previousName, "data"))
}

func refuseExisting(paths ...string) error {
	for _, path := range paths {
		if _, err := os.Lstat(path); err == nil {
			return errPreviousInstall
		} else if !errors.Is(err, os.ErrNotExist) {
			return fmt.Errorf("service: cannot rule out an existing installation: %w", err)
		}
	}
	return nil
}
