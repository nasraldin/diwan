//go:build windows

package local_test

import (
	"context"
	"errors"
	"net"
	"testing"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"

	"node/internal/local"
)

func TestAnotherUserOnTheMachineCannotConnect(t *testing.T) {
	ctx := t.Context()
	e := local.Endpoint{Network: "npipe", Path: `\\.\pipe\` + local.Name + "-acl"}
	ln, err := local.Listen(ctx, e)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = ln.Close() }()

	name, err := windows.UTF16PtrFromString(e.Path)
	if err != nil {
		t.Fatal(err)
	}
	h, err := windows.CreateFile(name, windows.GENERIC_READ|windows.GENERIC_WRITE|windows.READ_CONTROL,
		0, nil, windows.OPEN_EXISTING, windows.FILE_FLAG_OVERLAPPED, 0)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = windows.CloseHandle(h) }()
	sd, err := windows.GetSecurityInfo(h, windows.SE_KERNEL_OBJECT, windows.DACL_SECURITY_INFORMATION)
	if err != nil {
		t.Fatal(err)
	}
	dacl, _, err := sd.DACL()
	if err != nil || dacl == nil {
		t.Fatalf("dacl: %v", err)
	}
	world, err := windows.CreateWellKnownSid(windows.WinWorldSid)
	if err != nil {
		t.Fatal(err)
	}
	for i := uint32(0); i < uint32(dacl.AceCount); i++ {
		var ace *windows.ACCESS_ALLOWED_ACE
		if err := windows.GetAce(dacl, i, &ace); err != nil {
			t.Fatal(err)
		}
		if ace.Header.AceType != windows.ACCESS_ALLOWED_ACE_TYPE {
			continue
		}
		sid := (*windows.SID)(unsafe.Pointer(&ace.SidStart))
		if windows.EqualSid(sid, world) {
			t.Fatal("the pipe allows Everyone; another user could connect")
		}
	}
}

func TestClosingAnIdleListenerReleasesThePipe(t *testing.T) {
	e := testEndpoint(t)
	for range 10 {
		ln, err := local.Listen(t.Context(), e)
		if err != nil {
			t.Fatal(err)
		}
		if err := ln.Close(); err != nil {
			t.Fatal(err)
		}
	}
}

func TestConcurrentCloseReleasesPendingAcceptAndAllowsReopen(t *testing.T) {
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	endpoint := testEndpoint(t)
	ln, err := local.Listen(ctx, endpoint)
	if err != nil {
		t.Fatal(err)
	}
	accepted := make(chan error, 1)
	go func() {
		conn, err := ln.Accept()
		if conn != nil {
			_ = conn.Close()
		}
		accepted <- err
	}()
	closed := make(chan error, 2)
	for range 2 {
		go func() { closed <- ln.Close() }()
	}
	for range 2 {
		select {
		case err := <-closed:
			if err != nil {
				t.Fatal(err)
			}
		case <-ctx.Done():
			t.Fatal("concurrent Close did not release the named pipe")
		}
	}
	select {
	case err := <-accepted:
		if !errors.Is(err, net.ErrClosed) {
			t.Fatalf("pending Accept returned %v", err)
		}
	case <-ctx.Done():
		t.Fatal("Accept did not return after Close")
	}
	reopened, err := local.Listen(ctx, endpoint)
	if err != nil {
		t.Fatal(err)
	}
	if err := reopened.Close(); err != nil {
		t.Fatal(err)
	}
}
