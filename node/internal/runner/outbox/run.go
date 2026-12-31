package outbox

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"sync"
	"time"

	domainv1 "node/internal/gen/app/domain/v1"
)

const (
	eventsFile = "events.jsonl"
	metaFile   = "meta.json"
	ackedFile  = "acked"
	closedFile = "closed"
	// endedFolder holds the tombstones of removed runs, inside the outbox folder.
	endedFolder = ".ended"
	// compactAfterEvents is how many acked events may sit in a file before it is rewritten
	// without them.
	compactAfterEvents = 1_000
)

// Meta is what the outbox keeps about a run besides its events.
type Meta struct {
	RunID     string `json:"runId"`
	Project   string `json:"project"`
	CreatedAt string `json:"createdAt"`
}

// batch is the events that share one write and one fsync.
type batch struct {
	lines   []byte
	count   int
	lastSeq int64
	last    Entry
	done    chan struct{}
	err     error
}

// Run is one run's events on disk, until the server has stored them. Its methods are safe for
// concurrent use.
type Run struct {
	meta   Meta
	folder string
	// notify is called when events become durable (safe to send).
	notify func()

	// mu guards everything below it up to ioMu.
	mu   sync.Mutex
	cond *sync.Cond
	// unacked are the events not yet acked, in seq order, durable or not.
	unacked     []Entry
	unackedSize int64
	// open is the batch being filled; flushing says a flusher is writing batches.
	open     *batch
	flushing bool
	// nextSeq is the next seq to hand out; written is the last durable seq; acked the last one
	// the server confirmed.
	nextSeq, written, acked int64
	closed, removed         bool
	// fileLines is the number of event lines in the file, acked ones included.
	fileLines int
	// failure is set when a write failed: the file may hold part of a batch, so nothing more is
	// appended.
	failure error
	// last is the last event appended; lastDurable the last one on disk.
	last        *Entry
	lastDurable *Entry

	// ioMu guards the file and its rewriting; a write updates the state above before it lets go,
	// so a rewrite always sees what is on disk.
	ioMu sync.Mutex
	file *os.File

	// cursorMu orders the acked cursor, the closed marker, and removing the run: Remove
	// must not delete the folder while a marker rename is in flight.
	cursorMu sync.Mutex
}

func newRun(folder string, meta Meta, file *os.File, state loaded, acked int64, closed bool) *Run {
	r := &Run{
		meta:   meta,
		folder: folder,
		notify: func() {
			// A standalone run has no owning outbox to notify yet.
		},
		file:        file,
		unacked:     state.unacked,
		acked:       acked,
		closed:      closed,
		fileLines:   state.lines,
		last:        state.last,
		lastDurable: state.last,
	}
	r.cond = sync.NewCond(&r.mu)
	for _, e := range state.unacked {
		r.unackedSize += e.lineBytes()
	}
	// Every event may have been acked and compacted away: the cursor still says where we were.
	r.nextSeq = max(state.lastSeq, acked) + 1
	r.written = r.nextSeq - 1
	return r
}

func create(parent string, meta Meta) (*Run, error) {
	folder := filepath.Join(parent, meta.RunID)
	if err := os.MkdirAll(folder, 0o700); err != nil {
		return nil, err
	}
	text, err := json.Marshal(meta)
	if err != nil {
		return nil, err
	}
	var file *os.File
	err = inFolder(folder, func(root *os.Root) error {
		if err := writeAtomic(root, metaFile, text); err != nil {
			return err
		}
		var err error
		file, err = root.OpenFile(eventsFile, os.O_WRONLY|os.O_APPEND|os.O_CREATE, 0o600)
		return err
	})
	if err == nil {
		err = syncDirectory(folder)
	}
	if err != nil {
		if file != nil {
			_ = file.Close()
		}
		return nil, err
	}
	return newRun(folder, meta, file, emptyFile(), -1, false), nil
}

// inFolder runs fn with a root on folder, which is closed after it.
func inFolder(folder string, fn func(root *os.Root) error) error {
	root, err := os.OpenRoot(folder)
	if err != nil {
		return err
	}
	err = fn(root)
	return errors.Join(err, root.Close())
}

