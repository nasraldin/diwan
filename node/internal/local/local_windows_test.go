//go:build windows

package local_test

import (
	"testing"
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

	sd, err := windows.GetNamedSecurityInfo(e.Path, windows.SE_KERNEL_OBJECT, windows.DACL_SECURITY_INFORMATION)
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

	c, err := local.Dial(ctx, e)
	if err != nil {
		t.Fatal(err)
	}
	_ = c.Close()
}
