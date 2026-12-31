//go:build !windows

package supervisor

import (
	"context"
	"os"
	"os/exec"
	"syscall"
	"time"
)

// signal sends sig to pid; false when it could not be sent.
func signal(pid int32, sig os.Signal) bool {
	s, ok := sig.(syscall.Signal)
	if !ok {
		return false
	}
	return syscall.Kill(int(pid), s) == nil
}

// stopChild asks a child program to stop (SIGTERM).
func stopChild(p *os.Process) error { return p.Signal(syscall.SIGTERM) }

func startInitdb(_ context.Context, cmd *exec.Cmd) (func() error, error) {
	cmd.Cancel = func() error { return stopChild(cmd.Process) }
	cmd.WaitDelay = 5 * time.Second
	return cmd.Wait, cmd.Start()
}
