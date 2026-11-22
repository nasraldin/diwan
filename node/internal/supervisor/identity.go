package supervisor

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/shirou/gopsutil/v4/process"
)

// Identity is who a process is, beyond its id (ids are reused): its exact argument vector and
// when it started, in milliseconds since the Unix epoch. Signals go only to a process whose
// argument vector equals the one we would start, element by element (a single argument with a
// space is not two arguments), and whose start time is the recorded one. The start time is a
// point in time, not a local clock reading, so a time-zone change does not alter it.
type Identity struct {
	PID       int32    `json:"pid"`
	Command   []string `json:"command"`
	StartedAt int64    `json:"startedAtUnixMs"`
}

// Identify reads the identity of the running process pid.
func Identify(ctx context.Context, pid int32) (Identity, error) {
	p, err := process.NewProcessWithContext(ctx, pid)
	if err != nil {
		return Identity{}, err
	}
	argv, err := p.CmdlineSliceWithContext(ctx)
	if err != nil {
		return Identity{}, err
	}
	started, err := p.CreateTimeWithContext(ctx)
	if err != nil {
		return Identity{}, err
	}
	if len(argv) == 0 {
		return Identity{}, errors.New("supervisor: process has no command line")
	}
	return Identity{PID: pid, Command: argv, StartedAt: started}, nil
}

// IsAlive reports whether a process with this id exists and runs. A zombie (exited, not yet
// reaped by its parent) has stopped running and is not alive.
func IsAlive(ctx context.Context, pid int32) bool {
	ok, err := process.PidExistsWithContext(ctx, pid)
	if err != nil || !ok {
		return false
	}
	p, err := process.NewProcessWithContext(ctx, pid)
	if err != nil {
		return false
	}
	status, err := p.StatusWithContext(ctx)
	return err != nil || !slices.Contains(status, process.Zombie)
}

// SameProcess reports whether id.PID is still exactly the process id names. A process whose
// identity cannot be read is not the same (fail-safe: it is never signalled).
func SameProcess(ctx context.Context, id Identity) bool {
	if id.PID <= 0 || id.StartedAt == 0 || len(id.Command) == 0 || !IsAlive(ctx, id.PID) {
		return false
	}
	now, err := Identify(ctx, id.PID)
	return err == nil && now.StartedAt == id.StartedAt && slices.Equal(now.Command, id.Command)
}

// WaitForExit waits until the process is gone; false when it is still there after timeout.
func WaitForExit(ctx context.Context, pid int32, timeout time.Duration) bool {
	deadline := time.Now().Add(timeout)
	for IsAlive(ctx, pid) {
		if time.Now().After(deadline) || !sleep(ctx, 50*time.Millisecond) {
			return false
		}
	}
	return true
}
