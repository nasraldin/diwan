package local

import (
	"crypto/sha256"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

// Name is the fixed Windows pipe leaf and the socket file stem.
// Neutral (ADR-0022): packaging sets the brand's later.
const Name = "appnode"

// maxUnixPath is the longest path a Unix domain socket can bind on macOS (sun_path is 104
// bytes including the trailing NUL). Linux allows more; we keep one limit for every system.
const maxUnixPath = 103

// Endpoint is where the node listens for local clients.
type Endpoint struct {
	// Network is "unix" or "npipe".
	Network string
	// Path is the Unix socket path, or the Windows pipe path (`\\.\pipe\…`).
	Path string
}

// Default is the local endpoint for a node's data folder on this system.
func Default(dataDir string) Endpoint {
	if runtime.GOOS == "windows" {
		return Endpoint{Network: "npipe", Path: `\\.\pipe\` + Name}
	}
	return Endpoint{Network: "unix", Path: unixPath(dataDir)}
}

// unixPath is a short, absolute socket path for dataDir. macOS rejects paths longer than
// maxUnixPath, so the socket lives under the runtime folder (or a short temp folder), with a
// fingerprint of the data folder so two installations do not share one socket.
func unixPath(dataDir string) string {
	base := os.Getenv("XDG_RUNTIME_DIR")
	if base == "" {
		base = filepath.Join(os.TempDir(), fmt.Sprintf("%s-%d", Name, os.Getuid()))
	}
	sum := sha256.Sum256([]byte(filepath.Clean(dataDir)))
	path := filepath.Join(base, fmt.Sprintf("%s-%x.sock", Name, sum[:4]))
	if abs, err := filepath.Abs(path); err == nil {
		path = abs
	}
	if len(path) <= maxUnixPath {
		return path
	}
	// Last resort: a minimal name under TempDir (still unique per data folder).
	return filepath.Join(os.TempDir(), fmt.Sprintf("%s-%x.sock", Name, sum[:6]))
}

// Parse reads an endpoint from the configuration's local field.
func Parse(s string) (Endpoint, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return Endpoint{}, fmt.Errorf("local: empty endpoint")
	}
	switch {
	case strings.HasPrefix(s, `\\.\pipe\`) || strings.HasPrefix(s, `//./pipe/`):
		path := strings.ReplaceAll(s, `/`, `\`)
		if !strings.HasPrefix(path, `\\.\pipe\`) || path == `\\.\pipe\` {
			return Endpoint{}, fmt.Errorf("local: bad named pipe %q", s)
		}
		return Endpoint{Network: "npipe", Path: path}, nil
	case filepath.IsAbs(s):
		if runtime.GOOS != "windows" && len(s) > maxUnixPath {
			return Endpoint{}, fmt.Errorf("local: socket path longer than %d bytes", maxUnixPath)
		}
		return Endpoint{Network: "unix", Path: s}, nil
	default:
		return Endpoint{}, fmt.Errorf("local: %q is not a Unix socket path or a named pipe", s)
	}
}

// String is the form stored in node.json.
func (e Endpoint) String() string { return e.Path }

// IsLocal reports whether the endpoint is a Unix socket or a named pipe (not TCP).
func (e Endpoint) IsLocal() bool {
	return e.Network == "unix" || e.Network == "npipe"
}
