package service

import (
	"context"
	"errors"
	"os/exec"

	"node/internal/supervisor"
)

// State is what the service manager says about the service.
type State string

// The states.
const (
	StateNotInstalled   State = "not_installed"
	StateInstallBlocked State = State(supervisor.CodeInstallBlocked)
	StateStopped        State = "stopped"
	StateRunning        State = "running"
	// StateChanging is a service on its way to running or stopped (Windows' pending states):
	// a wait for stopped or running must not end on it.
	StateChanging State = "changing"
)

// Definition is what the service manager starts: the program, its arguments, and the file its
// output goes to when the manager keeps none of its own (launchd).
type Definition struct {
	Executable string
	Args       []string
	OutputLog  string
}

// manager is one system's service manager.
type manager interface {
	install(ctx context.Context, def Definition) error
	uninstall(ctx context.Context) error
	start(ctx context.Context) error
	stop(ctx context.Context) error
	state(ctx context.Context) (State, error)
}

// Warning is an error that does not stop an installation: it is reported and the work goes on
// (lingering that could not be turned on, so the node starts at login instead of at boot).
type Warning struct{ Err error }

func (w Warning) Error() string { return w.Err.Error() }
func (w Warning) Unwrap() error { return w.Err }

func isWarning(err error) bool {
	var w Warning
	return errors.As(err, &w)
}

// errNotInstalled is returned for an action on a service that is not installed.
var errNotInstalled = errors.New("service: not installed")

// command is a system tool (launchctl, systemctl, loginctl, sudo) with its arguments.
func command(ctx context.Context, name string, args ...string) *exec.Cmd {
	cmd := exec.CommandContext(ctx, name)
	cmd.Args = append(cmd.Args, args...)
	return cmd
}
