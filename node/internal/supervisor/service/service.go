// Package service installs the node as the system's own service, so it starts at login or boot,
// runs with no client open, and is stopped, upgraded and removed by the user, not by a client
// (ADR-0023 points 1–3; docs/platform/node-service.md):
//
//   - macOS: a launchd agent in the user's session (~/Library/LaunchAgents), started at login;
//   - Linux: a systemd user unit, started at boot through lingering;
//   - Windows: a service of the service control manager, started at boot, running as its own
//     virtual account (NT SERVICE\<name>), never as an administrator or SYSTEM.
//
// The program is copied into its own folder, apart from the data, so an upgrade replaces the
// program and keeps the data, and can return to the previous program when the new one does not
// start. Everything listens on 127.0.0.1.
package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
)

// Name is the service's name with the system, and the folder names under the system's
// application folders. One constant, neutral (ADR-0022): packaging sets the brand's later.
const Name = "appnode"

// LaunchdLabel is the launchd label (macOS), a reverse-DNS name.
const LaunchdLabel = "local." + Name

// Paths are where an installation lives on this system.
type Paths struct {
	// Program holds the installed program, its previous version and the configuration.
	Program string
	// Data is the node's data folder (supervisor.Layout's root): kept by uninstall unless purged.
	Data string
	// Definition is the service manager's file (launchd plist, systemd unit); empty on Windows.
	Definition string
}

// Executable is the installed program.
func (p Paths) Executable() string { return filepath.Join(p.Program, exeName(Name)) }

// Previous is the program before the last upgrade, kept until the next one.
func (p Paths) Previous() string { return filepath.Join(p.Program, exeName(Name+".previous")) }

// ConfigFile is the installation's configuration.
func (p Paths) ConfigFile() string { return filepath.Join(p.Program, "node.json") }

func exeName(name string) string {
	if runtime.GOOS == "windows" {
		return name + ".exe"
	}
	return name
}

// Config is what `serve` reads: where the data is and where the API listens.
type Config struct {
	Data   string `json:"data"`
	Listen string `json:"listen"`
}

// ReadConfig reads the configuration file.
func ReadConfig(path string) (Config, error) {
	dir, name := filepath.Split(path)
	root, err := os.OpenRoot(dir)
	if err != nil {
		return Config{}, err
	}
	defer func() { _ = root.Close() }()
	raw, err := root.ReadFile(name)
	if err != nil {
		return Config{}, err
	}
	var c Config
	if err := json.Unmarshal(raw, &c); err != nil {
		return Config{}, fmt.Errorf("service: %s: %w", path, err)
	}
	if c.Data == "" || c.Listen == "" {
		return Config{}, fmt.Errorf("service: %s lacks data or listen", path)
	}
	host, _, err := net.SplitHostPort(c.Listen)
	if err != nil || host != "127.0.0.1" {
		return Config{}, fmt.Errorf("service: %s: listen must be 127.0.0.1:<port>, not %q", path, c.Listen)
	}
	return c, nil
}

func writeConfig(path string, c Config) error {
	raw, err := json.MarshalIndent(c, "", "  ")
	if err != nil {
		return err
	}
	return writeFile(path, append(raw, '\n'), 0o644)
}

// freePort is a port nothing on 127.0.0.1 uses now.
func freePort(ctx context.Context) (int, error) {
	var lc net.ListenConfig
	ln, err := lc.Listen(ctx, "tcp", "127.0.0.1:0")
	if err != nil {
		return 0, err
	}
	defer func() { _ = ln.Close() }()
	addr, ok := ln.Addr().(*net.TCPAddr)
	if !ok {
		return 0, errors.New("service: not a TCP address")
	}
	return addr.Port, nil
}

func listenAddress(port int) string { return net.JoinHostPort("127.0.0.1", strconv.Itoa(port)) }

// writeFile writes data to path atomically (a temporary file renamed over it).
func writeFile(path string, data []byte, mode os.FileMode) error {
	dir, name := filepath.Split(path)
	root, err := os.OpenRoot(dir)
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	tmp := name + ".tmp"
	if err := root.WriteFile(tmp, data, mode); err != nil {
		return err
	}
	return root.Rename(tmp, name)
}

// copyFile copies the file at from to to (atomically), executable.
func copyFile(from, to string) error {
	fromDir, fromName := filepath.Split(from)
	src, err := os.OpenRoot(fromDir)
	if err != nil {
		return err
	}
	defer func() { _ = src.Close() }()
	data, err := src.ReadFile(fromName)
	if err != nil {
		return err
	}
	return writeFile(to, data, 0o755)
}

func exists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}
