// Package home is the machine's home folder (docs/17 §5, FR-54) and `machine.json`, which says who
// this runner is:
//
//	<home>/<workspace>/<project>/                       main clone — agents never write here
//	<home>/<internal>/worktrees/<project>/<KEY>-<slug>/ one sandbox per task
//	<home>/<internal>/logs/<project>/<run-id>.log
//	<home>/<internal>/cache/
//	<home>/<internal>/outbox/                           run events not yet stored by the server
//	<home>/<internal>/machine.json                      runner identity (no secrets)
//
// The worktrees are made in worktree.go, and every Git call in them goes through the git package.
package home

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"node/internal/runner/keystore"
)

// InternalFolder is the folder inside the home folder that holds what is not the owner's work.
// It is private to the user (0700): logs hold agent output.
const InternalFolder = ".diwan"

// Folder is an opened home folder.
type Folder struct{ Root string }

// Resolve expands a leading `~` and makes the path absolute.
func Resolve(path string) (string, error) {
	if path == "~" || strings.HasPrefix(path, "~/") || strings.HasPrefix(path, "~"+string(filepath.Separator)) {
		user, err := os.UserHomeDir()
		if err != nil {
			return "", err
		}
		path = filepath.Join(user, path[1:])
	}
	return filepath.Abs(path)
}

// Open creates the folder and its internal layout if missing, or reuses them.
func Open(path string) (*Folder, error) {
	root, err := Resolve(path)
	if err != nil {
		return nil, err
	}
	if info, err := os.Stat(root); err == nil && !info.IsDir() {
		return nil, fmt.Errorf("%s exists and is not a folder; choose another folder", root)
	} else if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return nil, err
	}
	if err := os.MkdirAll(root, 0o750); err != nil {
		return nil, fmt.Errorf("can't write to %s; choose another folder: %w", root, err)
	}
	resolvedPath, err := filepath.EvalSymlinks(root)
	if err != nil {
		return nil, err
	}
	f := &Folder{Root: resolvedPath}
	if err := os.MkdirAll(f.Internal(), 0o700); err != nil {
		return nil, fmt.Errorf("can't write to %s; choose another folder: %w", root, err)
	}
	for _, name := range []string{"worktrees", "logs", "cache", "outbox"} {
		if err := os.MkdirAll(filepath.Join(f.Internal(), name), 0o700); err != nil {
			return nil, err
		}
	}
	if err := os.MkdirAll(f.GitHome(), 0o700); err != nil {
		return nil, err
	}
	return f, nil
}

// Internal is the folder for what is not the owner's work.
func (f *Folder) Internal() string { return filepath.Join(f.Root, InternalFolder) }

// Worktrees is the folder that holds one sandbox per task.
func (f *Folder) Worktrees() string { return filepath.Join(f.Internal(), "worktrees") }

// GitHome is HOME for every Git the runner runs: empty, the runner's own, never the owner's.
func (f *Folder) GitHome() string { return filepath.Join(f.Internal(), "cache", "git-home") }

// MainClone is where a project's main clone is: agents never write there.
func (f *Folder) MainClone(workspace, project string) string {
	return filepath.Join(f.Root, workspace, project)
}

// WorktreePath is the sandbox of one task.
func (f *Folder) WorktreePath(project, taskKey, slug string) string {
	return filepath.Join(f.Worktrees(), project, taskKey+"-"+slug)
}

// Outbox is where run events wait for the server.
func (f *Folder) Outbox() string { return filepath.Join(f.Internal(), "outbox") }

// LogFile is one run's log on this machine: `<home>/.diwan/logs/<project>/<run-id>.log`.
func (f *Folder) LogFile(project, runID string) string {
	return filepath.Join(f.Internal(), "logs", project, runID+".log")
}

// KeyFolder is where the file key store keeps its keys.
func (f *Folder) KeyFolder() string { return filepath.Join(f.Internal(), "keys") }

// MachineFile is the path of machine.json.
func (f *Folder) MachineFile() string { return filepath.Join(f.Internal(), "machine.json") }

// Machine is `machine.json`: who this runner is. It holds no secret; the private key is in the
// key store.
type Machine struct {
	Version   int    `json:"version"`
	RunnerID  string `json:"runnerId"`
	Name      string `json:"name"`
	ServerURL string `json:"serverUrl"`
	// KeyStore is where the private key lives; KeyID is the key's account name there.
	KeyStore   keystore.Kind `json:"keyStore"`
	KeyID      string        `json:"keyId"`
	EnrolledAt string        `json:"enrolledAt"`
}

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

// IsUUID reports whether s is a UUID in its usual spelling.
func IsUUID(s string) bool { return uuidPattern.MatchString(s) }

// Validate says what is wrong with m, if anything.
func (m Machine) Validate() error {
	u, err := url.Parse(m.ServerURL)
	switch {
	case m.Version != 1:
		return fmt.Errorf("machine.json: version %d is not known", m.Version)
	case !IsUUID(m.RunnerID):
		return errors.New("machine.json: runnerId is not an id")
	case m.Name == "":
		return errors.New("machine.json: name is empty")
	case err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "":
		return errors.New("machine.json: serverUrl is not an http or https URL")
	case m.KeyStore != keystore.Keychain && m.KeyStore != keystore.File:
		return fmt.Errorf("machine.json: keyStore %q is not known", m.KeyStore)
	case m.KeyID == "":
		return errors.New("machine.json: keyId is empty")
	}
	if _, err := time.Parse(time.RFC3339, m.EnrolledAt); err != nil {
		return errors.New("machine.json: enrolledAt is not a date and time")
	}
	return nil
}

// ReadMachine reads machine.json; nil when the machine is not enrolled.
func (f *Folder) ReadMachine() (*Machine, error) {
	text, err := os.ReadFile(f.MachineFile())
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var m Machine
	if err := json.Unmarshal(text, &m); err != nil {
		return nil, fmt.Errorf("machine.json is damaged: %w", err)
	}
	if err := m.Validate(); err != nil {
		return nil, err
	}
	return &m, nil
}

// WriteMachine writes machine.json whole: a crash never leaves half of it.
func (f *Folder) WriteMachine(m Machine) error {
	if err := m.Validate(); err != nil {
		return err
	}
	text, err := json.MarshalIndent(m, "", "  ")
	if err != nil {
		return err
	}
	temporary, err := os.CreateTemp(f.Internal(), "machine-*.tmp") // 0600
	if err != nil {
		return err
	}
	_, werr := temporary.Write(append(text, '\n'))
	if serr := temporary.Sync(); werr == nil {
		werr = serr
	}
	if cerr := temporary.Close(); werr == nil {
		werr = cerr
	}
	if werr == nil {
		werr = os.Rename(temporary.Name(), f.MachineFile())
	}
	if werr != nil {
		_ = os.Remove(temporary.Name())
	}
	return werr
}
