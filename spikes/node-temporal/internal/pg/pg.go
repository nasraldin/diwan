// Package pg runs the PostgreSQL the node manages: pinned binaries, checked by SHA-256 before
// they are unpacked; a cluster created with a random password kept in a file only its owner
// can read; listening on 127.0.0.1 only. It is started with pg_ctl, so it survives a crash of
// the node, and a node that starts while it runs adopts it.
package pg

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"
)

// User is the cluster's only role.
const User = "appnode"

// Cluster is a PostgreSQL cluster in a folder the node owns.
type Cluster struct {
	Bin  string // folder with pg_ctl, initdb and postgres
	Data string // the cluster's data folder
	Port int
}

// Paths under the node's data folder.
func paths(dataDir string) (data, secret, portFile, logFile string) {
	return filepath.Join(dataDir, "pg", "data"), filepath.Join(dataDir, "pg", "password"),
		filepath.Join(dataDir, "pg", "port"), filepath.Join(dataDir, "pg", "postgres.log")
}

func exe(bin, name string) string {
	if runtime.GOOS == "windows" {
		name += ".exe"
	}
	return filepath.Join(bin, name)
}

// Password reads the cluster's password.
func Password(dataDir string) (string, error) {
	b, err := readInPG(dataDir, "password")
	return strings.TrimSpace(string(b)), err
}

// readInPG reads a file of the node's PostgreSQL folder (<data>/pg) through an os.Root.
func readInPG(dataDir, name string) ([]byte, error) {
	root, err := os.OpenRoot(filepath.Join(dataDir, "pg"))
	if err != nil {
		return nil, err
	}
	defer func() { _ = root.Close() }()
	return root.ReadFile(name)
}

// Open returns the cluster in dataDir, creating it on first use.
func Open(ctx context.Context, bin, dataDir string) (*Cluster, error) {
	data, secret, portFile, _ := paths(dataDir)
	if _, err := os.Stat(filepath.Join(data, "PG_VERSION")); err == nil {
		raw, err := readInPG(dataDir, "port")
		if err != nil {
			return nil, fmt.Errorf("pg: cluster without a port file: %w", err)
		}
		port, err := strconv.Atoi(strings.TrimSpace(string(raw)))
		if err != nil {
			return nil, fmt.Errorf("pg: bad port file: %w", err)
		}
		return &Cluster{Bin: bin, Data: data, Port: port}, nil
	}
	if err := os.MkdirAll(filepath.Dir(data), 0o700); err != nil {
		return nil, err
	}
	key := make([]byte, 24)
	if _, err := rand.Read(key); err != nil {
		return nil, err
	}
	if err := os.WriteFile(secret, []byte(hex.EncodeToString(key)), 0o600); err != nil {
		return nil, err
	}
	port, err := freePort(ctx)
	if err != nil {
		return nil, err
	}
	// The cluster is made in a side folder and renamed into place once its configuration and
	// port file are written, so a crash half-way leaves no cluster that cannot be opened.
	building := data + ".init"
	_ = os.RemoveAll(building)
	// initdb reads the password from a file, never from the command line.
	cmd := program(ctx, exe(bin, "initdb"), "-D", building, "-U", User,
		"-A", "scram-sha-256", "--pwfile", secret, "-E", "UTF8", "--locale=C")
	if out, err := cmd.CombinedOutput(); err != nil {
		_ = os.RemoveAll(building)
		return nil, fmt.Errorf("pg: initdb: %w: %s", err, out)
	}
	conf := fmt.Sprintf("\n# Written by the node.\nlisten_addresses = '127.0.0.1'\nport = %d\n"+
		"unix_socket_directories = ''\nmax_connections = 100\n", port)
	if err := appendInPG(dataDir, filepath.Join(filepath.Base(building), "postgresql.conf"), conf); err != nil {
		return nil, err
	}
	if err := os.WriteFile(portFile, []byte(strconv.Itoa(port)), 0o600); err != nil {
		return nil, err
	}
	if err := os.Rename(building, data); err != nil {
		return nil, err
	}
	return &Cluster{Bin: bin, Data: data, Port: port}, nil
}

// Running reports whether a postmaster is running on the cluster's data folder.
func (c *Cluster) Running(ctx context.Context) bool {
	return program(ctx, exe(c.Bin, "pg_ctl"), "status", "-D", c.Data).Run() == nil
}

