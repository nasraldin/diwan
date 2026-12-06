//go:build !windows

package service

// releaseSelf is only needed on Windows: elsewhere a running program's file can be removed.
func releaseSelf(string) error { return nil }

// allowStoppingServiceProcesses is only needed on Windows: elsewhere the service runs as the user
// who installs it, who can already read and signal its processes.
func allowStoppingServiceProcesses() {
	// A user-owned service requires no additional process privileges on Unix.
}
