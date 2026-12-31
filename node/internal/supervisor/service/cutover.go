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

var errNewerConfig = errors.New("service: the installed configuration requires a newer program")

func incompatibleConfig(err error) bool {
	return errors.Is(err, errPreviousInstall) || errors.Is(err, errNewerConfig)
}

func configFailure(err error) (Health, error) {
	if incompatibleConfig(err) {
		return Health{Service: StateInstallBlocked, Problem: err.Error()}, err
	}
	return Health{}, err
}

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

// StartupConfig also guards starts by the OS service manager, which runs serve
// directly. An isolated service may have only its explicit configuration path
// when the manager does not inherit the installer's DIWAN_NODE_ROOT.
func (p Paths) StartupConfig(path string) (Config, error) {
	if path == "" {
		path = p.ConfigFile()
	}
	cfg, readErr := ReadConfig(path)
	if filepath.Clean(path) == p.ConfigFile() || filepath.Clean(cfg.Data) == p.Data {
		if err := p.checkPreviousInstall(); err != nil {
			return Config{}, err
		}
	}
	return cfg, readErr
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
