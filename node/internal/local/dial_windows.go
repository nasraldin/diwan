//go:build windows

package local

import (
	"context"
	"fmt"
	"net"
	"time"

	"golang.org/x/sys/windows"
)

// Dial connects to the node's local named pipe.
func Dial(ctx context.Context, e Endpoint) (net.Conn, error) {
	if e.Network != "npipe" {
		return nil, fmt.Errorf("local: dial %s is not supported on this system", e.Network)
	}
	path, err := windows.UTF16PtrFromString(e.Path)
	if err != nil {
		return nil, err
	}
	deadline, hasDeadline := ctx.Deadline()
	for {
		h, err := windows.CreateFile(path, windows.GENERIC_READ|windows.GENERIC_WRITE,
			0, nil, windows.OPEN_EXISTING, windows.FILE_FLAG_OVERLAPPED, 0)
		if err == nil {
			return newPipeConn(h, e.Path), nil
		}
		if err != windows.ERROR_PIPE_BUSY {
			return nil, err
		}
		wait := 100 * time.Millisecond
		if hasDeadline {
			left := time.Until(deadline)
			if left <= 0 {
				return nil, context.DeadlineExceeded
			}
			if wait > left {
				wait = left
			}
		}
		timer := time.NewTimer(wait)
		select {
		case <-ctx.Done():
			timer.Stop()
			return nil, ctx.Err()
		case <-timer.C:
		}
	}
}
