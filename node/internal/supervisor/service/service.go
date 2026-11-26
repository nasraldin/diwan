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
// start. Local clients reach the node through a Unix socket or a Windows named pipe (DIW-973);
// an optional 127.0.0.1 TCP listen is only for when the user asks for a network port.
package service

import (
	"encoding/json"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"runtime"
	"strconv"

	"node/internal/local"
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

// Config is what `serve` reads: where the data is, the local socket or named pipe, and an
// optional TCP listen on 127.0.0.1.
type Config struct {
	DesktopVersion int    `json:"desktopVersion,omitempty"`
	Data           string `json:"data"`
	Local          string `json:"local"`
	// Listen is an optional 127.0.0.1:<port> for a network port the user chose; empty means none.
	Listen string `json:"listen,omitempty"`
	// AccessSID is the Windows SID granted connect rights on the named pipe (the installer), so
	// the service account's pipe accepts that user's clients. Empty on macOS and Linux.
	AccessSID string `json:"accessSid,omitempty"`
	// RPID and Origins are the WebAuthn relying party the desktop passes at install, so passkeys
	// made in the app verify. Empty when the node was installed without them.
	RPID    string   `json:"rpId,omitempty"`
	Origins []string `json:"origins,omitempty"`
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
	if c.Data == "" {
		return Config{}, fmt.Errorf("service: %s lacks data", path)
	}
	// An installation from before DIW-973 has listen and no local: keep the TCP address and
	// derive the local endpoint from the data folder so status and serve still work.
	if c.Local == "" {
		c.Local = local.Default(c.Data).String()
	}
	if _, err := local.Parse(c.Local); err != nil {
		return Config{}, fmt.Errorf("service: %s: local: %w", path, err)
	}
	if c.Listen != "" {
		host, _, err := net.SplitHostPort(c.Listen)
		if err != nil || host != "127.0.0.1" {
			return Config{}, fmt.Errorf("service: %s: listen must be 127.0.0.1:<port>, not %q", path, c.Listen)
		}
	}
	return c, nil
}

// LocalEndpoint is the parsed local socket or named pipe.
func (c Config) LocalEndpoint() local.Endpoint {
	e, err := local.Parse(c.Local)
	if err != nil {
		return local.Default(c.Data)
	}
	return e
}

func writeConfig(path string, c Config) error {
	raw, err := json.MarshalIndent(c, "", "  ")
	if err != nil {
		return err
	}
	return writeFile(path, append(raw, '\n'), 0o644)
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
