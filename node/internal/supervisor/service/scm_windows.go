//go:build windows

package service

import (
	"context"
	"errors"
	"fmt"
	"path/filepath"
	"time"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/svc"
	"golang.org/x/sys/windows/svc/mgr"
)

// Account is the service's own virtual account: no password, not an administrator, a security
// identifier of its own that the data folder's access list names (PostgreSQL refuses to run as
// an administrator, and SYSTEM is far more than the node needs).
const Account = `NT SERVICE\` + Name

// serviceAccount is the Windows virtual account of unitName. It matches Account when the
// install is the real one.
func serviceAccount() string { return `NT SERVICE\` + unitName() }

// systemPaths: the program in %ProgramFiles%\<Name>, the data in %ProgramData%\<Name>\data.
func systemPaths() (Paths, error) {
	if paths, ok := isolatedPaths(); ok {
		return paths, nil
	}
	program, err := windows.KnownFolderPath(windows.FOLDERID_ProgramFiles, 0)
	if err != nil {
		return Paths{}, err
	}
	data, err := windows.KnownFolderPath(windows.FOLDERID_ProgramData, 0)
	if err != nil {
		return Paths{}, err
	}
	return Paths{Program: filepath.Join(program, Name), Data: filepath.Join(data, Name, "data")}, nil
}

func newManager(Paths) manager { return &scm{} }

// scm is the Windows service control manager: an automatic service, restarted after a failure.
type scm struct{}

// Connecting to an installed node, including its status query, needs no administrator rights.
func (scm) open(access uint32) (*mgr.Mgr, *mgr.Service, error) {
	return openService(unitName(), access)
}

func checkPreviousService(p Paths) error {
	m, s, err := openService(previousName, windows.SERVICE_QUERY_STATUS)
	if errors.Is(err, errNotInstalled) {
		return refuseExisting(filepath.Join(filepath.Dir(p.Program), previousName, "node.json"))
	}
	if err != nil {
		return fmt.Errorf("service: cannot check previous registration: %w", err)
	}
	_ = s.Close()
	_ = m.Disconnect()
	return errPreviousInstall
}

func openService(name string, access uint32) (*mgr.Mgr, *mgr.Service, error) {
	unit, err := windows.UTF16PtrFromString(name)
	if err != nil {
		return nil, nil, err
	}
	handle, err := windows.OpenSCManager(nil, nil, windows.SC_MANAGER_CONNECT)
	if err != nil {
		return nil, nil, err
	}
	m := &mgr.Mgr{Handle: handle}
	service, err := windows.OpenService(handle, unit, access)
	if err != nil {
		_ = m.Disconnect()
		if errors.Is(err, windows.ERROR_SERVICE_DOES_NOT_EXIST) {
			return nil, nil, errNotInstalled
		}
		return nil, nil, err
	}
	return m, &mgr.Service{Name: name, Handle: service}, nil
}

func (scm) install(_ context.Context, def Definition) error {
	m, err := mgr.Connect()
	if err != nil {
		return err
	}
	defer func() { _ = m.Disconnect() }()
	s, err := m.CreateService(unitName(), def.Executable, mgr.Config{
		DisplayName:      unitName(),
		Description:      "The node: its API, workflows and services, running with no window open.",
		StartType:        mgr.StartAutomatic,
		ServiceStartName: serviceAccount(),
	}, def.Args...)
	if err != nil {
		return fmt.Errorf("service: create: %w", err)
	}
	defer func() { _ = s.Close() }()
	// Execute reports startup failures to SCM before exiting. By default Windows only
	// restarts a service that exits without reporting its stopped status.
	if err := s.SetRecoveryActionsOnNonCrashFailures(true); err != nil {
		return errors.Join(err, s.Delete())
	}
	if err := s.SetRecoveryActions(recoveryActions(), recoveryResetPeriod); err != nil {
		return errors.Join(err, s.Delete())
	}
	return nil
}

func (c scm) uninstall(ctx context.Context) error {
	_ = c.stop(ctx)
	m, s, err := c.open(windows.DELETE)
	if err != nil {
		return err
	}
	defer func() { _ = m.Disconnect() }()
	defer func() { _ = s.Close() }()
	return s.Delete()
}

func (c scm) start(ctx context.Context) error {
	m, s, err := c.open(windows.SERVICE_START)
	if err != nil {
		return err
	}
	defer func() { _ = m.Disconnect() }()
	defer func() { _ = s.Close() }()
	// Already running: the manager's own recovery started it first; the caller then waits for it
	// to answer, as for any start.
	if err := s.Start(); err != nil && !errors.Is(err, windows.ERROR_SERVICE_ALREADY_RUNNING) {
		return err
	}
	return waitState(ctx, c, StateRunning)
}

// recoveryActions restart the service after a failure: three times within a day, five seconds
// apart.
func recoveryActions() []mgr.RecoveryAction {
	return []mgr.RecoveryAction{
		{Type: mgr.ServiceRestart, Delay: 5 * time.Second},
		{Type: mgr.ServiceRestart, Delay: 5 * time.Second},
		{Type: mgr.ServiceRestart, Delay: 5 * time.Second},
		// SCM repeats its last action on subsequent failures.
		{Type: mgr.NoAction},
	}
}

const recoveryResetPeriod = uint32(24 * 60 * 60)

// pauseRecovery turns the restart-after-failure off for an upgrade, so the manager does not
// start a failing new program again while the previous one is being put back, and returns the
// function that turns it on again.
func (c scm) pauseRecovery(context.Context) (func(), error) {
	m, s, err := c.open(windows.SERVICE_CHANGE_CONFIG | windows.SERVICE_START)
	if err != nil {
		return nil, err
	}
	// Bring installations created by older versions onto the same recovery policy.
	if err := s.SetRecoveryActionsOnNonCrashFailures(true); err != nil {
		_ = s.Close()
		_ = m.Disconnect()
		return nil, err
	}
	if err := s.ResetRecoveryActions(); err != nil {
		_ = s.Close()
		_ = m.Disconnect()
		return nil, err
	}
	return func() {
		_ = s.SetRecoveryActions(recoveryActions(), recoveryResetPeriod)
		_ = s.Close()
		_ = m.Disconnect()
	}, nil
}

func (c scm) stop(ctx context.Context) error {
	m, s, err := c.open(windows.SERVICE_STOP | windows.SERVICE_QUERY_STATUS)
	if err != nil {
		return err
	}
	defer func() { _ = m.Disconnect() }()
	defer func() { _ = s.Close() }()
	st, err := s.Query()
	if err != nil {
		return err
	}
	if st.State == svc.Stopped {
		return nil
	}
	if _, err := s.Control(svc.Stop); err != nil {
		return err
	}
	return waitState(ctx, c, StateStopped)
}

func (c scm) state(context.Context) (State, error) {
	m, s, err := c.open(windows.SERVICE_QUERY_STATUS)
	if errors.Is(err, errNotInstalled) {
		return StateNotInstalled, nil
	}
	if err != nil {
		return StateStopped, err
	}
	defer func() { _ = m.Disconnect() }()
	defer func() { _ = s.Close() }()
	st, err := s.Query()
	if err != nil {
		return StateStopped, err
	}
	switch st.State {
	case svc.Running:
		return StateRunning, nil
	case svc.Stopped:
		return StateStopped, nil
	default:
		// Start, stop, pause or continue pending, or paused: not yet stopped, so a stop waits
		// for the process to be gone before the program is replaced or the service started.
		return StateChanging, nil
	}
}
