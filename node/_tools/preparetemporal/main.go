// Command preparetemporal installs Diwan's Temporal compatibility patch into the node's local build tree.
// Run it from node/. It never changes the shared Go module cache.
package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	_ "embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
)

const module = "go.temporal.io/server"
const upstreamSum = "h1:X2LlGNAXOrdCYSwBxO7cvZgHAN2m8frhcsNcoeezK/4="

//go:embed temporal.patch
var patch []byte

func main() {
	if err := prepare(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func prepare() error {
	hash := fmt.Sprintf("%x", sha256.Sum256(patch))
	root, err := filepath.Abs(".patched")
	if err != nil {
		return err
	}
	target := filepath.Join(root, "temporal-1.32.2-"+hash[:16])
	complete := func() bool {
		marker, err := os.ReadFile(filepath.Join(target, ".diwan-patch"))
		return err == nil && string(marker) == hash
	}
	if complete() {
		return nil
	}
	if err := os.MkdirAll(root, 0o755); err != nil {
		return err
	}
	temp, err := os.MkdirTemp(root, "prepare-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(temp)
	if err := unpack(temp); err != nil {
		return err
	}
	apply := exec.Command("git", "apply", "--no-index", "--unidiff-zero", "--whitespace=error", "-")
	apply.Dir = temp
	apply.Env = append(os.Environ(), "GIT_CEILING_DIRECTORIES="+root)
	apply.Stdin = bytes.NewReader(patch)
	apply.Stderr = os.Stderr
	if err := apply.Run(); err != nil {
		return fmt.Errorf("applying Temporal compatibility patch: %w", err)
	}
	if err := os.WriteFile(filepath.Join(temp, ".diwan-patch"), []byte(hash), 0o644); err != nil {
		return err
	}
	if err := os.Rename(temp, target); err != nil && !complete() {
		return err
	}
	return nil
}

func unpack(dest string) error {
	download := exec.Command("go", "mod", "download", "-json", module)
	// The scan-visible manifest pins the upstream version independently of the local replacement.
	download.Dir = filepath.Join("_tools", "preparetemporal", "upstream")
	download.Env = append(os.Environ(), "GOWORK=off")
	download.Stderr = os.Stderr
	out, err := download.Output()
	if err != nil {
		return fmt.Errorf("downloading %s: %w", module, err)
	}
	var info struct{ Zip, Sum, Version string }
	if err := json.Unmarshal(out, &info); err != nil {
		return err
	}
	if info.Sum != upstreamSum {
		return fmt.Errorf("unexpected Go module checksum for %s", module)
	}
	archive, err := zip.OpenReader(info.Zip)
	if err != nil {
		return err
	}
	defer archive.Close()
	tree, err := fs.Sub(archive, module+"@"+info.Version)
	if err != nil {
		return err
	}
	return os.CopyFS(dest, tree)
}
