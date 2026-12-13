package outbox

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// tombstoneDays is how long a tombstone stays: no run is retried that late.
const tombstoneDays = 30

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

// Outbox is every run's outbox under one folder.
type Outbox struct {
	root string

	mu   sync.Mutex
	runs map[string]*Run
	// durable is called when any run has new durable events.
	durable atomic.Pointer[func()]
}

// Open loads the outbox in root, creating it if needed. A run that is closed with every event
// acked is removed; the others are kept for the server.
func Open(root string) (*Outbox, error) {
	if err := os.MkdirAll(root, 0o700); err != nil {
		return nil, err
	}
	o := &Outbox{root: root, runs: map[string]*Run{}}
	if err := o.pruneTombstones(time.Now()); err != nil {
		return nil, err
	}
	entries, err := os.ReadDir(root)
	if err != nil {
		return nil, err
	}
	for _, entry := range entries {
		if entry.IsDir() && uuidPattern.MatchString(entry.Name()) {
			if err := o.adopt(filepath.Join(root, entry.Name())); err != nil {
				return nil, errors.Join(err, o.Release())
			}
		}
	}
	return o, nil
}

// adopt loads the run in folder: kept, or removed when it is done.
func (o *Outbox) adopt(folder string) error {
	run, err := load(folder)
	if err != nil || run == nil {
		return err
	}
	if run.Done() {
		return o.finish(run)
	}
	o.track(run)
	return nil
}

// OnDurable sets what is called whenever any run has new durable events; it must not block.
func (o *Outbox) OnDurable(f func()) { o.durable.Store(&f) }

func (o *Outbox) track(run *Run) {
	run.notify = func() {
		if f := o.durable.Load(); f != nil {
			(*f)()
		}
	}
	o.mu.Lock()
	o.runs[run.ID()] = run
	o.mu.Unlock()
}

// finish removes a run's folder, leaving its tombstone.
func (o *Outbox) finish(run *Run) error {
	if err := os.MkdirAll(filepath.Join(o.root, endedFolder), 0o700); err != nil {
		return err
	}
	return inFolder(filepath.Join(o.root, endedFolder), run.remove)
}

// Get returns the run with this id, or nil.
func (o *Outbox) Get(runID string) *Run {
	o.mu.Lock()
	defer o.mu.Unlock()
	return o.runs[runID]
}

// List returns the runs, oldest first.
func (o *Outbox) List() []*Run {
	o.mu.Lock()
	runs := make([]*Run, 0, len(o.runs))
	for _, run := range o.runs {
		runs = append(runs, run)
	}
	o.mu.Unlock()
	slices.SortFunc(runs, func(a, b *Run) int {
		return strings.Compare(a.meta.CreatedAt+a.ID(), b.meta.CreatedAt+b.ID())
	})
	return runs
}

// Create makes the outbox of a new run.
func (o *Outbox) Create(runID, project string) (*Run, error) {
	if !uuidPattern.MatchString(runID) {
		return nil, fmt.Errorf("%q is not a run id", runID)
	}
	if project == "" {
		return nil, errors.New("a run needs a project")
	}
	run, err := create(o.root, Meta{RunID: runID, Project: project, CreatedAt: time.Now().UTC().Format(time.RFC3339)})
	if err != nil {
		return nil, err
	}
	o.track(run)
	return run, nil
}

// Remove deletes the run's outbox and leaves its tombstone.
func (o *Outbox) Remove(runID string) error {
	o.mu.Lock()
	run := o.runs[runID]
	delete(o.runs, runID)
	o.mu.Unlock()
	if run == nil {
		return nil
	}
	return o.finish(run)
}

// Release closes every run's file without changing anything (runner shutdown).
func (o *Outbox) Release() error {
	var errs []error
	for _, run := range o.List() {
		errs = append(errs, run.Release())
	}
	return errors.Join(errs...)
}

// Ended reports whether this machine already ran the run to its end and the server stored it
// all.
func (o *Outbox) Ended(runID string) bool {
	if !uuidPattern.MatchString(runID) {
		return false
	}
	_, err := os.Stat(filepath.Join(o.root, endedFolder, runID))
	return err == nil
}

// pruneTombstones removes the tombstones older than tombstoneDays.
func (o *Outbox) pruneTombstones(now time.Time) error {
	folder := filepath.Join(o.root, endedFolder)
	entries, err := os.ReadDir(folder)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	cutoff := now.AddDate(0, 0, -tombstoneDays)
	for _, entry := range entries {
		info, err := entry.Info()
		if err == nil && info.ModTime().Before(cutoff) {
			if err := os.Remove(filepath.Join(folder, entry.Name())); err != nil && !errors.Is(err, fs.ErrNotExist) {
				return err
			}
		}
	}
	return nil
}