// load opens a run's outbox, or returns nil for a folder a crash left before anything was
// written.
func load(folder string) (*Run, error) {
	var run *Run
	err := inFolder(folder, func(root *os.Root) error {
		if !exists(root, eventsFile) {
			return nil
		}
		var err error
		run, err = loadRun(root, folder)
		return err
	})
	if err == nil && run == nil {
		// Created (mkdir, meta) but no event file yet: nothing was ever written.
		err = os.RemoveAll(folder)
	}
	return run, err
}

func loadRun(root *os.Root, folder string) (*Run, error) {
	meta, err := readMeta(root, filepath.Base(folder))
	if err != nil {
		return nil, err
	}
	acked := int64(-1)
	if text, err := readIfThere(root, ackedFile); err != nil {
		return nil, err
	} else if n, err := strconv.ParseInt(string(bytes.TrimSpace(text)), 10, 64); err == nil {
		acked = n
	}
	state, err := loadEvents(root, acked)
	if err != nil {
		return nil, err
	}
	file, err := root.OpenFile(eventsFile, os.O_WRONLY|os.O_APPEND, 0o600)
	if err != nil {
		return nil, err
	}
	return newRun(folder, meta, file, state, acked, exists(root, closedFile)), nil
}

// readMeta reads meta.json; a run whose meta.json is missing still loads.
func readMeta(root *os.Root, runID string) (Meta, error) {
	text, err := readIfThere(root, metaFile)
	if err != nil {
		return Meta{}, err
	}
	if text == nil {
		return Meta{RunID: runID, Project: "unknown", CreatedAt: time.Now().UTC().Format(time.RFC3339)}, nil
	}
	var meta Meta
	if err := json.Unmarshal(text, &meta); err != nil || meta.RunID != runID || meta.Project == "" {
		return Meta{}, fmt.Errorf("%s/meta.json is damaged", runID)
	}
	return meta, nil
}

// ID is the run's id.
func (r *Run) ID() string { return r.meta.RunID }

// Meta is what the outbox keeps about the run besides its events.
func (r *Run) Meta() Meta { return r.meta }

// NextSeq is the next seq Append takes.
func (r *Run) NextSeq() int64 {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.nextSeq
}

// Acked is the last seq the server confirmed, or -1.
func (r *Run) Acked() int64 {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.acked
}

// Closed says the run writes nothing more.
func (r *Run) Closed() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.closed
}

// UnackedBytes is the size of the events the server has not acked yet: what the outbox caps
// measure.
func (r *Run) UnackedBytes() int64 {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.unackedSize
}

// Done says the run is closed and every event acked: the outbox can go.
func (r *Run) Done() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.closed && r.acked >= r.nextSeq-1
}

// Last is the last event appended, if any (recovery checks whether it was `finished`).
func (r *Run) Last() (Entry, bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.last == nil {
		return Entry{}, false
	}
	return *r.last, true
}

// Append adds ev, whose seq must be NextSeq. It returns once the event is on disk; appends that
// arrive while a write is in flight share the next fsync.
func (r *Run) Append(ev *domainv1.RunEvent) error {
	wait, err := r.Queue(ev)
	if err != nil {
		return err
	}
	return wait()
}

// Queue adds ev, whose seq must be NextSeq, without waiting for it to reach the disk: the event
// is in order at once, and wait returns when it is durable. Events queued together share one
// write and one fsync.
func (r *Run) Queue(ev *domainv1.RunEvent) (wait func() error, err error) {
	entry, err := Encode(ev)
	if err != nil {
		return nil, err
	}
	b, err := r.enqueue(entry)
	if err != nil {
		return nil, err
	}
	return func() error {
		<-b.done
		return b.err
	}, nil
}

