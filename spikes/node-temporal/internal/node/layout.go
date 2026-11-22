// Package node is the spike's node: it starts the PostgreSQL it manages, runs Temporal in its
// own process (embedded) or makes sure the separate program cmd/temporald runs (external), then
// runs the workflow worker. It reports readiness and the time each step took in a file, and
// stops cleanly when a stop file appears (a signal cannot be sent the same way on every system).
package node

import (
	"context"
	"encoding/json"
	"errors"
	"net"
	"os"
	"path/filepath"

	"spikes/node-temporal/internal/tconf"
)

// Files in the node's data folder.
const (
	PortsFile       = "ports.json"
	ReadyFile       = "node.ready"
	StopFile        = "node.stop"
	TemporalReady   = "temporald.ready"
	TemporalStop    = "temporald.stop"
	TemporalPIDFile = "temporald.pid"
	NodeLog         = "node.log"
	TemporalLog     = "temporald.log"
)

// Ready is what the node writes once its worker polls.
type Ready struct {
	PID        int              `json:"pid"`
	Mode       string           `json:"mode"`
	Frontend   string           `json:"frontend"`
	AdoptedPG  bool             `json:"adoptedPostgres"`
	AdoptedTmp bool             `json:"adoptedTemporal,omitempty"`
	PhasesMs   map[string]int64 `json:"phasesMs"`
}

// Ports returns the ports recorded for this data folder, choosing free ones on first use.
func Ports(ctx context.Context, data string) (tconf.Ports, error) {
	path := filepath.Join(data, PortsFile)
	var p tconf.Ports
	if raw, err := ReadIn(data, PortsFile); err == nil {
		return p, json.Unmarshal(raw, &p)
	} else if !errors.Is(err, os.ErrNotExist) {
		return p, err
	}
	ports := make([]int, 5)
	var lc net.ListenConfig
	for i := range ports {
		ln, err := lc.Listen(ctx, "tcp", "127.0.0.1:0")
		if err != nil {
			return p, err
		}
		ports[i] = ln.Addr().(*net.TCPAddr).Port
		defer func() { _ = ln.Close() }()
	}
	p = tconf.Ports{Frontend: ports[0], History: ports[1], Matching: ports[2], Worker: ports[3], FrontendHTTP: ports[4]}
	raw, err := json.Marshal(p)
	if err != nil {
		return p, err
	}
	return p, os.WriteFile(path, raw, 0o600)
}

func writeJSON(path string, v any) error {
	raw, err := json.Marshal(v)
	if err != nil {
		return err
	}
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, raw, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

// ReadIn reads a file of the node's data folder (name relative to it) through an os.Root.
func ReadIn(data, name string) ([]byte, error) {
	root, err := os.OpenRoot(data)
	if err != nil {
		return nil, err
	}
	defer func() { _ = root.Close() }()
	return root.ReadFile(name)
}

// AppendIn opens a file of the node's data folder (name relative to it) for appending,
// through an os.Root.
func AppendIn(data, name string) (*os.File, error) {
	root, err := os.OpenRoot(data)
	if err != nil {
		return nil, err
	}
	defer func() { _ = root.Close() }()
	return root.OpenFile(name, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
}
