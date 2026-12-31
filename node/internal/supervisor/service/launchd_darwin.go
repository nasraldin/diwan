//go:build darwin

package service

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// systemPaths: the program and the data under ~/Library/Application Support/<Name>, the agent in
// ~/Library/LaunchAgents.
func systemPaths() (Paths, error) {
	if paths, ok := isolatedPaths(); ok {
		return paths, nil
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return Paths{}, err
	}
	base := filepath.Join(home, "Library", "Application Support", Name)
	return Paths{
		Program:    filepath.Join(base, "program"),
		Data:       filepath.Join(base, "data"),
		Definition: filepath.Join(home, "Library", "LaunchAgents", LaunchdLabel+".plist"),
	}, nil
}

func checkPreviousService(p Paths) error {
	return refuseExisting(
		filepath.Join(filepath.Dir(p.Definition), "local."+previousName+".plist"),
		filepath.Join(filepath.Dir(filepath.Dir(p.Program)), previousName, "program"),
	)
}

func newManager(p Paths) manager { return &launchd{plist: p.Definition} }

// launchd runs the node as an agent of the user's session: started at login (RunAtLoad), started
// again only when it exits with an error (KeepAlive SuccessfulExit false, so `stop` holds), and
// its process group left alone when it exits (AbandonProcessGroup), so a PostgreSQL it started
// outlives a crash of the node and is adopted by the next one.
type launchd struct{ plist string }

// domain is the user's GUI session when there is one, the user's background domain otherwise
// (a login over SSH with no one at the screen).
func (l *launchd) domain(ctx context.Context) string {
	uid := strconv.Itoa(os.Getuid())
	if _, ok := probe(ctx, "launchctl", "print", "gui/"+uid); ok {
		return "gui/" + uid
	}
	return "user/" + uid
}

func (l *launchd) target(ctx context.Context) string { return l.domain(ctx) + "/" + serviceLabel() }

func (l *launchd) install(ctx context.Context, def Definition) error {
	if err := os.MkdirAll(filepath.Dir(l.plist), 0o750); err != nil {
		return err
	}
	if err := writeFile(l.plist, []byte(plist(def)), 0o644); err != nil {
		return err
	}
	// bootstrap loads it and, with RunAtLoad, starts it.
	if _, err := run(ctx, "launchctl", "bootstrap", l.domain(ctx), l.plist); err != nil {
		return fmt.Errorf("service: launchctl bootstrap: %w", err)
	}
	_, err := run(ctx, "launchctl", "enable", l.target(ctx))
	return err
}

func (l *launchd) uninstall(ctx context.Context) error {
	if !exists(l.plist) {
		return errNotInstalled
	}
	if err := l.stop(ctx); err != nil {
		return err
	}
	if err := unloadAgent(ctx, l.target(ctx)); err != nil {
		return fmt.Errorf("service: unload agent: %w", err)
	}
	return os.Remove(l.plist)
}

// A stopped agent still owns its label. Keep the plist and program until launchd
// confirms the label is free, including when an earlier install never loaded it.
func unloadAgent(ctx context.Context, target string) error {
	ctx, cancel := context.WithTimeout(ctx, stateTimeout)
	defer cancel()
	_, bootErr := run(ctx, "launchctl", "bootout", target)
	for {
		_, loaded, err := printAgent(ctx, target)
		if err != nil {
			return errors.Join(bootErr, err)
		}
		if !loaded {
			return nil
		}
		if bootErr != nil {
			return bootErr
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(200 * time.Millisecond):
		}
	}
}

func printAgent(ctx context.Context, target string) (string, bool, error) {
	out, err := run(ctx, "launchctl", "print", target)
	// launchctl print returns 113 for a missing service in an existing domain.
	if exit, ok := errors.AsType[*exec.ExitError](err); ok && exit.ExitCode() == 113 {
		return "", false, nil
	}
	return out, err == nil, err
}

func (l *launchd) start(ctx context.Context) error {
	if !exists(l.plist) {
		return errNotInstalled
	}
	_, err := run(ctx, "launchctl", "kickstart", l.target(ctx))
	return err
}

func (l *launchd) stop(ctx context.Context) error {
	st, err := l.state(ctx)
	if err != nil || st != StateRunning {
		return err
	}
	// SIGTERM: the node stops its services and exits 0, so KeepAlive does not start it again.
	if _, err := run(ctx, "launchctl", "kill", "SIGTERM", l.target(ctx)); err != nil {
		return err
	}
	return waitState(ctx, l, StateStopped)
}

func (l *launchd) state(ctx context.Context) (State, error) {
	if !exists(l.plist) {
		return StateNotInstalled, nil
	}
	out, loaded, err := printAgent(ctx, l.target(ctx))
	if err != nil {
		return "", err
	}
	if !loaded {
		return StateStopped, nil // installed but not loaded
	}
	for _, line := range strings.Split(out, "\n") {
		if strings.TrimSpace(line) == "state = running" {
			return StateRunning, nil
		}
	}
	return StateStopped, nil
}
