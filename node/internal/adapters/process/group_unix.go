//go:build !windows

package process

import "syscall"

// hasGroups is whether the system has process groups the agent's children can be reached by.
const hasGroups = true

// sysProcAttr puts the agent in its own process group, so signals reach its children too.
func sysProcAttr() *syscall.SysProcAttr { return &syscall.SysProcAttr{Setpgid: true} }

// killGroup sends sig to the process group pgid; signal 0 only asks whether it has members.
func killGroup(pgid int, sig syscall.Signal) error { return syscall.Kill(-pgid, sig) }