func (r *Run) enqueue(e Entry) (*batch, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	switch {
	case r.closed || r.removed:
		return nil, fmt.Errorf("run %s is closed", r.meta.RunID)
	case r.failure != nil:
		return nil, r.failure
	case e.Seq != r.nextSeq:
		return nil, fmt.Errorf("expected seq %d, got %d", r.nextSeq, e.Seq)
	}
	r.nextSeq++
	r.unacked = append(r.unacked, e)
	r.unackedSize += e.lineBytes()
	r.last = &e
	if r.open == nil {
		r.open = &batch{done: make(chan struct{})}
	}
	b := r.open
	b.lines = append(append(b.lines, e.JSON...), '\n')
	b.count++
	b.lastSeq, b.last = e.Seq, e
	if !r.flushing {
		r.flushing = true
		go r.flushLoop()
	}
	return b, nil
}

// flushLoop writes batches until none is waiting.
func (r *Run) flushLoop() {
	for {
		r.mu.Lock()
		b, failed := r.open, r.failure
		r.open = nil
		if b == nil {
			r.flushing = false
			r.cond.Broadcast()
			r.mu.Unlock()
			return
		}
		r.mu.Unlock()
		err := failed
		if err == nil {
			err = r.write(b)
		}
		b.err = err
		// Announce before closing the waiters' channel so Append returns only after
		// OnDurable has run (events are on disk and the hub may send them).
		if err == nil {
			r.notify()
		}
		close(b.done)
	}
}

