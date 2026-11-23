// Package pgtest starts a throwaway PostgreSQL for tests: the same major release the node runs
// (18), from builds pinned by SHA-256, unpacked once into the user's cache folder, listening on
// 127.0.0.1 only, with a password made for the run. Tests that need PostgreSQL fail when it
// cannot be started; they are never skipped.
package pgtest

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"

	"node/internal/supervisor/pgdist"
)

// Version is the PostgreSQL release used, the node's (pgdist).
const Version = pgdist.Version

// User is the cluster's only role.
const User = "tester"

// Cluster is a running throwaway PostgreSQL.
type Cluster struct {
	bin, dir string
	Port     int
	password string
}

func exe(bin, name string) string { return pgdist.Exe(bin, name) }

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

// install returns the bin folder of the unpacked binaries (pgdist), cached in the user's cache
// folder across test runs.
func install(ctx context.Context) (string, error) {
	name, ok := pgdist.Archive()
	if !ok {
		return "", fmt.Errorf("pgtest: no PostgreSQL build pinned for %s/%s", runtime.GOOS, runtime.GOARCH)
	}
	cache, err := os.UserCacheDir()
	if err != nil {
		return "", err
	}
	base := filepath.Join(cache, "appnode-tests")
	return pgdist.Install(ctx, filepath.Join(base, "postgres-"+Version+"-"+name), base)
}
