//go:build !windows

package main

import (
	"context"
	"errors"
	"os"
	"path/filepath"

	"node/internal/supervisor/service"
)

func registerDesktopRunner(_ context.Context, paths service.Paths, dir string) error {
	path := filepath.Join(paths.Data, "desktop-runner-home")
	tmp, err := os.CreateTemp(paths.Data, "runner-home-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	_, writeErr := tmp.WriteString(dir)
	if err := errors.Join(writeErr, tmp.Close()); err != nil {
		return err
	}
	if err := os.Link(tmp.Name(), path); !errors.Is(err, os.ErrExist) {
		return err
	}
	current, err := os.ReadFile(path)
	if err == nil && string(current) != dir {
		return errors.New("a different home is already registered for this node")
	}
	return err
}

func checkRunnerRegistration(_ context.Context, paths service.Paths, dir string) error {
	if os.Geteuid() == 0 {
		return errors.New("the local agent must run as the signed-in user")
	}
	current, err := os.ReadFile(filepath.Join(paths.Data, "desktop-runner-home"))
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	if string(current) != dir {
		return errors.New("a different home is already registered for this node")
	}
	return nil
}
