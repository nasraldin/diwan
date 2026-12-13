package supervisor

import (
	"context"
	"encoding/json"
	"errors"
	"maps"
	"net"
	"path/filepath"
	"sync"
)

// FolderState is small persisted facts about the data folder: the loopback ports chosen on the first
// run, kept so that addresses stay the same across restarts and replaced only when another
// program has taken one.
type FolderState struct {
	mu    sync.Mutex
	path  string
	Ports map[string]int `json:"ports"`
}

// LoadFolderState reads path; a missing or damaged file starts empty (ports are chosen again).
func LoadFolderState(path string) *FolderState {
	s := &FolderState{path: path, Ports: map[string]int{}}
	raw, err := readFileIn(filepath.Dir(path), filepath.Base(path))
	if err != nil {
		return s
	}
	var file struct {
		Ports map[string]int `json:"ports"`
	}
	if json.Unmarshal(raw, &file) != nil {
		return s
	}
	for name, port := range file.Ports {
		if port >= 1 && port <= 65535 {
			s.Ports[name] = port
		}
	}
	return s
}

// Port is the port for name: the one recorded if it is still free, else preferred if free, else
// any free port no other name has. The choice is saved.
func (s *FolderState) Port(ctx context.Context, name string, preferred int) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	recorded, ok := s.Ports[name]
	if ok && portFree(ctx, recorded) {
		return recorded, nil
	}
	if preferred > 0 && preferred != recorded && !s.taken(preferred, name) && portFree(ctx, preferred) {
		return preferred, s.saveLocked(name, preferred)
	}
	return s.replaceLocked(ctx, name)
}

// Recorded is the port recorded for name, 0 when none.
func (s *FolderState) Recorded(name string) int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.Ports[name]
}

// ReplacePort replaces a port another program took between the check and the bind.
func (s *FolderState) ReplacePort(ctx context.Context, name string) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.replaceLocked(ctx, name)
}

func (s *FolderState) taken(port int, except string) bool {
	for name, p := range s.Ports {
		if p == port && name != except {
			return true
		}
	}
	return false
}

func (s *FolderState) replaceLocked(ctx context.Context, name string) (int, error) {
	for range 100 {
		port, err := freePort(ctx)
		if err != nil {
			return 0, &Failure{Code: CodePortUnavailable, Detail: "no free port on 127.0.0.1", Err: err}
		}
		if !s.taken(port, "") {
			return port, s.saveLocked(name, port)
		}
	}
	return 0, &Failure{Code: CodePortUnavailable, Detail: "no free port on 127.0.0.1"}
}

func (s *FolderState) saveLocked(name string, port int) error {
	ports := maps.Clone(s.Ports)
	ports[name] = port
	data, err := json.MarshalIndent(struct {
		Ports map[string]int `json:"ports"`
	}{ports}, "", "  ")
	if err != nil {
		return err
	}
	if err := writeFileAtomic(filepath.Dir(s.path), filepath.Base(s.path), append(data, '\n')); err != nil {
		return err
	}
	s.Ports = ports
	return nil
}

func portFree(ctx context.Context, port int) bool {
	var lc net.ListenConfig
	ln, err := lc.Listen(ctx, "tcp", net.JoinHostPort("127.0.0.1", itoa(port)))
	if err != nil {
		return false
	}
	_ = ln.Close()
	return true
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
		return 0, errors.New("supervisor: not a TCP address")
	}
	return addr.Port, nil
}
