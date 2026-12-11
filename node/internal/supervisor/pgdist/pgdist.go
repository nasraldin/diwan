// Package pgdist installs the PostgreSQL the node runs: zonky's embedded-postgres-binaries,
// pinned by SHA-256, downloaded once into a cache folder and unpacked aside then renamed into
// place, refusing any archive entry or link that would leave the folder. The supervisor uses it
// for the node's own cluster, the store's tests for their throwaway ones.
package pgdist

import (
	"archive/tar"
	"archive/zip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/ulikunitz/xz"
)

// Version is the PostgreSQL release used: zonky's embedded-postgres-binaries from Maven Central.
const Version = "18.7.0"

// archives are pinned by SHA-256 (checked against Maven Central's SHA-1 when recorded,
// 22 November 2026). Windows on Arm runs the x64 build under emulation (DIW-888).
var archives = map[string]struct{ name, sha256 string }{
	"darwin/arm64":  {"darwin-arm64v8", "42b3812af4fd991ba3b06378590069b082a5912c77ee35b54b25800fcfc52af1"},
	"darwin/amd64":  {"darwin-amd64", "b30057b89dcf6d9c45b22d1f9acddd1a0c8999193d00e7fad8058b6863c6620b"},
	"linux/arm64":   {"linux-arm64v8", "762b7e43792918748e1e19c027f3ea2b294e8574c58a110faeef0e239affac0f"},
	"linux/amd64":   {"linux-amd64", "10a1954a80519c634b59a9c452c3a4c5ea24c409fa0a65ba28b76f36157edecc"},
	"windows/amd64": {"windows-amd64", "789d0261833f6c1fc9ea9e0a882ba5ef5d49366144516a44ed6fd7461d08c3f8"},
	"windows/arm64": {"windows-amd64", "789d0261833f6c1fc9ea9e0a882ba5ef5d49366144516a44ed6fd7461d08c3f8"},
}

// Exe is the path of PostgreSQL program name in bin (".exe" on Windows).
func Exe(bin, name string) string {
	if runtime.GOOS == "windows" {
		name += ".exe"
	}
	return filepath.Join(bin, name)
}

// Archive is the archive name (zonky's platform name) for this system, or false when none is
// pinned.
func Archive() (string, bool) {
	a, ok := archives[runtime.GOOS+"/"+runtime.GOARCH]
	return a.name, ok
}

// Install returns the bin folder of the binaries unpacked under dir, downloading the archive
// into cache (and checking its SHA-256) the first time. dir is created by renaming a complete
// unpacked folder, so concurrent installers never see half of one.
func Install(ctx context.Context, dir, cache string) (string, error) {
	if _, ok := Archive(); !ok {
		return "", fmt.Errorf("pgdist: no PostgreSQL build pinned for %s/%s", runtime.GOOS, runtime.GOARCH)
	}
	bin := filepath.Join(dir, "bin")
	if _, err := os.Stat(Exe(bin, "pg_ctl")); err == nil {
		return bin, nil
	}
	if err := os.MkdirAll(filepath.Dir(dir), 0o750); err != nil {
		return "", err
	}
	jar, err := FetchArchive(ctx, cache)
	if err != nil {
		return "", err
	}
	partial, err := os.MkdirTemp(filepath.Dir(dir), "unpacking-")
	if err != nil {
		return "", err
	}
	defer func() { _ = os.RemoveAll(partial) }()
	if err := unpack(jar, partial); err != nil {
		return "", err
	}
	if err := os.Rename(partial, dir); err != nil {
		if _, statErr := os.Stat(Exe(bin, "pg_ctl")); statErr == nil {
			return bin, nil // another installer finished first
		}
		return "", err
	}
	return bin, nil
}

// FetchArchive returns the pinned PostgreSQL archive for this system, verified even on a cache hit.
func FetchArchive(ctx context.Context, cache string) (string, error) {
	a, ok := archives[runtime.GOOS+"/"+runtime.GOARCH]
	if !ok {
		return "", fmt.Errorf("pgdist: no PostgreSQL build pinned for %s/%s", runtime.GOOS, runtime.GOARCH)
	}
	file := fmt.Sprintf("embedded-postgres-binaries-%s-%s.jar", a.name, Version)
	jar := filepath.Join(cache, file)
	source := fmt.Sprintf("https://repo.maven.apache.org/maven2/io/zonky/test/postgres/embedded-postgres-binaries-%s/%s/%s", a.name, Version, file)
	if err := cacheArchive(ctx, source, jar, a.sha256); err != nil {
		return "", err
	}
	return jar, nil
}

