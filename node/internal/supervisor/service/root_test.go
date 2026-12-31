package service

import (
	"strings"
	"testing"
)

func TestIsolatedRootKeepsItsOwnService(t *testing.T) {
	t.Setenv("DIWAN_NODE_ROOT", t.TempDir())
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
	t.Setenv("DIWAN_NODE_ROOT", "relative")
	if isolated() {
		t.Fatal("a relative DIWAN_NODE_ROOT was treated as an isolated install")
	}
}

func TestIsolatedRootsHaveSeparateLocalEndpoints(t *testing.T) {
	var endpoints []string
	for range 2 {
		t.Setenv("DIWAN_NODE_ROOT", t.TempDir())
		paths, err := systemPaths()
		if err != nil {
			t.Fatal(err)
		}
		in := &Installation{Paths: paths}
		cfg, err := in.config(InstallOptions{})
		if err != nil {
			t.Fatal(err)
		}
		endpoints = append(endpoints, cfg.Local)
	}
	if endpoints[0] == endpoints[1] {
		t.Fatalf("both isolated installations listen on %q", endpoints[0])
	}
}
