//go:build linux

package service

import (
	"path/filepath"
	"testing"
)

func TestIsolatedRuntimeOperationsAddressTheServiceUnit(t *testing.T) {
	t.Setenv("DIWAN_NODE_ROOT", t.TempDir())
	paths, err := systemPaths()
	if err != nil {
		t.Fatal(err)
	}
	manager := systemd{unit: paths.Definition}
	if name := manager.name(); name != unitName()+".service" || filepath.IsAbs(name) {
		t.Fatalf("systemctl runtime operand = %q, want the isolated service name", name)
	}
}
