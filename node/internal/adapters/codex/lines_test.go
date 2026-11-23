package codex_test

import (
	"encoding/json"
	"strings"
	"testing"

	"node/internal/adapters/codex"
	"node/internal/adapters/contract"
	"node/internal/adapters/process"
)

func cut(text string) process.Line {
	return process.Line{Stream: process.Stdout, Text: text, Cut: true}
}
func whole(text string) process.Line { return process.Line{Stream: process.Stdout, Text: text} }

func feed(pieces ...process.Line) []codex.Line {
	var assembler codex.LineAssembler
	var lines []codex.Line
	for _, piece := range pieces {
		lines = append(lines, assembler.Push(piece)...)
	}
	return append(lines, assembler.Flush()...)
}

func text(value string) codex.Line { return codex.Line{Text: value} }

func TestLineAssemblerPassesWholeLinesThrough(t *testing.T) {
	check(t, feed(whole(`{"type":"turn.started"}`)), []codex.Line{text(`{"type":"turn.started"}`)})
}

func TestLineAssemblerJoinsThePiecesOfACutLineWhereItsObjectClosesBracesInStringsIncluded(t *testing.T) {
	event, err := json.Marshal(map[string]any{
		"type": "item.completed",
		"item": map[string]any{"text": `a }} " \ ]] b`, "more": `q" }} z`},
	})
	if err != nil {
		t.Fatal(err)
	}
	line := string(event)
	got := feed(cut(line[:10]), cut(line[10:31]), cut(line[31:]), whole(`{"type":"turn.started"}`))
	check(t, got, []codex.Line{text(line), text(`{"type":"turn.started"}`)})
}

func TestLineAssemblerEndsACutLineAtTheNextWholeLineWhenItsNewlineFellOnAPieceBoundary(t *testing.T) {
	check(t, feed(cut(`{"a":`), cut(`"b"`), whole("{}")), []codex.Line{text(`{"a":"b"`), text("{}")})
}

func TestLineAssemblerSkipsALineLongerThanTheBoundWithoutHoldingIt(t *testing.T) {
	piece := strings.Repeat("x", process.OutputLineMax)
	pieces := []process.Line{cut(`{"t":"` + piece)}
	for range 8 {
		pieces = append(pieces, cut(piece))
	}
	pieces = append(pieces, cut(`"}`), whole("{}"))
	got := feed(pieces...)
	if len(got) != 2 || !got[0].Skipped || got[0].Text != "" || got[0].Size <= codex.LineMax {
		t.Fatalf("got %d lines, the first %+v", len(got), got[0])
	}
	check(t, got[1], text("{}"))
}

func TestLineAssemblerPutsBackA3MiBEventARealProcessPrintedInCutPieces(t *testing.T) {
	// The agent is the test program playing a script, so it prints through the real process
	// package, which cuts what is longer than its line limit.
	body := strings.Repeat("y", 3*process.OutputLineMax)
	event, err := json.Marshal(map[string]any{"type": "item.completed", "item": map[string]any{"type": "agent_message", "text": body}})
	if err != nil {
		t.Fatal(err)
	}
	cli := contract.NewFakeCLI(t, script(t, []step{{"stdout": string(event)}, {"stdout": `{"type":"turn.started"}`}}))
	agent, err := process.Start(cli.Executable, nil, process.Options{})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = agent.Terminate(0) })
	agent.EndInput()
	var assembler codex.LineAssembler
	var lines []codex.Line
	cuts := 0
	for piece := range agent.Output() {
		if piece.Cut {
			cuts++
		}
		if piece.Stream == process.Stdout {
			lines = append(lines, assembler.Push(piece)...)
		}
	}
	lines = append(lines, assembler.Flush()...)
	if cuts <= 1 || len(lines) != 2 {
		t.Fatalf("%d cut pieces and %d lines", cuts, len(lines))
	}
	if lines[0].Text != string(event) {
		t.Fatalf("the long line came back as %d bytes, want %d", len(lines[0].Text), len(event))
	}
	check(t, lines[1], text(`{"type":"turn.started"}`))
}

func TestLineAssemblerKeepsTheBytesOfAMultiByteCharacterCutAcrossPieces(t *testing.T) {
	line := `{"text":"é"}`
	at := strings.Index(line, "é") + 1 // between the two bytes of é
	check(t, feed(cut(line[:at]), cut(line[at:])), []codex.Line{text(line)})
}
