//go:build windows

package local

import (
	"context"
	"errors"
	"fmt"
	"net"
	"os"
	"sync"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

// Default pipe buffer sizes (bytes).
const pipeBuffer = 64 << 10

// Listen opens the named pipe for the node's API. The access list names SYSTEM, the
// administrators, the process's user (the service account when installed) and, when set, the
// SID of the user who may connect (the installer). Another user on the machine cannot connect.
func Listen(ctx context.Context, e Endpoint) (net.Listener, error) {
	return ListenWithAccess(ctx, e, "")
}

// ListenWithAccess is Listen with an optional SID (SDDL form) granted connect rights, so a
// Windows service running as NT SERVICE\diwan-node can accept the installing user's clients.
func ListenWithAccess(ctx context.Context, e Endpoint, accessSID string) (net.Listener, error) {
	if e.Network != "npipe" {
		return nil, fmt.Errorf("local: listen on %s is not supported on this system", e.Network)
	}
	sd, err := pipeSecurity(accessSID)
	if err != nil {
		return nil, err
	}
	sa := &windows.SecurityAttributes{
		Length:             uint32(unsafe.Sizeof(windows.SecurityAttributes{})),
		SecurityDescriptor: sd,
	}
	first, err := createPipe(e.Path, sa, true)
	if err != nil {
		return nil, err
	}
	l := &pipeListener{
		path: e.Path, sa: sa, next: first,
		accept: make(chan accepted), done: make(chan struct{}), stopped: make(chan struct{}),
	}
	go l.loop()
	go func() {
		select {
		case <-ctx.Done():
			_ = l.Close()
		case <-l.done:
		}
	}()
	return l, nil
}

func pipeSecurity(accessSID string) (*windows.SECURITY_DESCRIPTOR, error) {
	user, err := windows.GetCurrentProcessToken().GetTokenUser()
	if err != nil {
		return nil, err
	}
	// Protected DACL: SYSTEM, administrators, this process's user; optional extra SID (the
	// installer when the node runs as the service account).
	sddl := "D:P(A;;GA;;;SY)(A;;GA;;;BA)(A;;GA;;;" + user.User.Sid.String() + ")"
	if accessSID != "" && accessSID != user.User.Sid.String() {
		sddl += "(A;;GA;;;" + accessSID + ")"
	}
	return windows.SecurityDescriptorFromString(sddl)
}

func createPipe(path string, sa *windows.SecurityAttributes, first bool) (windows.Handle, error) {
	name, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return 0, err
	}
	flags := uint32(windows.PIPE_ACCESS_DUPLEX | windows.FILE_FLAG_OVERLAPPED)
	if first {
		flags |= windows.FILE_FLAG_FIRST_PIPE_INSTANCE
	}
	// HTTP reads and writes can overlap, and must be interruptible by deadlines.
	return windows.CreateNamedPipe(name, flags,
		windows.PIPE_TYPE_BYTE|windows.PIPE_READMODE_BYTE|windows.PIPE_WAIT,
		windows.PIPE_UNLIMITED_INSTANCES, pipeBuffer, pipeBuffer, 0, sa)
}

// connectPipe finishes the overlapped connection before os.NewFile takes ownership.
func connectPipe(h windows.Handle) error {
	event, err := windows.CreateEvent(nil, 1, 0, nil)
	if err != nil {
		return err
	}
	defer func() { _ = windows.CloseHandle(event) }()
	op := windows.Overlapped{HEvent: event}
	switch err := windows.ConnectNamedPipe(h, &op); err {
	case windows.ERROR_PIPE_CONNECTED:
		return nil
	case windows.ERROR_IO_PENDING:
		var transferred uint32
		return windows.GetOverlappedResult(h, &op, &transferred, true)
	default:
		return err
	}
}

type accepted struct {
	c   net.Conn
	err error
}

type pipeListener struct {
	path string
	sa   *windows.SecurityAttributes

	mu      sync.Mutex
	closed  bool
	next    windows.Handle
	accept  chan accepted
	done    chan struct{}
	stopped chan struct{}
}

func (l *pipeListener) loop() {
	defer close(l.stopped)
	for {
		l.mu.Lock()
		h := l.next
		l.next = 0
		closed := l.closed
		l.mu.Unlock()
		if closed {
			_ = windows.CloseHandle(h)
			return
		}
		if err := connectPipe(h); err != nil {
			_ = windows.CloseHandle(h)
			select {
			case <-l.done:
			case l.accept <- accepted{err: err}:
			}
			return
		}
		c := newPipeConn(h, l.path)
		select {
		case <-l.done:
			_ = c.Close()
			return
		case l.accept <- accepted{c: c}:
		}
		next, err := createPipe(l.path, l.sa, false)
		if err != nil {
			select {
			case <-l.done:
			case l.accept <- accepted{err: err}:
			}
			return
		}
		l.mu.Lock()
		if l.closed {
			l.mu.Unlock()
			_ = windows.CloseHandle(next)
			return
		}
		l.next = next
		l.mu.Unlock()
	}
}

func (l *pipeListener) Accept() (net.Conn, error) {
	select {
	case <-l.done:
		return nil, net.ErrClosed
	case a := <-l.accept:
		// Close wakes ConnectNamedPipe with a client connection. If both channels
		// became ready, never hand that wake-up connection to the HTTP server.
		select {
		case <-l.done:
			if a.c != nil {
				_ = a.c.Close()
			}
			return nil, net.ErrClosed
		default:
			return a.c, a.err
		}
	}
}

func (l *pipeListener) Close() error {
	l.mu.Lock()
	if l.closed {
		l.mu.Unlock()
		<-l.stopped
		return nil
	}
	l.closed = true
	close(l.done)
	path := l.path
	l.mu.Unlock()
	// Unblock a waiting ConnectNamedPipe by connecting as a client, then drop it.
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if c, err := Dial(ctx, Endpoint{Network: "npipe", Path: path}); err == nil {
		_ = c.Close()
	}
	<-l.stopped
	return nil
}

func (l *pipeListener) Addr() net.Addr { return pipeAddr(l.path) }

type pipeAddr string

func (a pipeAddr) Network() string { return "npipe" }
func (a pipeAddr) String() string  { return string(a) }

type pipeConn struct {
	file *os.File
	path string
}

func newPipeConn(h windows.Handle, path string) net.Conn {
	return &pipeConn{file: os.NewFile(uintptr(h), path), path: path}
}

func (c *pipeConn) Read(b []byte) (int, error) {
	n, err := c.file.Read(b)
	// net/http uses a read deadline to interrupt its background read after each request.
	// Return the net.Error directly so it keeps the connection alive after that deadline.
	if errors.Is(err, os.ErrDeadlineExceeded) {
		return n, os.ErrDeadlineExceeded
	}
	return n, err
}

func (c *pipeConn) Write(b []byte) (int, error) { return c.file.Write(b) }
func (c *pipeConn) Close() error                { return c.file.Close() }
func (c *pipeConn) LocalAddr() net.Addr         { return pipeAddr(c.path) }
func (c *pipeConn) RemoteAddr() net.Addr        { return pipeAddr(c.path) }
func (c *pipeConn) SetDeadline(t time.Time) error {
	return c.file.SetDeadline(t)
}
func (c *pipeConn) SetReadDeadline(t time.Time) error {
	return c.file.SetReadDeadline(t)
}
func (c *pipeConn) SetWriteDeadline(t time.Time) error {
	return c.file.SetWriteDeadline(t)
}
