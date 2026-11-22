package pg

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

// Version is the PostgreSQL release the node runs: the same major (18) as the desktop's
// embedded PostgreSQL today.
const Version = "18.7.0"

// archive is one platform's build: zonky's embedded-postgres-binaries on Maven Central.
type archive struct{ name, sha256 string }

// archives are pinned by SHA-256 (checked against Maven Central's SHA-1 when recorded,
// 22 November 2026). Windows on Arm has no native build: it runs the x64 one under emulation,
// as the desktop does today (DIW-888).
var archives = map[string]archive{
	"darwin/arm64":  {"darwin-arm64v8", "42b3812af4fd991ba3b06378590069b082a5912c77ee35b54b25800fcfc52af1"},
	"linux/arm64":   {"linux-arm64v8", "762b7e43792918748e1e19c027f3ea2b294e8574c58a110faeef0e239affac0f"},
	"linux/amd64":   {"linux-amd64", "10a1954a80519c634b59a9c452c3a4c5ea24c409fa0a65ba28b76f36157edecc"},
	"windows/amd64": {"windows-amd64", "789d0261833f6c1fc9ea9e0a882ba5ef5d49366144516a44ed6fd7461d08c3f8"},
	"windows/arm64": {"windows-amd64", "789d0261833f6c1fc9ea9e0a882ba5ef5d49366144516a44ed6fd7461d08c3f8"},
}

// Install makes sure the binaries are unpacked in dir and returns their bin folder. It
// downloads the archive once (or uses a copy in cache), and refuses one whose SHA-256 differs.
func Install(dir, cache string) (string, error) {
	bin := filepath.Join(dir, "bin")
	if _, err := os.Stat(exe(bin, "pg_ctl")); err == nil {
		return bin, nil
	}
	a, ok := archives[runtime.GOOS+"/"+runtime.GOARCH]
	if !ok {
		return "", fmt.Errorf("pg: no PostgreSQL build for %s/%s", runtime.GOOS, runtime.GOARCH)
	}
	file := fmt.Sprintf("embedded-postgres-binaries-%s-%s.jar", a.name, Version)
	jar := filepath.Join(cache, file)
	if err := verify(jar, a.sha256); err != nil {
		url := fmt.Sprintf("https://repo1.maven.org/maven2/io/zonky/test/postgres/embedded-postgres-binaries-%s/%s/%s",
			a.name, Version, file)
		if err := download(url, jar); err != nil {
			return "", err
		}
		if err := verify(jar, a.sha256); err != nil {
			_ = os.Remove(jar)
			return "", err
		}
	}
	partial := dir + ".partial"
	_ = os.RemoveAll(partial)
	if err := unpack(jar, partial); err != nil {
		return "", err
	}
	_ = os.RemoveAll(dir)
	if err := os.Rename(partial, dir); err != nil {
		return "", err
	}
	return bin, nil
}

func verify(path, want string) error {
	root, err := os.OpenRoot(filepath.Dir(path))
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	f, err := root.Open(filepath.Base(path))
	if err != nil {
		return err
	}
	defer func() { _ = f.Close() }()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return err
	}
	if got := hex.EncodeToString(h.Sum(nil)); got != want {
		return fmt.Errorf("pg: %s has SHA-256 %s, want %s", filepath.Base(path), got, want)
	}
	return nil
}

func download(url, to string) error {
	if err := os.MkdirAll(filepath.Dir(to), 0o750); err != nil {
		return err
	}
	client := &http.Client{Timeout: 10 * time.Minute}
	req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("pg: GET %s: %s", url, resp.Status)
	}
	root, err := os.OpenRoot(filepath.Dir(to))
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	name := filepath.Base(to)
	f, err := root.Create(name + ".download")
	if err != nil {
		return err
	}
	if _, err := io.Copy(f, resp.Body); err != nil {
		_ = f.Close()
		return err
	}
	if err := f.Close(); err != nil {
		return err
	}
	return root.Rename(name+".download", name)
}

// unpack extracts the .txz inside the jar into dir, refusing any path that leaves dir.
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
		return untar(tar.NewReader(xr), dir)
	}
	return errors.New("pg: no .txz in " + jar)
}

// untar extracts into dir through an os.Root, which refuses any path that leaves dir.
func untar(tr *tar.Reader, dir string) error {
	if err := os.MkdirAll(dir, 0o750); err != nil {
		return err
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	for {
		h, err := tr.Next()
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return err
		}
		if err := extract(root, tr, h); err != nil {
			return err
		}
	}
}

// extract writes one archive entry under root. Paths are checked as local before use, and a
// symbolic link must point inside the folder too.
func extract(root *os.Root, r io.Reader, h *tar.Header) error {
	name := filepath.FromSlash(path.Clean(h.Name))
	if !filepath.IsLocal(name) {
		return fmt.Errorf("pg: archive path %q leaves the folder", h.Name)
	}
	switch h.Typeflag {
	case tar.TypeDir:
		return root.MkdirAll(name, 0o750)
	case tar.TypeSymlink:
		if !linkInside(path.Clean(h.Name), h.Linkname) {
			return fmt.Errorf("pg: archive link %q leaves the folder", h.Name)
		}
		if err := root.MkdirAll(filepath.Dir(name), 0o750); err != nil {
			return err
		}
		return root.Symlink(h.Linkname, name)
	case tar.TypeReg:
		if err := root.MkdirAll(filepath.Dir(name), 0o750); err != nil {
			return err
		}
		f, err := root.OpenFile(name, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, h.FileInfo().Mode().Perm()&0o755|0o600)
		if err != nil {
			return err
		}
		if _, err := io.CopyN(f, r, h.Size); err != nil {
			_ = f.Close()
			return err
		}
		return f.Close()
	}
	return nil
}

// linkInside reports whether a relative link target, followed from the folder of the entry
// name (both slash-separated, the entry already clean and local), stays inside the root.
func linkInside(name, target string) bool {
	if target == "" || path.IsAbs(target) {
		return false
	}
	depth := strings.Count(name, "/") // folders above the entry, within the root
	for _, part := range strings.Split(target, "/") {
		switch part {
		case "", ".":
		case "..":
			depth--
			if depth < 0 {
				return false
			}
		default:
			depth++
		}
	}
	return true
}
