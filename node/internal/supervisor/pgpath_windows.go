//go:build windows

package supervisor

import "path/filepath"

// pgCtlPath is a path as pg_ctl passes it to the postmaster: PostgreSQL canonicalises paths on
// Windows with forward slashes (C:/Users/...), and the identity check compares exactly.
func pgCtlPath(path string) string { return filepath.ToSlash(path) }
