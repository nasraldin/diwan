//go:build windows

package process

import "syscall"

// hasGroups is false: Windows has no process groups to signal. Terminate and Interrupt end the
// agent itself, as they do in the TypeScript runner.
const hasGroups = false

// sysProcAttr starts the agent without a console window, in its own group.
func sysProcAttr() *syscall.SysProcAttr {
	return &syscall.SysProcAttr{CreationFlags: syscall.CREATE_NEW_PROCESS_GROUP, HideWindow: true}
}

// killGroup is never called on Windows.
func killGroup(int, syscall.Signal) error { return syscall.EWINDOWS }
