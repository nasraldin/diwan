package supervisor

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"sync"
)

func itoa(n int) string { return strconv.Itoa(n) }

// RotatingLog is a size-bounded log file: name, then name.1 … name.<keep>; the oldest is
// dropped, so the logs never take more than maxBytes × (keep + 1). Writes are synchronous, so
// nothing is lost when the process exits. It never returns an error from Write: on a full or
// failing disk the line is dropped, because a log write must not take down the supervisor.
type RotatingLog struct {
	mu       sync.Mutex
	dir      string
	name     string
	maxBytes int64
	keep     int
	f        *os.File
	size     int64
	closed   bool
}

// OpenRotatingLog opens (appending) dir/name; maxBytes 0 means 10 MB, keep 0 means 3.
func OpenRotatingLog(dir, name string, maxBytes int64, keep int) (*RotatingLog, error) {
	if maxBytes == 0 {
		maxBytes = 10 << 20
	}
	if keep == 0 {
		keep = 3
	}
	l := &RotatingLog{dir: dir, name: name, maxBytes: maxBytes, keep: keep}
	if err := l.open(); err != nil {
		return nil, err
	}
	return l, nil
}

func (l *RotatingLog) open() error {
	root, err := os.OpenRoot(l.dir)
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	f, err := root.OpenFile(l.name, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	info, err := f.Stat()
	if err != nil {
		_ = f.Close()
		return err
	}
	l.f, l.size = f, info.Size()
	return nil
}

// Write appends p; it reports len(p) and no error even when the line is dropped.
func (l *RotatingLog) Write(p []byte) (int, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.closed {
		return len(p), nil
	}
	_ = l.write(p)
	return len(p), nil
}

// write appends p, rotating first when it would pass the size limit.
func (l *RotatingLog) write(p []byte) error {
	if l.f == nil {
		// After a failed rotation there is no file: open it again (the disk may be back).
		if err := l.open(); err != nil {
			return err
		}
	}
	if l.size > 0 && l.size+int64(len(p)) > l.maxBytes {
		if err := l.rotate(); err != nil {
			return err
		}
	}
	n, err := l.f.Write(p)
	l.size += int64(n)
	return err
}

// rotate moves the files along and opens a new one. The current file is closed and forgotten
// first, so a failed rotation leaves no stale file for a later write or Close to hit.
func (l *RotatingLog) rotate() error {
	l.forget()
	path := filepath.Join(l.dir, l.name)
	root, err := os.OpenRoot(l.dir)
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	_ = root.Remove(fmt.Sprintf("%s.%d", l.name, l.keep))
	for i := l.keep - 1; i >= 1; i-- {
		from := fmt.Sprintf("%s.%d", l.name, i)
		if _, err := root.Stat(from); err == nil {
			if err := root.Rename(from, fmt.Sprintf("%s.%d", l.name, i+1)); err != nil {
				return err
			}
		}
	}
	if err := root.Rename(l.name, l.name+".1"); err != nil {
		return fmt.Errorf("rotate %s: %w", path, err)
	}
	return l.open()
}

func (l *RotatingLog) forget() {
	if l.f != nil {
		_ = l.f.Close()
		l.f = nil
	}
}

// Close closes the file for good. Idempotent; later writes are dropped.
func (l *RotatingLog) Close() error {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.closed = true
	l.forget()
	return nil
}
