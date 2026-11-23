//go:build linux

package service

import (
	"context"
	"fmt"
	"os"
	"os/user"
	"path/filepath"
	"strings"
)

// systemPaths: the program and the data under $XDG_DATA_HOME/<Name> (~/.local/share), the unit
// under $XDG_CONFIG_HOME/systemd/user (~/.config).
func systemPaths() (Paths, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return Paths{}, err
	}
	data := os.Getenv("XDG_DATA_HOME")
	if !filepath.IsAbs(data) {
		data = filepath.Join(home, ".local", "share")
	}
	config := os.Getenv("XDG_CONFIG_HOME")
	if !filepath.IsAbs(config) {
		config = filepath.Join(home, ".config")
	}
	base := filepath.Join(data, Name)
	return Paths{
		Program:    filepath.Join(base, "program"),
		Data:       filepath.Join(base, "data"),
		Definition: filepath.Join(config, "systemd", "user", Name+".service"),
	}, nil
}

func newManager(p Paths) manager { return &systemd{unit: p.Definition} }

// systemd runs the node as a user unit. Lingering starts the user's manager at boot, so the node
// runs with no one logged in. KillMode=process: stopping the unit signals the node alone (it
// stops its services itself), and a crash of the node leaves PostgreSQL running for the restarted
// node to adopt, as ADR-0023 point 3 requires; systemd would otherwise kill the whole group.
type systemd struct{ unit string }

func (s *systemd) systemctl(ctx context.Context, args ...string) (string, error) {
	return run(ctx, "systemctl", append([]string{"--user"}, args...)...)
}

func (s *systemd) install(ctx context.Context, def Definition) error {
	if err := os.MkdirAll(filepath.Dir(s.unit), 0o750); err != nil {
		return err
	}
	if err := writeFile(s.unit, []byte(unit(def)), 0o644); err != nil {
		return err
	}
	if _, err := s.systemctl(ctx, "daemon-reload"); err != nil {
		return err
	}
	if _, err := s.systemctl(ctx, "enable", "--now", Name+".service"); err != nil {
		return err
	}
	return enableLinger(ctx)
}

// enableLinger lets the user's manager, and so the node, start at boot. Allowed for oneself by
// polkit's default rules in a local session; an SSH session may need sudo, which is tried without
// a password prompt (-n).
func enableLinger(ctx context.Context) error {
	u, err := user.Current()
	if err != nil {
		return err
	}
	if _, ok := probe(ctx, "loginctl", "enable-linger", u.Username); ok {
		return nil
	}
	if _, ok := probe(ctx, "sudo", "-n", "loginctl", "enable-linger", u.Username); ok {
		return nil
	}
	return Warning{fmt.Errorf("service: lingering could not be turned on for %s: the node will start at login, not at boot (run: loginctl enable-linger %s)", u.Username, u.Username)}
}

func (s *systemd) uninstall(ctx context.Context) error {
	if !exists(s.unit) {
		return errNotInstalled
	}
	_, _ = s.systemctl(ctx, "disable", "--now", Name+".service")
	if err := os.Remove(s.unit); err != nil {
		return err
	}
	_, err := s.systemctl(ctx, "daemon-reload")
	return err
}

func (s *systemd) start(ctx context.Context) error {
	if !exists(s.unit) {
		return errNotInstalled
	}
	// A unit that kept failing (a build that does not start, restarted until systemd's start
	// limit) is refused by `start` until its failure is cleared: clear it, as a rollback needs.
	_, _ = s.systemctl(ctx, "reset-failed", Name+".service")
	_, err := s.systemctl(ctx, "start", Name+".service")
	return err
}

func (s *systemd) stop(ctx context.Context) error {
	if !exists(s.unit) {
		return errNotInstalled
	}
	_, err := s.systemctl(ctx, "stop", Name+".service")
	return err
}

func (s *systemd) state(ctx context.Context) (State, error) {
	if !exists(s.unit) {
		return StateNotInstalled, nil
	}
	out, err := s.systemctl(ctx, "show", "--property=ActiveState", "--value", Name+".service")
	if err != nil {
		return StateStopped, err
	}
	if strings.TrimSpace(out) == "active" {
		return StateRunning, nil
	}
	return StateStopped, nil
}
