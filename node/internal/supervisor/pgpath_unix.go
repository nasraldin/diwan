//go:build !windows

package supervisor

// pgCtlPath is a path as pg_ctl passes it to the postmaster: unchanged on macOS and Linux.
func pgCtlPath(path string) string { return path }
