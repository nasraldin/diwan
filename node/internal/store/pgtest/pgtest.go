// Package pgtest starts a throwaway PostgreSQL for tests: the same major release the node runs
// (18), from builds pinned by SHA-256, unpacked once into the user's cache folder, listening on
// 127.0.0.1 only, with a password made for the run. Tests that need PostgreSQL fail when it
// cannot be started; they are never skipped.
package pgtest

import (
	"archive/tar"
	"archive/zip"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"runtime"
	"strconv"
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

// User is the cluster's only role.
const User = "tester"

// Cluster is a running throwaway PostgreSQL.
type Cluster struct {
	bin, dir string
	Port     int
	password string
}

func exe(bin, name string) string {
	if runtime.GOOS == "windows" {
		name += ".exe"
	}
	return filepath.Join(bin, name)
}

// Start installs the binaries if needed, creates a cluster in a new temporary folder and starts
// it. Stop removes it.
func Start(ctx context.Context) (*Cluster, error) {
	bin, err := install(ctx)
	if err != nil {
		return nil, err
	}
	dir, err := os.MkdirTemp("", "pgtest-")
	if err != nil {
		return nil, err
	}
	c := &Cluster{bin: bin, dir: dir}
	if err := c.init(ctx); err != nil {
		_ = os.RemoveAll(dir)
		return nil, err
	}
	return c, nil
}

func (c *Cluster) init(ctx context.Context) error {
	key := make([]byte, 18)
	if _, err := rand.Read(key); err != nil {
		return err
	}
	c.password = hex.EncodeToString(key)
	root, err := os.OpenRoot(c.dir)
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	if err := root.WriteFile("password", []byte(c.password), 0o600); err != nil {
		return err
	}
	data := filepath.Join(c.dir, "data")
	if out, err := run(ctx, root, exe(c.bin, "initdb"), "-D", data, "-U", User, "-A", "scram-sha-256",
		"--pwfile", filepath.Join(c.dir, "password"), "-E", "UTF8", "--locale=C"); err != nil {
		return fmt.Errorf("pgtest: initdb: %w: %s", err, out)
	}
	if c.Port, err = freePort(ctx); err != nil {
		return err
	}
	// Loopback only, no Unix socket; durability off, which a throwaway test cluster does not need.
	conf := fmt.Sprintf("\nlisten_addresses = '127.0.0.1'\nport = %d\nunix_socket_directories = ''\n"+
		"fsync = off\nsynchronous_commit = off\nfull_page_writes = off\nmax_connections = 200\n", c.Port)
	f, err := root.OpenFile(filepath.Join("data", "postgresql.conf"), os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	if _, err := f.WriteString(conf); err != nil {
		_ = f.Close()
		return err
	}
	if err := f.Close(); err != nil {
		return err
	}
	if out, err := run(ctx, root, exe(c.bin, "pg_ctl"), "start", "-D", data, "-w", "-t", "120",
		"-l", filepath.Join(c.dir, "postgres.log")); err != nil {
		return fmt.Errorf("pgtest: pg_ctl start: %w: %s", err, out)
	}
	return nil
}

// Stop stops the cluster at once and removes its folder.
func (c *Cluster) Stop(ctx context.Context) error {
	root, err := os.OpenRoot(c.dir)
	if err == nil {
		_, err = run(ctx, root, exe(c.bin, "pg_ctl"), "stop", "-D", filepath.Join(c.dir, "data"), "-m", "immediate", "-w")
		_ = root.Close()
	}
	return errors.Join(err, os.RemoveAll(c.dir))
}

// DSN is the connection string for database db.
func (c *Cluster) DSN(db string) string {
	u := url.URL{
		Scheme: "postgres", User: url.UserPassword(User, c.password),
		Host: net.JoinHostPort("127.0.0.1", strconv.Itoa(c.Port)), Path: "/" + db,
		RawQuery: "sslmode=disable",
	}
	return u.String()
}

// run runs a PostgreSQL program with its output in a file of the cluster's folder, not a pipe:
// postgres, started by pg_ctl, would inherit a pipe and keep it open (on Windows).
func run(ctx context.Context, root *os.Root, program string, args ...string) ([]byte, error) {
	f, err := root.Create("program.log")
	if err != nil {
		return nil, err
	}
	// The program is one of the pinned PostgreSQL binaries; its arguments are added after.
	cmd := exec.CommandContext(ctx, program)
	cmd.Args = append(cmd.Args, args...)
	cmd.Stdout, cmd.Stderr = f, f
	runErr := cmd.Run()
	_ = f.Close()
	if runErr != nil {
		out, _ := root.ReadFile("program.log")
		return out, runErr
	}
	return nil, nil
}

func freePort(ctx context.Context) (int, error) {
	var lc net.ListenConfig
	ln, err := lc.Listen(ctx, "tcp", "127.0.0.1:0")
	if err != nil {
		return 0, err
	}
	defer func() { _ = ln.Close() }()
	addr, ok := ln.Addr().(*net.TCPAddr)
	if !ok {
		return 0, errors.New("pgtest: not a TCP address")
	}
	return addr.Port, nil
}

// install returns the bin folder of the unpacked binaries, downloading and checking the
// archive the first time.
func install(ctx context.Context) (string, error) {
	a, ok := archives[runtime.GOOS+"/"+runtime.GOARCH]
	if !ok {
		return "", fmt.Errorf("pgtest: no PostgreSQL build pinned for %s/%s", runtime.GOOS, runtime.GOARCH)
	}
	cache, err := os.UserCacheDir()
	if err != nil {
		return "", err
	}
	base := filepath.Join(cache, "appnode-tests")
	dir := filepath.Join(base, "postgres-"+Version+"-"+a.name)
	bin := filepath.Join(dir, "bin")
	if _, err := os.Stat(exe(bin, "pg_ctl")); err == nil {
		return bin, nil
	}
	if err := os.MkdirAll(base, 0o750); err != nil {
		return "", err
	}
	file := fmt.Sprintf("embedded-postgres-binaries-%s-%s.jar", a.name, Version)
	jar := filepath.Join(base, file)
	if verify(jar, a.sha256) != nil {
		source := fmt.Sprintf("https://repo1.maven.org/maven2/io/zonky/test/postgres/embedded-postgres-binaries-%s/%s/%s", a.name, Version, file)
		if err := download(ctx, source, jar); err != nil {
			return "", err
		}
		if err := verify(jar, a.sha256); err != nil {
			_ = os.Remove(jar)
			return "", err
		}
	}
	// Unpacked aside and renamed into place, so test packages running at once never see half.
	partial, err := os.MkdirTemp(base, "unpacking-")
	if err != nil {
		return "", err
	}
	defer func() { _ = os.RemoveAll(partial) }()
	if err := unpack(jar, partial); err != nil {
		return "", err
	}
	if err := os.Rename(partial, dir); err != nil {
		if _, statErr := os.Stat(exe(bin, "pg_ctl")); statErr == nil {
			return bin, nil // another test package unpacked it first
		}
		return "", err
	}
	return bin, nil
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
		return fmt.Errorf("pgtest: %s has SHA-256 %s, want %s", filepath.Base(file), got, want)
	}
	return nil
}

func download(ctx context.Context, source, to string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, source, nil)
	if err != nil {
		return err
	}
	resp, err := (&http.Client{Timeout: 10 * time.Minute}).Do(req)
	if err != nil {
		return fmt.Errorf("pgtest: downloading PostgreSQL: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("pgtest: GET %s: %s", source, resp.Status)
	}
	// A file of its own: test packages run at once, and two downloading into one name would
	// rename each other's file away.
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
	return errors.New("pgtest: no .txz in " + jar)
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
		return fmt.Errorf("pgtest: archive path %q leaves the folder", h.Name)
	}
	switch h.Typeflag {
	case tar.TypeDir:
		return root.MkdirAll(name, 0o750)
	case tar.TypeSymlink:
		if path.IsAbs(h.Linkname) || !filepath.IsLocal(path.Clean(path.Dir(name)+"/"+h.Linkname)) {
			return fmt.Errorf("pgtest: archive link %q leaves the folder", h.Name)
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
