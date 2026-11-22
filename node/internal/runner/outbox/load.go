package outbox

import (
	"bufio"
	"bytes"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
)

// CorruptError means a stored event line is broken somewhere other than at the very end, so it is
// not a torn write.
type CorruptError struct {
	File string
	Line int
}

func (e *CorruptError) Error() string { return fmt.Sprintf("%s is damaged at line %d", e.File, e.Line) }

// loaded is what a run's file holds.
type loaded struct {
	// unacked are the events after the acked cursor, in order.
	unacked []Entry
	// last is the last event in the file, acked or not.
	last    *Entry
	lastSeq int64
	// lines is the number of event lines in the file, acked ones included.
	lines int
}

func emptyFile() loaded { return loaded{lastSeq: -1} }

// loadEvents reads events.jsonl line by line, keeping only events the server has not acked, so
// recovery holds no more in memory than the outbox cap. It checks that seqs follow one another,
// drops a torn last line, and restores a last line's lost newline.
func loadEvents(root *os.Root, acked int64) (loaded, error) {
	info, err := root.Stat(eventsFile)
	if errors.Is(err, os.ErrNotExist) {
		return emptyFile(), nil
	}
	if err != nil {
		return loaded{}, err
	}
	f, err := root.Open(eventsFile)
	if err != nil {
		return loaded{}, err
	}
	result, good, err := scan(filepath.Join(root.Name(), eventsFile), bufio.NewReader(f), acked)
	_ = f.Close()
	if err != nil {
		return loaded{}, err
	}
	if err := repairEnd(root, info.Size(), good); err != nil {
		return loaded{}, err
	}
	return result, nil
}

// scan reads every line, returning what the file holds and how many bytes of it are whole lines.
func scan(file string, reader *bufio.Reader, acked int64) (loaded, int64, error) {
	result := emptyFile()
	var good int64
	torn := 0
	for index := 1; ; index++ {
		raw, err := nextLine(reader)
		if err != nil || raw == nil {
			return result, good, err
		}
		// A bad line followed by another one is damage, not a torn write.
		if torn != 0 {
			return loaded{}, 0, &CorruptError{File: file, Line: torn}
		}
		line := bytes.TrimSuffix(raw, []byte("\n"))
		entry, err := decode(line)
		if len(line) == 0 || err != nil {
			torn = index
			continue
		}
		if result.lastSeq != -1 && entry.Seq != result.lastSeq+1 {
			return loaded{}, 0, &CorruptError{File: file, Line: index}
		}
		entry.JSON = bytes.Clone(line)
		result.add(entry, acked)
		good += int64(len(line)) + 1
	}
}

// nextLine reads a line with its newline (the last one may have none); nil at the end.
func nextLine(reader *bufio.Reader) ([]byte, error) {
	raw, err := reader.ReadBytes('\n')
	if errors.Is(err, io.EOF) {
		err = nil
	}
	if len(raw) == 0 {
		return nil, err
	}
	return raw, err
}

// add counts a whole line of the file.
func (l *loaded) add(entry Entry, acked int64) {
	l.lastSeq, l.last = entry.Seq, &entry
	l.lines++
	if entry.Seq > acked {
		l.unacked = append(l.unacked, entry)
	}
}

// repairEnd makes the file end after its last whole line: a whole last event whose newline was
// lost gets it back, and a torn last line goes.
func repairEnd(root *os.Root, size, good int64) error {
	if good == size {
		return nil
	}
	f, err := root.OpenFile(eventsFile, os.O_WRONLY|os.O_APPEND, 0o600)
	if err != nil {
		return err
	}
	if good > size {
		_, err = f.WriteString("\n")
	} else {
		err = f.Truncate(good)
	}
	if serr := f.Sync(); err == nil {
		err = serr
	}
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	return err
}
