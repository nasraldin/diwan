//go:build !windows

package local_test

import (
	"os"
	"path/filepath"
	"testing"

	"node/internal/local"
)

func TestAnotherUserOnTheMachineCannotConnect(t *testing.T) {
	ctx := t.Context()
	e := local.Default(t.TempDir())
	ln, err := local.Listen(ctx, e)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = ln.Close() }()

	fi, err := os.Stat(e.Path)
	if err != nil {
		t.Fatal(err)
	}
	if perm := fi.Mode().Perm(); perm&0o077 != 0 {
		t.Fatalf("socket mode %04o allows group or other; another user could connect", perm)
	}
	if perm := fi.Mode().Perm(); perm&0o600 != 0o600 {
		t.Fatalf("socket mode %04o is not owner read/write", perm)
	}
	// The data folder itself is owner-only after Listen's MkdirAll(0700).
	dirInfo, err := os.Stat(filepath.Dir(e.Path))
	if err != nil {
		t.Fatal(err)
	}
	if perm := dirInfo.Mode().Perm(); perm&0o077 != 0 {
		t.Fatalf("socket folder mode %04o allows group or other", perm)
	}

	// Owner can dial.
	c, err := local.Dial(ctx, e)
	if err != nil {
		t.Fatal(err)
	}
	_ = c.Close()
}
