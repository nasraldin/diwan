//go:build windows

package node

import (
	"os/exec"
	"syscall"
)

// detach starts the child in its own process group with no console, so it outlives the node.
func detach(cmd *exec.Cmd) {
	const createNewProcessGroup, detachedProcess = 0x00000200, 0x00000008
	cmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: createNewProcessGroup | detachedProcess}
}
