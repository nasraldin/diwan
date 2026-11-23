package claudecode

import (
	"slices"
	"strings"
	"testing"

	"node/internal/adapters/process"
)

const limit = process.OutputLineMax

func cut(text string) process.Line {
	return process.Line{Stream: process.Stdout, Text: text, Cut: true}
}
func whole(text string) process.Line { return process.Line{Stream: process.Stdout, Text: text} }

// jsonLine is a JSON line of exactly length bytes.
func jsonLine(length int, fill string) string {
	const shell = `{"type":"assistant","text":""}`
	return `{"type":"assistant","text":"` + strings.Repeat(fill, length-len(shell)) + `"}`
}

// pieces splits a line into the pieces the process package would hand out.
func pieces(line string) []string {
	var out []string
	for at := 0; at < len(line); at += limit {
		out = append(out, line[at:min(at+limit, len(line))])
	}
	return out
}

func equal(t *testing.T, got, want []string) {
	t.Helper()
	if !slices.Equal(got, want) {
		t.Fatalf("got %d lines, want %d (first got %.60q, first want %.60q)", len(got), len(want), strings.Join(got, "|"), strings.Join(want, "|"))
	}
}

func pushAll(assembler *LineAssembler, texts []string) []string {
	var out []string
	for _, text := range texts {
		out = append(out, assembler.Push(cut(text))...)
	}
	return out
}

func TestLineAssemblerPassesWholeLinesThrough(t *testing.T) {
	var lines LineAssembler
	equal(t, lines.Push(whole(`{"a":1}`)), []string{`{"a":1}`})
}

func TestLineAssemblerPutsACutLineBackTogetherAtItsShorterTail(t *testing.T) {
	line := jsonLine(limit*2+10, "a")
	var lines LineAssembler
	parts := pieces(line)
	equal(t, lines.Push(cut(parts[0])), nil)
	equal(t, lines.Push(cut(parts[1])), nil)
	equal(t, lines.Push(cut(parts[2])), []string{line})
}

func TestLineAssemblerFindsTheEndOfALineWhoseLengthIsAnExactMultipleOfTheLimit(t *testing.T) {
	one, two := jsonLine(limit*2, "a"), jsonLine(limit*2, "b")
	var lines LineAssembler
	equal(t, pushAll(&lines, append(pieces(one), pieces(two)...)), []string{one, two})
}

func TestLineAssemblerKeepsCollectingWhenAPieceEndsInABraceInsideAString(t *testing.T) {
	line := `{"type":"assistant","text":"` + strings.Repeat("x", limit-30) + strings.Repeat("}", 30) + strings.Repeat("y", 100) + `"}`
	first, rest := line[:limit], line[limit:]
	if !strings.HasSuffix(first, "}") {
		t.Fatal("the test line must be cut right after a brace")
	}
	var lines LineAssembler
	equal(t, lines.Push(cut(first)), nil)
	equal(t, lines.Push(cut(rest)), []string{line})
}

func TestLineAssemblerHandsOutAnUnfinishedCutLineWhenAWholeLineFollowsIt(t *testing.T) {
	var lines LineAssembler
	long := strings.Repeat("x", limit)
	lines.Push(cut(long))
	equal(t, lines.Push(whole(`{"b":2}`)), []string{long, `{"b":2}`})
	equal(t, lines.Flush(), nil)
}

func TestLineAssemblerDropsALineLongerThanTheBoundAndRecoversAtTheNextLine(t *testing.T) {
	var lines LineAssembler
	piece := strings.Repeat("z", limit)
	var out []string
	for range AssembledLineMax/limit + 2 {
		out = append(out, lines.Push(cut(piece))...)
	}
	out = append(out, lines.Push(cut("zzz}"))...)
	equal(t, out, nil)
	if lines.Dropped != 1 {
		t.Fatalf("dropped %d lines, want 1", lines.Dropped)
	}
	equal(t, lines.Push(whole(`{"c":3}`)), []string{`{"c":3}`})
	equal(t, lines.Push(cut(`{"d":`)), nil)
	equal(t, lines.Push(cut("4}")), []string{`{"d":4}`})
}

func TestLineAssemblerFlushesWhatIsLeftWhenTheStreamEnds(t *testing.T) {
	var lines LineAssembler
	lines.Push(cut(`{"partial":`))
	equal(t, lines.Flush(), []string{`{"partial":`})
}

const logSecret = "log-secret-0123456789-abcdef"

func redactSecret(text string) string { return strings.ReplaceAll(text, logSecret, "[redacted]") }

// logged is every write, redacted the way the runner redacts each RunContext.Output call.
func logged(writes []string) string {
	redacted := make([]string, len(writes))
	for i, write := range writes {
		redacted[i] = redactSecret(write)
	}
	return strings.Join(redacted, "\n")
}

// checkNoFragment fails when any 10-character piece of the secret is in the log.
func checkNoFragment(t *testing.T, writes []string) {
	t.Helper()
	log := logged(writes)
	for at := 0; at+10 <= len(logSecret); at++ {
		if strings.Contains(log, logSecret[at:at+10]) {
			t.Fatalf("the log has a fragment of the secret: %q", logSecret[at:at+10])
		}
	}
}

func joinAll(joiner *LogJoiner, texts []string) []string {
	var writes []string
	for _, text := range texts {
		writes = append(writes, joiner.Push(cut(text))...)
	}
	return writes
}

func TestLogJoinerWritesACutLineWholeSoASecretAcrossTheCutIsRedacted(t *testing.T) {
	var joiner LogJoiner
	line := strings.Repeat("a", limit-10) + logSecret + strings.Repeat("b", 100)
	writes := append(joinAll(&joiner, pieces(line)), joiner.Push(whole("next"))...)
	equal(t, writes, []string{line, "next"})
	checkNoFragment(t, writes)
}

func TestLogJoinerWritesNothingOfALineOverTheLimitOnlyANoteWithItsLength(t *testing.T) {
	// A secret right at the old chunk boundaries (16 MiB, and 64 KiB before it).
	for _, offset := range []int{-8, 8, -limit + 3} {
		line := strings.Repeat("a", AssembledLineMax+offset) + logSecret + strings.Repeat("b", limit)
		var joiner LogJoiner
		writes := append(joinAll(&joiner, pieces(line)), joiner.Flush()...)
		equal(t, writes, []string{OmittedLine(len(line))})
		checkNoFragment(t, writes)
	}
}

func TestLogJoinerCarriesOnNormallyAfterAnOmittedLine(t *testing.T) {
	var joiner LogJoiner
	big := strings.Repeat("z", AssembledLineMax+limit)
	writes := append(joinAll(&joiner, pieces(big)), joiner.Push(whole("after"))...)
	equal(t, writes, []string{OmittedLine(len(big)), "after"})
	equal(t, append(joiner.Push(cut("x")), joiner.Flush()...), []string{"x"})
}
