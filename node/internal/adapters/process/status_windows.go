//go:build windows

package process

import "os"

// exitStatus reads how a process ended; Windows has no signals, only exit codes.
func exitStatus(state *os.ProcessState) ExitStatus {
	return ExitStatus{Code: state.ExitCode()}
}