// write puts a batch on disk and only then counts its events as written.
func (r *Run) write(b *batch) error {
	r.ioMu.Lock()
	defer r.ioMu.Unlock()
	_, err := r.file.Write(b.lines)
	if serr := r.file.Sync(); err == nil {
		err = serr
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if err != nil {
		if r.failure == nil {
			r.failure = err
		}
		return err
	}
	r.written = b.lastSeq
	r.fileLines += b.count
	r.lastDurable = &b.last
	return nil
}

// Pending returns the durable events the server has not acked yet, oldest first, at most limit.
func (r *Run) Pending(limit int) []Entry {
	r.mu.Lock()
	defer r.mu.Unlock()
	var result []Entry
	for _, e := range r.unacked {
		if e.Seq > r.written || len(result) >= limit {
			break
		}
		result = append(result, e)
	}
	return result
}

// Ack records that the server stored every event up to seq.
func (r *Run) Ack(seq int64) error {
	r.mu.Lock()
	if seq <= r.acked || r.removed {
		r.mu.Unlock()
		return nil
	}
	if seq > r.written {
		r.mu.Unlock()
		return errors.New("ack exceeds the durable run event sequence")
	}
	r.acked = seq
	for len(r.unacked) > 0 && r.unacked[0].Seq <= r.acked {
		r.unackedSize -= r.unacked[0].lineBytes()
		r.unacked = r.unacked[1:]
	}
	acked := r.acked
	r.mu.Unlock()

	// Serialised with Remove: a cursor is never written into a folder being deleted.
	if err := r.writeCursor(acked); err != nil {
		return err
	}
	// The cursor is on disk before the file can lose the acked events.
	return r.compactIfNeeded()
}

func (r *Run) writeCursor(acked int64) error {
	r.cursorMu.Lock()
	defer r.cursorMu.Unlock()
	r.mu.Lock()
	removed := r.removed
	r.mu.Unlock()
	if removed {
		return nil
	}
	return r.writeFile(ackedFile, []byte(strconv.FormatInt(acked, 10)))
}

// writeFile replaces a file of the run's folder whole.
func (r *Run) writeFile(name string, data []byte) error {
	return inFolder(r.folder, func(root *os.Root) error { return writeAtomic(root, name, data) })
}

// compactIfNeeded rewrites the file without acked events once enough of them pile up. No write
// happens meanwhile; the new file is fsynced, then renamed over the old one.
func (r *Run) compactIfNeeded() error {
	r.ioMu.Lock()
	defer r.ioMu.Unlock()
	r.mu.Lock()
	keep, ok := r.compactable()
	r.mu.Unlock()
	if !ok {
		return nil
	}
	err := r.rewrite(keep)
	if err != nil {
		r.mu.Lock()
		if r.failure == nil {
			r.failure = err
		}
		r.mu.Unlock()
		return err
	}
	r.mu.Lock()
	r.fileLines = len(keep)
	r.mu.Unlock()
	return nil
}

// compactable says whether the file has enough acked events to be rewritten, and what it keeps:
// the events on disk the server has not acked. The last event stays even when acked: recovery
// reads it (was the run finished?). Callers hold mu.
func (r *Run) compactable() ([]Entry, bool) {
	if r.removed || r.failure != nil {
		return nil, false
	}
	var keep []Entry
	for _, e := range r.unacked {
		if e.Seq <= r.written {
			keep = append(keep, e)
		}
	}
	if r.fileLines-len(keep) < compactAfterEvents {
		return nil, false
	}
	if len(keep) == 0 && r.lastDurable != nil {
		keep = []Entry{*r.lastDurable}
	}
	return keep, true
}

// rewrite replaces the file with entries. The caller holds ioMu.
func (r *Run) rewrite(entries []Entry) error {
	var content bytes.Buffer
	for _, e := range entries {
		content.Write(e.JSON)
		content.WriteByte('\n')
	}
	if err := r.file.Close(); err != nil {
		return err
	}
	return inFolder(r.folder, func(root *os.Root) error {
		if err := writeAtomic(root, eventsFile, content.Bytes()); err != nil {
			return err
		}
		file, err := root.OpenFile(eventsFile, os.O_WRONLY|os.O_APPEND, 0o600)
		if err != nil {
			return err
		}
		r.file = file
		return nil
	})
}

// Flushed waits until queued writes are done (tests, shutdown).
func (r *Run) Flushed() {
	r.mu.Lock()
	defer r.mu.Unlock()
	for r.flushing || r.open != nil {
		r.cond.Wait()
	}
}

// Close says the run writes nothing more; it waits for pending writes first.
func (r *Run) Close() error {
	r.mu.Lock()
	r.closed = true
	r.mu.Unlock()
	r.Flushed()
	// The sender may Remove the run as soon as Done() (closed and fully acked). That can
	// delete the folder while this write runs; the tombstone already marks it finished.
	if err := r.writeClosedMarker(); err != nil {
		return err
	}
	// Lets the sender drop a run whose events were all acked before it closed.
	r.notify()
	return nil
}

// writeClosedMarker records that the run writes nothing more. Held under cursorMu so Remove
// (which takes the same lock before deleting the folder) cannot race the marker rename. A
// Remove that already won is success: the tombstone stands in for the marker.
func (r *Run) writeClosedMarker() error {
	r.cursorMu.Lock()
	defer r.cursorMu.Unlock()
	r.mu.Lock()
	if r.removed {
		r.mu.Unlock()
		return nil
	}
	r.mu.Unlock()
	err := r.writeFile(closedFile, []byte(time.Now().UTC().Format(time.RFC3339)))
	if err == nil {
		return nil
	}
	r.mu.Lock()
	removed := r.removed
	r.mu.Unlock()
	if removed || errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	return err
}

// remove deletes the run's outbox (done, or refused by the server), leaving a tombstone in
// ended (a root on the outbox's tombstone folder) so a late or repeated start of the same run is
// refused instead of run again.
func (r *Run) remove(ended *os.Root) error {
	r.mu.Lock()
	if r.removed {
		r.mu.Unlock()
		return nil
	}
	r.removed = true
	r.mu.Unlock()
	r.Flushed()
	_ = r.closeFile()
	if err := ended.WriteFile(r.meta.RunID, []byte(time.Now().UTC().Format(time.RFC3339)), 0o600); err != nil {
		return err
	}
	return os.RemoveAll(r.folder)
}

// closeFile closes the events file once a cursor write that began earlier is done.
func (r *Run) closeFile() error {
	r.cursorMu.Lock()
	defer r.cursorMu.Unlock()
	r.ioMu.Lock()
	defer r.ioMu.Unlock()
	return r.file.Close()
}

// Release closes the file handle without changing anything (runner shutdown). The run cannot
// be appended to afterwards, but it can still be closed and removed.
func (r *Run) Release() error {
	r.Flushed()
	return r.closeFile()
}
