package supervisor

import (
	"os"
	"path/filepath"
)

// Layout is where the node keeps its services' files under its data folder.
type Layout struct {
	Root string
	// Supervisor is locked (by the kernel) by the one node that runs on the data folder.
	Supervisor string
	// StateFile holds the ports chosen on the first run, kept so addresses stay the same.
	StateFile string
	// RunDir holds the process records (docs/platform/system-processes.md).
	RunDir string
	// LogsDir holds the services' logs.
	LogsDir string
	// Postgres is PostgreSQL's folder: its binaries, cluster, password and ready marker.
	Postgres string
	// Cache keeps downloaded archives.
	Cache string
}

// NewLayout is the layout under root.
func NewLayout(root string) Layout {
	sup := filepath.Join(root, "supervisor")
	return Layout{
		Root:       root,
		Supervisor: sup,
		StateFile:  filepath.Join(sup, "state.json"),
		RunDir:     filepath.Join(sup, "run"),
		LogsDir:    filepath.Join(root, "logs"),
		Postgres:   filepath.Join(root, "postgres"),
		Cache:      filepath.Join(root, "cache"),
	}
}

// Prepare creates the folders, readable by their owner only, and checks they can be written.
func (l Layout) Prepare() error {
	for _, dir := range []string{l.Root, l.Supervisor, l.RunDir, l.LogsDir, l.Postgres, l.Cache} {
		if err := os.MkdirAll(dir, 0o700); err != nil {
			return &Failure{Code: CodeDataDirUnwritable, Detail: "cannot prepare the data folder", Err: err}
		}
		// Owner-only even when the folder already existed (an installer may have made it).
		if err := ownerOnly(dir); err != nil {
			return &Failure{Code: CodeDataDirUnwritable, Detail: "cannot prepare the data folder", Err: err}
		}
	}
	if err := writeFileAtomic(l.Supervisor, ".write-check", []byte("ok")); err != nil {
		return &Failure{Code: CodeDataDirUnwritable, Detail: "cannot write the data folder", Err: err}
	}
	_ = removeIn(l.Supervisor, ".write-check")
	return nil
}

// ownerOnly sets dir to be readable, writable and searchable by its owner only.
func ownerOnly(dir string) error {
	root, err := os.OpenRoot(filepath.Dir(dir))
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	return root.Chmod(filepath.Base(dir), os.ModeDir|0o700)
}
