package main

import (
	"bytes"
	"crypto/sha256"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"testing"
)

func TestPreparePublishesOnePatchedTreeAcrossConcurrentBuilds(t *testing.T) {
	root := t.TempDir()
	pin := filepath.Join(root, "_tools", "preparetemporal", "upstream")
	if err := os.MkdirAll(pin, 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.CopyFS(pin, os.DirFS("upstream")); err != nil {
		t.Fatal(err)
	}
	t.Chdir(root)
	var wg sync.WaitGroup
	results := make([]error, 2)
	for i := range results {
		wg.Go(func() { results[i] = prepare() })
	}
	wg.Wait()
	for _, err := range results {
		if err != nil {
			t.Fatal(err)
		}
	}
	entries, err := os.ReadDir(".patched")
	if err != nil || len(entries) != 1 {
		t.Fatalf("expected one published tree, got %d: %v", len(entries), err)
	}
	tree, err := os.OpenRoot(filepath.Join(".patched", entries[0].Name()))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tree.Close() }()
	hash := fmt.Sprintf("%x", sha256.Sum256(patch))
	marker, err := tree.ReadFile(".diwan-patch")
	if err != nil || string(marker) != hash {
		t.Fatal("published tree has no matching completion marker")
	}
	source, err := tree.ReadFile(filepath.Join("common", "wideevents", "attrs.go"))
	if err != nil || !bytes.Contains(source, []byte(`"go.opentelemetry.io/otel/attribute"`)) {
		t.Fatal("published source is missing the compatibility patch")
	}
	// Once installed, another build can reuse it without consulting the upstream module.
	if err := os.Rename(pin, pin+"-offline"); err != nil {
		t.Fatal(err)
	}
	if err := prepare(); err != nil {
		t.Fatal(err)
	}
}

func TestFailedPreparationLeavesNoInstall(t *testing.T) {
	t.Chdir(t.TempDir())
	if err := prepare(); err == nil {
		t.Fatal("missing upstream manifest was accepted")
	}
	entries, err := os.ReadDir(".patched")
	if err != nil || len(entries) != 0 {
		t.Fatal("failed preparation left a partial tree")
	}
}
