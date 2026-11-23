package codex

import (
	"node/internal/adapters/process"
)

// LineMax is the longest JSONL line the adapter puts back together from cut pieces (8 MiB, eight
// pieces). Longer events (a command that printed megabytes) are skipped: their text is still in
// the run log, and nothing the adapter needs from Codex (turn ends, usage, the final message,
// limits) comes in a line that long.
const LineMax = 8 * 1024 * 1024

// Line is one stdout line, whole again, or a note that a line was too long to keep.
type Line struct {
	// Text is the line; empty for a skipped one.
	Text string
	// Skipped is set for a line longer than LineMax.
	Skipped bool
	// Size is the skipped line's length in bytes.
	Size int
}

// LineAssembler puts stdout lines that the process package cut into pieces back together, with
// bounded memory.
//
// Every piece of a cut line, the last one included, is marked Cut, and a piece's length does not
// say whether it is the last (a full read-ahead buffer cuts early). Codex prints exactly one JSON
// object per line, so the line ends where the object closes: a small scanner follows strings,
// escapes and nesting across pieces and finds that point without holding the text. The scanner
// reads bytes: the characters it looks for are ASCII, which never appear inside a longer UTF-8
// sequence.
type LineAssembler struct {
	buffer   []byte
	size     int
	open     bool
	depth    int
	inString bool
	escaped  bool
}

// Push takes one piece of stdout and returns the lines it completes, in order.
func (a *LineAssembler) Push(piece process.Line) []Line {
	if !piece.Cut {
		// A whole line. A cut line whose newline fell exactly on a piece boundary has no last
		// piece, so anything still open ended there.
		done := a.Flush()
		return append(done, Line{Text: piece.Text})
	}
	if piece.Text == "" {
		return nil
	}
	if !a.open {
		a.begin()
	}
	end := a.scan(piece.Text)
	// Codex prints nothing after the closing brace; anything there would not be JSON anyway.
	if end == -1 {
		a.keep(piece.Text)
		return nil
	}
	a.keep(piece.Text[:end+1])
	return []Line{a.finish()}
}

// Flush is a cut line still open when the stream ended.
func (a *LineAssembler) Flush() []Line {
	if !a.open {
		return nil
	}
	return []Line{a.finish()}
}

func (a *LineAssembler) begin() {
	a.open = true
	a.buffer = nil
	a.size = 0
	a.depth = 0
	a.inString = false
	a.escaped = false
}

func (a *LineAssembler) keep(text string) {
	a.size += len(text)
	if a.size <= LineMax {
		a.buffer = append(a.buffer, text...)
	} else {
		a.buffer = nil
	}
}

func (a *LineAssembler) finish() Line {
	a.open = false
	result := Line{Text: string(a.buffer)}
	if a.size > LineMax {
		result = Line{Skipped: true, Size: a.size}
	}
	a.buffer = nil
	a.size = 0
	return result
}

// scan is the index of the byte that closes the top-level object, or -1 when it is not in text.
func (a *LineAssembler) scan(text string) int {
	for index := range len(text) {
		char := text[index]
		switch {
		case a.inString:
			switch {
			case a.escaped:
				a.escaped = false
			case char == '\\':
				a.escaped = true
			case char == '"':
				a.inString = false
			}
		case char == '"':
			a.inString = true
		case char == '{' || char == '[':
			a.depth++
		case char == '}' || char == ']':
			a.depth--
			if a.depth <= 0 {
				return index
			}
		}
	}
	return -1
}
