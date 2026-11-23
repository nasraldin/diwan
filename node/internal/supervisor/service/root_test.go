package service

import (
	"strings"
	"testing"
)

func TestIsolatedRootKeepsItsOwnService(t *testing.T) {
	t.Setenv("APPNODE_ROOT", t.TempDir())
	paths, err := systemPaths()
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(paths.Program, isolateRoot()) || !strings.HasPrefix(paths.Data, isolateRoot()) {
		t.Fatalf("paths = %+v, want them under the isolated root", paths)
	}
	if serviceLabel() == LaunchdLabel {
		t.Fatal("the isolated install reused the real launchd label")
	}
	if unitName() == Name {
		t.Fatal("the isolated install reused the real unit name")
	}
}

func TestRelativeRootIsIgnored(t *testing.T) {
	t.Setenv("APPNODE_ROOT", "relative")
	if isolated() {
		t.Fatal("a relative APPNODE_ROOT was treated as an isolated install")
	}
}
