//go:build !windows

package local

import (
	"context"
	"fmt"
	"net"
)

// Dial connects to the node's local endpoint.
func Dial(ctx context.Context, e Endpoint) (net.Conn, error) {
	if e.Network != "unix" {
		return nil, fmt.Errorf("local: dial %s is not supported on this system", e.Network)
	}
	var d net.Dialer
	return d.DialContext(ctx, "unix", e.Path)
}
