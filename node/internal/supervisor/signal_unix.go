//go:build !windows

package supervisor

import (
	"os"
	"syscall"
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
