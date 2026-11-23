//go:build !windows

package process

import (
	"os"
	"strconv"
	"syscall"
)

// exitStatus reads how a process ended.
func exitStatus(state *os.ProcessState) ExitStatus {
	code := state.ExitCode()
	if ws, ok := state.Sys().(syscall.WaitStatus); ok && code == -1 {
		// The code is -1 when a signal ended the process.
		return ExitStatus{Code: -1, Signal: signalName(ws.Signal())}
	}
	return ExitStatus{Code: code}
}

// signalName is the usual name of a signal.
func signalName(sig syscall.Signal) string {
	names := map[syscall.Signal]string{
		syscall.SIGHUP:  "SIGHUP",
		syscall.SIGINT:  "SIGINT",
		syscall.SIGQUIT: "SIGQUIT",
		syscall.SIGABRT: "SIGABRT",
		syscall.SIGKILL: "SIGKILL",
		syscall.SIGSEGV: "SIGSEGV",
		syscall.SIGPIPE: "SIGPIPE",
		syscall.SIGALRM: "SIGALRM",
		syscall.SIGTERM: "SIGTERM",
	}
	if name, ok := names[sig]; ok {
		return name
	}
	return "signal " + strconv.Itoa(int(sig))
}