func cacheArchive(ctx context.Context, source, jar, digest string) error {
	if verify(jar, digest) == nil {
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(jar), 0o750); err != nil {
		return err
	}
	return download(ctx, source, jar, digest)
}

func verify(file, want string) error {
	root, err := os.OpenRoot(filepath.Dir(file))
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	f, err := root.Open(filepath.Base(file))
	if err != nil {
		return err
	}
	defer func() { _ = f.Close() }()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return err
	}
	if got := hex.EncodeToString(h.Sum(nil)); got != want {
		return fmt.Errorf("pgdist: %s has SHA-256 %s, want %s", filepath.Base(file), got, want)
	}
	return nil
}

func download(ctx context.Context, source, to, digest string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, source, nil)
	if err != nil {
		return err
	}
	resp, err := (&http.Client{Timeout: 10 * time.Minute}).Do(req)
	if err != nil {
		return fmt.Errorf("pgdist: downloading PostgreSQL: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("pgdist: GET %s: %s", source, resp.Status)
	}
	// A file of its own: test packages (and a node beside them) may download into the same
	// cache at once, and two writing into one name would rename each other's file away.
	f, err := os.CreateTemp(filepath.Dir(to), filepath.Base(to)+".download-*")
	if err != nil {
		return err
	}
	tmp := f.Name()
	defer func() { _ = os.Remove(tmp) }() // gone already once renamed
	if _, err := io.Copy(f, resp.Body); err != nil {
		_ = f.Close()
		return err
	}
	if err := f.Close(); err != nil {
		return err
	}
	if err := verify(tmp, digest); err != nil {
		return err
	}
	return os.Rename(tmp, to)
}

// unpack extracts the .txz inside the jar into dir, refusing any entry or link that leaves it.
func unpack(jar, dir string) error {
	z, err := zip.OpenReader(jar)
	if err != nil {
		return err
	}
	defer func() { _ = z.Close() }()
	for _, entry := range z.File {
		if !strings.HasSuffix(entry.Name, ".txz") {
			continue
		}
		rc, err := entry.Open()
		if err != nil {
			return err
		}
		defer func() { _ = rc.Close() }()
		xr, err := xz.NewReader(rc)
		if err != nil {
			return err
		}
		root, err := os.OpenRoot(dir)
		if err != nil {
			return err
		}
		defer func() { _ = root.Close() }()
		return untar(tar.NewReader(xr), root)
	}
	return errors.New("pgdist: no .txz in " + jar)
}

func untar(tr *tar.Reader, root *os.Root) error {
	for {
		h, err := tr.Next()
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return err
		}
		if err := extract(tr, h, root); err != nil {
			return err
		}
	}
}

func extract(tr *tar.Reader, h *tar.Header, root *os.Root) error {
	name := path.Clean(h.Name)
	if !filepath.IsLocal(name) {
		return fmt.Errorf("pgdist: archive path %q leaves the folder", h.Name)
	}
	switch h.Typeflag {
	case tar.TypeDir:
		return root.MkdirAll(name, 0o750)
	case tar.TypeSymlink:
		if path.IsAbs(h.Linkname) || !filepath.IsLocal(path.Clean(path.Dir(name)+"/"+h.Linkname)) {
			return fmt.Errorf("pgdist: archive link %q leaves the folder", h.Name)
		}
		if err := root.MkdirAll(path.Dir(name), 0o750); err != nil {
			return err
		}
		return root.Symlink(h.Linkname, name)
	case tar.TypeReg:
		if err := root.MkdirAll(path.Dir(name), 0o750); err != nil {
			return err
		}
		f, err := root.OpenFile(name, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, os.FileMode(h.Mode&0o755)|0o600)
		if err != nil {
			return err
		}
		if _, err := io.CopyN(f, tr, h.Size); err != nil {
			_ = f.Close()
			return err
		}
		return f.Close()
	default:
		return nil
	}
}
