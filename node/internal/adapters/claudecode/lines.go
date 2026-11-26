package claudecode

import (
	"bytes"
	"encoding/json"
	"fmt"
	"unicode"

	"node/internal/adapters/process"
)

// AssembledLineMax is the longest stream-json line put back together from cut pieces (16 MiB).
// Claude Code prints whole messages per line and a tool result can carry a file's contents, so a
// line can be far longer than the process package's 1 MiB line limit. Longer lines are dropped,
// so one huge message can never hold more than this much memory.
const AssembledLineMax = 16 * 1024 * 1024

// LineAssembler puts stdout lines that the process package handed out in cut pieces back
// together.
//
// A cut line's pieces are all marked cut, but its end is not: a line whose length is an exact
// multiple of the limit has no shorter tail, and pieces cut under buffer pressure can be any
// length. Every stream-json line is one JSON object, so the line is complete as soon as the
// pieces so far parse (tried only when they end in "}"), or when the next whole line arrives.
type LineAssembler struct {
	buffer []byte
	open   bool
	// dropping is set inside a line that was too long: its pieces are skipped.
	dropping bool
	// Dropped counts the lines dropped for being longer than AssembledLineMax.
	Dropped int
}

// Push takes one stdout piece and returns the lines it completes, in order.
func (a *LineAssembler) Push(piece process.Line) []string {
	if !piece.Cut {
		done := a.Flush()
		a.dropping = false
		return append(done, piece.Text)
	}
	if a.dropping {
		// A piece shorter than the limit is (usually) the tail of the dropped line.
		if len(piece.Text) < process.OutputLineMax {
			a.dropping = false
		}
		return nil
	}
	a.buffer = append(a.buffer, piece.Text...)
	a.open = true
	if len(a.buffer) > AssembledLineMax {
		a.buffer, a.open = nil, false
		a.Dropped++
		a.dropping = len(piece.Text) >= process.OutputLineMax
		return nil
	}
	if bytes.HasSuffix(bytes.TrimRightFunc(a.buffer, unicode.IsSpace), []byte("}")) {
		if json.Valid(a.buffer) {
			text := string(a.buffer)
			a.buffer, a.open = nil, false
			return []string{text}
		}
		// Not complete yet (a "}" inside a string): keep collecting.
	}
	return nil
}

// Flush is the line still being put together, when the stream ends or a whole line follows it.
func (a *LineAssembler) Flush() []string {
	if !a.open {
		return nil
	}
	text := string(a.buffer)
	a.buffer, a.open = nil, false
	return []string{text}
}

// LogJoiner joins one stream's cut pieces back into whole lines for the run log. The runner
// redacts each RunContext.Output call on its own, so every write must hold a complete line: a
// secret cut across two writes would leave fragments no redaction recognises (redact the whole
// text first, then bound it, never the other way round). A cut line is written in one call once
// it is complete (at the next whole line or the end of the stream), up to AssembledLineMax.
// Nothing of a longer line is written: it can't be redacted whole within the bound, so the log
// gets only OmittedLine in its place.
type LogJoiner struct {
	buffer []byte
	open   bool
	// omitting is the bytes of a line being left out for its length, while it is.
	omitting  int
	omittedOn bool
}

// Push takes one piece and returns the log writes it completes, in order.
func (j *LogJoiner) Push(piece process.Line) []string {
	if !piece.Cut {
		done := j.Flush()
		return append(done, piece.Text)
	}
	if j.omittedOn {
		j.omitting += len(piece.Text)
		return nil
	}
	j.buffer = append(j.buffer, piece.Text...)
	j.open = true
	if len(j.buffer) > AssembledLineMax {
		j.omitting, j.omittedOn = len(j.buffer), true
		j.buffer, j.open = nil, false
	}
	return nil
}

// Flush is the cut line still being joined (at a whole line or the end of the stream).
func (j *LogJoiner) Flush() []string {
	if j.omittedOn {
		length := j.omitting
		j.omitting, j.omittedOn = 0, false
		return []string{OmittedLine(length)}
	}
	if !j.open {
		return nil
	}
	text := string(j.buffer)
	j.buffer, j.open = nil, false
	return []string{text}
}

// OmittedLine is what the run log gets instead of a line longer than AssembledLineMax.
func OmittedLine(length int) string {
	return fmt.Sprintf("[Moca Studio left out a line of %d bytes: longer than the run log’s limit of %d bytes per line]", length, AssembledLineMax)
}
