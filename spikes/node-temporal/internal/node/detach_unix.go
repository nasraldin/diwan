//go:build !windows

package node

import (
	"os/exec"
	"syscall"
)

// detach puts the child in its own session, so it is not stopped with the node's terminal.
func detach(cmd *exec.Cmd) { cmd.SysProcAttr = &syscall.SysProcAttr{Setsid: true} }
