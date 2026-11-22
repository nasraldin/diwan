package pgdist

import (
	"archive/tar"
	"bytes"
	"os"
	"strings"
	"testing"
)

func archiveOf(t *testing.T, headers ...*tar.Header) *tar.Reader {
	t.Helper()
	var buf bytes.Buffer
	w := tar.NewWriter(&buf)
	for _, h := range headers {
		if err := w.WriteHeader(h); err != nil {
			t.Fatal(err)
		}
		if h.Size > 0 {
			if _, err := w.Write(bytes.Repeat([]byte("x"), int(h.Size))); err != nil {
				t.Fatal(err)
			}
		}
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	return tar.NewReader(&buf)
}

func untarInto(t *testing.T, tr *tar.Reader) (string, error) {
	t.Helper()
	dir := t.TempDir()
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	return dir, untar(tr, root)
}

func TestUnpacksFilesFoldersAndLinksInsideTheFolder(t *testing.T) {
	dir, err := untarInto(t, archiveOf(t,
		&tar.Header{Name: "bin/", Typeflag: tar.TypeDir, Mode: 0o755},
		&tar.Header{Name: "bin/postgres", Typeflag: tar.TypeReg, Mode: 0o755, Size: 3},
		&tar.Header{Name: "lib/libpq.so", Typeflag: tar.TypeSymlink, Linkname: "libpq.so.5"},
	))
	if err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	if b, err := root.ReadFile("bin/postgres"); err != nil || string(b) != "xxx" {
		t.Fatalf("%q %v", b, err)
	}
}

func TestRefusesAnEntryOrALinkThatLeavesTheFolder(t *testing.T) {
	for name, h := range map[string]*tar.Header{
		"parent path":   {Name: "../outside", Typeflag: tar.TypeReg, Size: 1},
		"absolute path": {Name: "/etc/outside", Typeflag: tar.TypeReg, Size: 1},
		"link upwards":  {Name: "lib/l", Typeflag: tar.TypeSymlink, Linkname: "../../outside"},
		"absolute link": {Name: "lib/l", Typeflag: tar.TypeSymlink, Linkname: "/etc/passwd"},
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := untarInto(t, archiveOf(t, h)); err == nil || !strings.Contains(err.Error(), "leaves the folder") {
				t.Fatalf("not refused: %v", err)
			}
		})
	}
}

func TestRefusesAnArchiveWhoseChecksumDiffers(t *testing.T) {
	f := t.TempDir() + "/x.jar"
	if err := os.WriteFile(f, []byte("not the archive"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := verify(f, strings.Repeat("0", 64)); err == nil {
		t.Fatal("a wrong checksum was accepted")
	}
}

// postgresPackage: the package for each system and processor, on Arm too (emulated on Windows,
// as the desktop does, DIW-888).
func TestUsesTheWindowsX64PackageOnWindowsOnArmToo(t *testing.T) {
	for system, want := range map[string]string{
		"darwin/arm64": "darwin-arm64v8", "darwin/amd64": "darwin-amd64", "linux/arm64": "linux-arm64v8",
		"linux/amd64": "linux-amd64", "windows/amd64": "windows-amd64", "windows/arm64": "windows-amd64",
	} {
		if got := archives[system].name; got != want {
			t.Errorf("%s: %q, want %q", system, got, want)
		}
	}
	if Exe("bin", "pg_ctl") == "" {
		t.Fatal("no path")
	}
}
