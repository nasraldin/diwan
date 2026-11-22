// Package neo runs Neo4j Community Edition as a program the node manages: the release and a
// Java runtime are downloaded once, checked by SHA-256 and unpacked; the server listens for
// Bolt on 127.0.0.1 only, with the browser interface and HTTP turned off, a password made on
// the machine, and fixed memory limits.
package neo

import (
	"archive/tar"
	"compress/gzip"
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
)

// Version is the Neo4j Community release measured (6 November 2026, the latest on
// 22 November 2026).
const Version = "2026.10.2"

// JavaVersion is the Java runtime it runs on: Neo4j 2026.10 is built for Java 21.
const JavaVersion = "21.0.11+10"

type download struct{ url, sha256 string }

// The archives, pinned by the SHA-256 their publishers list (dist.neo4j.org/*.sha256 and the
// Adoptium API), recorded on 22 November 2026.
var (
	neo4jArchive = download{
		"https://dist.neo4j.org/neo4j-community-2026.10.2-unix.tar.gz",
		"fcbccee832175fd8b873ca7d8228dbde4cb5cce43f9053833cc7517dc4dd6f31",
	}
	javaArchives = map[string]download{
		"linux/arm64": {
			"https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.11%2B10/OpenJDK21U-jre_aarch64_linux_hotspot_21.0.11_10.tar.gz",
			"fa23d9d9945053e67bcc7638410eabf1e17a7672c7c95a24f70cd08b8407d36e",
		},
		"darwin/arm64": {
			"https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.11%2B10/OpenJDK21U-jre_aarch64_mac_hotspot_21.0.11_10.tar.gz",
			"4b7a8cd23102c251c8b8be42a9a5f1263fb337cf1037f6f64b25f3070efe4b76",
		},
	}
)

// Install unpacks Neo4j and Java under dir (once), downloading into cache, and returns the
// Neo4j home and JAVA_HOME.
func Install(ctx context.Context, dir, cache string) (home, javaHome string, err error) {
	java, ok := javaArchives[runtime.GOOS+"/"+runtime.GOARCH]
	if !ok {
		return "", "", fmt.Errorf("neo: no Java runtime pinned for %s/%s", runtime.GOOS, runtime.GOARCH)
	}
	if home, err = unpacked(ctx, neo4jArchive, filepath.Join(dir, "neo4j"), cache); err != nil {
		return "", "", err
	}
	if javaHome, err = unpacked(ctx, java, filepath.Join(dir, "java"), cache); err != nil {
		return "", "", err
	}
	if runtime.GOOS == "darwin" {
		javaHome = filepath.Join(javaHome, "Contents", "Home")
	}
	return home, javaHome, nil
}

// unpacked returns the single top folder of the archive unpacked in dir.
func unpacked(ctx context.Context, d download, dir, cache string) (string, error) {
	if top, err := topFolder(dir); err == nil {
		return top, nil
	}
	if err := os.MkdirAll(cache, 0o750); err != nil {
		return "", err
	}
	// Every file the installer touches is opened through an os.Root, so no name taken from a
	// URL or an archive can reach outside the cache or the target folder.
	cacheRoot, err := os.OpenRoot(cache)
	if err != nil {
		return "", err
	}
	defer func() { _ = cacheRoot.Close() }()
	name := path.Base(strings.ReplaceAll(d.url, "%2B", "+"))
	if verify(cacheRoot, name, d.sha256) != nil {
		if err := fetch(ctx, d.url, cacheRoot, name); err != nil {
			return "", err
		}
		if err := verify(cacheRoot, name, d.sha256); err != nil {
			_ = cacheRoot.Remove(name)
			return "", err
		}
	}
	partial := dir + ".partial"
	_ = os.RemoveAll(partial)
	if err := os.MkdirAll(partial, 0o750); err != nil {
		return "", err
	}
	if err := untarGz(cacheRoot, name, partial); err != nil {
		return "", err
	}
	if err := os.Rename(partial, dir); err != nil {
		return "", err
	}
	return topFolder(dir)
}

func topFolder(dir string) (string, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return "", err
	}
	if len(entries) != 1 || !entries[0].IsDir() {
		return "", errors.New("neo: " + dir + " is not one unpacked archive")
	}
	return filepath.Join(dir, entries[0].Name()), nil
}

func verify(root *os.Root, name, want string) error {
	f, err := root.Open(name)
	if err != nil {
		return err
	}
	defer func() { _ = f.Close() }()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return err
	}
	if got := hex.EncodeToString(h.Sum(nil)); got != want {
		return fmt.Errorf("neo: %s has SHA-256 %s, want %s", name, got, want)
	}
	return nil
}

func fetch(ctx context.Context, url string, root *os.Root, name string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	resp, err := (&http.Client{Timeout: 30 * time.Minute}).Do(req)
	if err != nil {
		return err
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("neo: GET %s: %s", url, resp.Status)
	}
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

// untarGz unpacks the .tar.gz name (in cache) into dir. dir is opened as an os.Root, which
// refuses any path or link that leads outside it.
func untarGz(cache *os.Root, name, dir string) error {
	f, err := cache.Open(name)
	if err != nil {
		return err
	}
	defer func() { _ = f.Close() }()
	gz, err := gzip.NewReader(f)
	if err != nil {
		return err
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	tr := tar.NewReader(gz)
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

// extract writes one archive entry under root.
func extract(root *os.Root, tr *tar.Reader, h *tar.Header) error {
	name := path.Clean(h.Name)
	if !local(name) {
		return fmt.Errorf("neo: archive path %q leaves the folder", h.Name)
	}
	switch h.Typeflag {
	case tar.TypeDir:
		return root.MkdirAll(name, 0o750)
	case tar.TypeSymlink:
		// Where the link points, relative to the folder: an absolute target, or one that climbs out,
		// is refused (the os.Root would not follow it during extraction, but Neo4j would later).
		if path.IsAbs(h.Linkname) || !local(path.Clean(path.Dir(name)+"/"+h.Linkname)) {
			return fmt.Errorf("neo: archive link %q leaves the folder", h.Name)
		}
		if err := root.MkdirAll(path.Dir(name), 0o750); err != nil {
			return err
		}
		return root.Symlink(h.Linkname, name)
	case tar.TypeReg:
		if err := root.MkdirAll(path.Dir(name), 0o750); err != nil {
			return err
		}
		out, err := root.OpenFile(name, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, h.FileInfo().Mode().Perm()&0o755|0o600)
		if err != nil {
			return err
		}
		if _, err := io.CopyN(out, tr, h.Size); err != nil {
			_ = out.Close()
			return err
		}
		return out.Close()
	}
	return nil
}

// local reports whether a slash-separated archive path stays inside its folder.
func local(name string) bool {
	return name != ".." && !strings.HasPrefix(name, "../") && !path.IsAbs(name)
}
