//go:build !windows

package local

import (
	"context"
	"fmt"
	"net"
	"os"
	"path/filepath"
)

// Listen opens the endpoint for the node's API. The socket file is owner-only (0600) in an
// owner-only folder, so another user on the machine cannot connect.
func Listen(ctx context.Context, e Endpoint) (net.Listener, error) {
	return ListenWithAccess(ctx, e, "")
}

// ListenWithAccess is Listen; the access SID is a Windows named-pipe concern and ignored here.
func ListenWithAccess(ctx context.Context, e Endpoint, _ string) (net.Listener, error) {
	if e.Network != "unix" {
		return nil, fmt.Errorf("local: listen on %s is not supported on this system", e.Network)
	}
	if err := os.MkdirAll(filepath.Dir(e.Path), 0o700); err != nil {
		return nil, err
	}
	// A previous unclean stop leaves the socket file; remove it before binding.
	if err := os.Remove(e.Path); err != nil && !os.IsNotExist(err) {
		return nil, err
	}
	var lc net.ListenConfig
	ln, err := lc.Listen(ctx, "unix", e.Path)
	if err != nil {
		return nil, err
	}
	if err := os.Chmod(e.Path, 0o600); err != nil {
		_ = ln.Close()
		return nil, err
	}
	return &unixListener{Listener: ln, path: e.Path}, nil
}

// unixListener removes the socket file when closed.
type unixListener struct {
	net.Listener
	path string
}

func (l *unixListener) Close() error {
	err := l.Listener.Close()
	_ = os.Remove(l.path)
	return err
}