// Start starts the cluster unless it is already running (after a crash of the node), and
// returns whether it was adopted.
func (c *Cluster) Start(ctx context.Context, logFile string) (adopted bool, err error) {
	if c.Running(ctx) {
		return true, nil
	}
	cmd := program(ctx, exe(c.Bin, "pg_ctl"), "start", "-D", c.Data, "-w", "-t", "60", "-l", logFile)
	if out, err := runToFile(cmd, logFile+".pg_ctl"); err != nil {
		return false, fmt.Errorf("pg: pg_ctl start: %w: %s", err, out)
	}
	return false, nil
}

// Stop stops the cluster with a fast shutdown.
func (c *Cluster) Stop(ctx context.Context) error {
	if !c.Running(ctx) {
		return nil
	}
	cmd := program(ctx, exe(c.Bin, "pg_ctl"), "stop", "-D", c.Data, "-m", "fast", "-w")
	if out, err := runToFile(cmd, filepath.Join(filepath.Dir(c.Data), "pg_ctl-stop.log")); err != nil {
		return fmt.Errorf("pg: pg_ctl stop: %w: %s", err, out)
	}
	return nil
}

// LogFile is where the cluster's server log goes.
func LogFile(dataDir string) string {
	_, _, _, logFile := paths(dataDir)
	return logFile
}

// PostmasterPID is the running postmaster's process id, from postmaster.pid.
func (c *Cluster) PostmasterPID() (int, error) {
	root, err := os.OpenRoot(c.Data)
	if err != nil {
		return 0, err
	}
	defer func() { _ = root.Close() }()
	raw, err := root.ReadFile("postmaster.pid")
	if err != nil {
		return 0, err
	}
	first, _, _ := strings.Cut(string(raw), "\n")
	return strconv.Atoi(strings.TrimSpace(first))
}

// WaitAccepting waits until the cluster accepts TCP connections.
func (c *Cluster) WaitAccepting(ctx context.Context) error {
	addr := net.JoinHostPort("127.0.0.1", strconv.Itoa(c.Port))
	for {
		var d net.Dialer
		conn, err := d.DialContext(ctx, "tcp", addr)
		if err == nil {
			return conn.Close()
		}
		select {
		case <-ctx.Done():
			return errors.Join(ctx.Err(), err)
		case <-time.After(100 * time.Millisecond):
		}
	}
}

func freePort(ctx context.Context) (int, error) {
	var lc net.ListenConfig
	ln, err := lc.Listen(ctx, "tcp", "127.0.0.1:0")
	if err != nil {
		return 0, err
	}
	defer func() { _ = ln.Close() }()
	return ln.Addr().(*net.TCPAddr).Port, nil
}

// runToFile runs cmd with its output in a file, not a pipe: postgres, started by pg_ctl, can
// inherit the output handles (on Windows) and would keep a pipe open after pg_ctl exits.
func runToFile(cmd *exec.Cmd, path string) ([]byte, error) {
	root, err := os.OpenRoot(filepath.Dir(path))
	if err != nil {
		return nil, err
	}
	defer func() { _ = root.Close() }()
	name := filepath.Base(path)
	f, err := root.OpenFile(name, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o600)
	if err != nil {
		return nil, err
	}
	cmd.Stdout, cmd.Stderr = f, f
	runErr := cmd.Run()
	_ = f.Close()
	if runErr != nil {
		out, _ := root.ReadFile(name)
		return out, runErr
	}
	return nil, nil
}

// program is one of PostgreSQL's own programs, from the folder Install unpacked and checked;
// args never pass through a shell.
func program(ctx context.Context, path string, args ...string) *exec.Cmd {
	cmd := exec.CommandContext(ctx, path)
	cmd.Args = append(cmd.Args, args...)
	return cmd
}

// appendInPG appends text to a file of the node's PostgreSQL folder through an os.Root.
func appendInPG(dataDir, name, text string) error {
	root, err := os.OpenRoot(filepath.Join(dataDir, "pg"))
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	f, err := root.OpenFile(name, os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	if _, err := f.WriteString(text); err != nil {
		_ = f.Close()
		return err
	}
	return f.Close()
}
