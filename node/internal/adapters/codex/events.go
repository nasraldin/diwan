package codex

import (
	"encoding/json"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"unicode"

	"node/internal/adapters"
)

// The JSONL events `codex exec --json` prints, written from `codex-rs/exec/src/exec_events.rs` at
// `rust-v0.167.0` (the TypeScript SDK's `events.ts` / `items.ts` are a copy of it). Only the
// fields the adapter reads are declared; unknown fields are ignored, and unknown event or item
// types are skipped (they still reach the run log), so a field Codex adds does not fail a run. A
// field the adapter reads that is missing or of the wrong type makes its event or item one to
// skip.

// field is a value the schema requires: it is Set only when the JSON had it, and not as null.
type field[T any] struct {
	Value T
	Set   bool
}

func (f *field[T]) UnmarshalJSON(data []byte) error {
	if string(data) == "null" {
		return errNull
	}
	if err := json.Unmarshal(data, &f.Value); err != nil {
		return err
	}
	f.Set = true
	return nil
}

type nullError struct{}

func (nullError) Error() string { return "a required field is null" }

var errNull error = nullError{}

// text is a required string.
type text = field[string]

// The items, as the schema declares them (`ThreadItem`).
type (
	commandExecution struct {
		Command  text `json:"command"`
		ExitCode *int `json:"exit_code"`
		Status   text `json:"status"`
	}
	fileChange struct {
		Changes field[[]struct {
			Path text `json:"path"`
			Kind text `json:"kind"`
		}] `json:"changes"`
		Status text `json:"status"`
	}
	mcpToolCall struct {
		Server text `json:"server"`
		Tool   text `json:"tool"`
		Status text `json:"status"`
		Error  *struct {
			Message text `json:"message"`
		} `json:"error"`
	}
	collabToolCall struct {
		Tool   text `json:"tool"`
		Status text `json:"status"`
	}
	webSearch struct {
		Query text `json:"query"`
	}
	textItem struct {
		Text text `json:"text"`
	}
	todoList struct {
		Items field[[]struct {
			Text      text        `json:"text"`
			Completed field[bool] `json:"completed"`
		}] `json:"items"`
	}
)

// Usage is what `turn.completed` reports: the thread's running total.
type Usage struct {
	InputTokens           int
	CachedInputTokens     int
	CacheWriteInputTokens int
	OutputTokens          int
	ReasoningOutputTokens int
}

// Event types of the JSONL stream.
const (
	threadStarted = "thread.started"
	turnStarted   = "turn.started"
	turnCompleted = "turn.completed"
	turnFailed    = "turn.failed"
	itemStarted   = "item.started"
	itemUpdated   = "item.updated"
	itemCompleted = "item.completed"
	errorEvent    = "error"
)

// Event is one line of Codex's JSONL that this version knows.
type Event struct {
	Type string
	// ThreadID is set for thread.started.
	ThreadID string
	// Usage is set for turn.completed.
	Usage Usage
	// Message is the message of turn.failed and of a top-level error.
	Message string
	// Item is the item of an item event, still to be read by the type it names.
	Item json.RawMessage
}

type wireMessage struct {
	Message *string `json:"message"`
}

type wireUsage struct {
	InputTokens           *int `json:"input_tokens"`
	CachedInputTokens     *int `json:"cached_input_tokens"`
	CacheWriteInputTokens int  `json:"cache_write_input_tokens"`
	OutputTokens          *int `json:"output_tokens"`
	ReasoningOutputTokens int  `json:"reasoning_output_tokens"`
}

// ParseLine is one stdout line as an event. It is false for anything that is not a Codex event
// this version knows. Each event type reads only the fields it declares.
func ParseLine(line string) (Event, bool) {
	var head struct {
		Type string `json:"type"`
	}
	data := []byte(line)
	if json.Unmarshal(data, &head) != nil {
		return Event{}, false
	}
	event := Event{Type: head.Type}
	var ok bool
	switch head.Type {
	case turnStarted:
		ok = true
	case threadStarted:
		var wire struct {
			ThreadID string `json:"thread_id"`
		}
		ok = json.Unmarshal(data, &wire) == nil && wire.ThreadID != ""
		event.ThreadID = wire.ThreadID
	case turnCompleted:
		var wire struct {
			Usage *wireUsage `json:"usage"`
		}
		if json.Unmarshal(data, &wire) == nil {
			event.Usage, ok = wire.Usage.usage()
		}
	case turnFailed:
		var wire struct {
			Error *wireMessage `json:"error"`
		}
		if json.Unmarshal(data, &wire) == nil && wire.Error != nil && wire.Error.Message != nil {
			event.Message, ok = *wire.Error.Message, true
		}
	case itemStarted, itemUpdated, itemCompleted:
		// An item event's item is checked separately, so an unknown item type is skippable.
		var wire struct {
			Item json.RawMessage `json:"item"`
		}
		var item struct {
			Type *string `json:"type"`
		}
		if json.Unmarshal(data, &wire) == nil && json.Unmarshal(wire.Item, &item) == nil && item.Type != nil {
			event.Item, ok = wire.Item, true
		}
	case errorEvent:
		var wire wireMessage
		if json.Unmarshal(data, &wire) == nil && wire.Message != nil {
			event.Message, ok = *wire.Message, true
		}
	}
	return event, ok
}

func (w *wireUsage) usage() (Usage, bool) {
	if w == nil || w.InputTokens == nil || w.CachedInputTokens == nil || w.OutputTokens == nil {
		return Usage{}, false
	}
	usage := Usage{
		InputTokens:           *w.InputTokens,
		CachedInputTokens:     *w.CachedInputTokens,
		CacheWriteInputTokens: w.CacheWriteInputTokens,
		OutputTokens:          *w.OutputTokens,
		ReasoningOutputTokens: w.ReasoningOutputTokens,
	}
	for _, count := range []int{usage.InputTokens, usage.CachedInputTokens, usage.CacheWriteInputTokens, usage.OutputTokens, usage.ReasoningOutputTokens} {
		if count < 0 {
			return Usage{}, false
		}
	}
	return usage, true
}

// TurnEnd is how a turn ended, as far as the JSONL says.
type TurnEnd struct {
	// Failed is set when the turn failed; Message is then why.
	Failed  bool
	Message string
	// FinalMessage is the turn's last agent message, when it completed with one.
	FinalMessage *string
}

// SummaryMax is the longest summary the adapter writes, in characters (the runner's own cap is
// larger, docs/03 §2.5).
const SummaryMax = 1_000

// Summarise is one readable line: whitespace collapsed, Markdown emphasis dropped, bounded to max
// characters.
func Summarise(text string, max int) string {
	text = strings.ReplaceAll(strings.ReplaceAll(text, "**", ""), "__", "")
	flat := strings.Join(strings.Fields(text), " ")
	runes := []rune(flat)
	if len(runes) <= max {
		return flat
	}
	return strings.TrimRightFunc(string(runes[:max-1]), unicode.IsSpace) + "…"
}

var emphasisHeading = regexp.MustCompile(`^\s*\*\*(.+?)\*\*`)

// reasoningSummary is the heading of a reasoning summary (`**Planning the change**\n\n…`), or its
// first line.
func reasoningSummary(text string) string {
	if heading := emphasisHeading.FindStringSubmatch(text); heading != nil {
		return Summarise(heading[1], SummaryMax)
	}
	for _, line := range strings.Split(text, "\n") {
		if strings.TrimSpace(line) != "" {
			return Summarise(line, SummaryMax)
		}
	}
	return ""
}

// TurnMapper turns one Codex turn's events into Moca Studio run events. There is one per `codex exec`
// process; the adapter makes a new one for each turn (a resumed thread is a new process).
type TurnMapper struct {
	// ThreadID is the thread this turn belongs to, from thread.started; empty until then.
	ThreadID string
	// End is set once the turn has ended (turn.completed or turn.failed).
	End *TurnEnd
	// Usage is what turn.completed reported, as Codex counts it.
	Usage *Usage
	// LastError is the last top-level error (Codex retries these; the turn may still succeed).
	LastError *string

	// pending is the latest agent message: the final answer if the turn ends after it, else an
	// activity.
	pending  *string
	lastTodo string
	// roots are the worktree, as given and as resolved (Codex may report either).
	roots []string
	// redact is the run's redaction (RunContext.Redact). It is applied to the whole text before
	// the mapper shortens it: a cut through a secret would leave a fragment no later redaction
	// recognises.
	redact func(string) string
}

// NewTurnMapper is a mapper for a turn in worktree roots. redact may be nil.
func NewTurnMapper(roots []string, redact func(string) string) *TurnMapper {
	if redact == nil {
		redact = func(text string) string { return text }
	}
	return &TurnMapper{roots: roots, redact: redact}
}

// say is the text, redacted and then shortened.
func (m *TurnMapper) say(text string, max int) string {
	return Summarise(m.redact(text), max)
}

func (m *TurnMapper) activity(text string) []adapters.Event {
	summary := m.say(text, SummaryMax)
	if summary == "" {
		return nil
	}
	return []adapters.Event{adapters.Activity{Summary: summary}}
}

// Map is the Moca Studio events for one Codex event.
func (m *TurnMapper) Map(event Event) []adapters.Event {
	switch event.Type {
	case threadStarted:
		m.ThreadID = event.ThreadID
	case turnCompleted:
		usage := event.Usage
		m.Usage = &usage
		m.End = &TurnEnd{FinalMessage: m.pending}
		m.pending = nil
	case turnFailed:
		m.End = &TurnEnd{Failed: true, Message: event.Message}
		return m.flushMessage()
	case errorEvent:
		message := event.Message
		m.LastError = &message
	case itemStarted, itemUpdated, itemCompleted:
		return m.mapItem(event.Type, event.Item)
	}
	return nil
}

// flushMessage is the agent message held back as a possible final answer, as an activity.
func (m *TurnMapper) flushMessage() []adapters.Event {
	message := m.pending
	m.pending = nil
	if message == nil {
		return nil
	}
	return m.activity(*message)
}

// then is the held-back message's activity followed by events.
func (m *TurnMapper) then(events ...adapters.Event) []adapters.Event {
	return append(m.flushMessage(), events...)
}

func decode[T any](raw json.RawMessage) (T, bool) {
	var item T
	return item, json.Unmarshal(raw, &item) == nil
}

func (m *TurnMapper) mapItem(phase string, raw json.RawMessage) []adapters.Event {
	var head struct {
		Type string `json:"type"`
	}
	if json.Unmarshal(raw, &head) != nil {
		return nil
	}
	switch head.Type {
	case "agent_message":
		return m.mapAgentMessage(phase, raw)
	case "reasoning":
		item, ok := decode[textItem](raw)
		if !ok || !item.Text.Set || phase != itemCompleted {
			return nil
		}
		return m.activity(reasoningSummary(m.redact(item.Text.Value)))
	case "command_execution":
		item, ok := decode[commandExecution](raw)
		if !ok || !item.Command.Set || !item.Status.Set {
			return nil
		}
		return m.mapCommand(phase, item)
	case "file_change":
		return m.mapFileChange(phase, raw)
	case "mcp_tool_call":
		return m.mapMcpTool(phase, raw)
	case "collab_tool_call":
		item, ok := decode[collabToolCall](raw)
		if !ok || !item.Tool.Set || !item.Status.Set {
			return nil
		}
		summary, known := collabSummaries[item.Tool.Value]
		if !known {
			summary = "Used " + item.Tool.Value
		}
		return m.completedTool(phase, item.Tool.Value, summary)
	case "web_search":
		return m.mapWebSearch(phase, raw)
	case "todo_list":
		return m.mapTodoList(raw)
	}
	// An error item is non-fatal by Codex's own definition (warnings, model reroutes; the run
	// log has them), and any other type is one this version doesn't know.
	return nil
}

func (m *TurnMapper) mapAgentMessage(phase string, raw json.RawMessage) []adapters.Event {
	item, ok := decode[textItem](raw)
	if !ok || !item.Text.Set || phase != itemCompleted {
		return nil
	}
	before := m.flushMessage()
	message := item.Text.Value
	m.pending = &message
	return before
}

func (m *TurnMapper) mapCommand(phase string, item commandExecution) []adapters.Event {
	if phase == itemStarted {
		return m.then(m.activity("Running " + m.say(item.Command.Value, 200))...)
	}
	if phase != itemCompleted {
		return nil
	}
	command := item.Command.Value
	if command == "" {
		command = "(empty command)"
	}
	return m.then(adapters.Command{Command: command, ExitCode: item.ExitCode})
}

func (m *TurnMapper) mapFileChange(phase string, raw json.RawMessage) []adapters.Event {
	if phase != itemCompleted {
		return nil
	}
	item, ok := decode[fileChange](raw)
	if !ok || !item.Changes.Set || !item.Status.Set {
		return nil
	}
	changes := item.Changes.Value
	for _, change := range changes {
		if !change.Path.Set || !change.Kind.Set || fileChangeKind(change.Kind.Value) == "" {
			return nil
		}
	}
	if item.Status.Value != "completed" {
		return m.then(m.activity("A change to the files could not be applied")...)
	}
	var events []adapters.Event
	for _, change := range changes {
		if change.Path.Value == "" {
			continue
		}
		events = append(events, adapters.FileChanged{
			Path:   m.relativePath(change.Path.Value),
			Change: fileChangeKind(change.Kind.Value),
		})
	}
	return m.then(events...)
}

// fileChangeKind is Moca Studio's name for Codex's kind of change, or empty for a kind Codex doesn't
// have.
func fileChangeKind(kind string) string {
	switch kind {
	case "add":
		return "added"
	case "delete":
		return "deleted"
	case "update":
		return "modified"
	}
	return ""
}

func (m *TurnMapper) mapMcpTool(phase string, raw json.RawMessage) []adapters.Event {
	if phase != itemCompleted {
		return nil
	}
	item, ok := decode[mcpToolCall](raw)
	if !ok || !item.Server.Set || !item.Tool.Set || !item.Status.Set || (item.Error != nil && !item.Error.Message.Set) {
		return nil
	}
	tool := item.Server.Value + "." + item.Tool.Value
	summary := "Used " + tool
	if item.Status.Value == "failed" {
		detail := ""
		if item.Error != nil {
			detail = m.say(item.Error.Message.Value, 300)
		}
		if detail != "" {
			detail = ": " + detail
		}
		summary = tool + " failed" + detail
	}
	return m.then(adapters.ToolCall{Tool: tool, Summary: summary})
}

func (m *TurnMapper) mapWebSearch(phase string, raw json.RawMessage) []adapters.Event {
	item, ok := decode[webSearch](raw)
	if !ok || !item.Query.Set {
		return nil
	}
	summary := "Searched the web"
	if item.Query.Value != "" {
		summary += ": " + m.say(item.Query.Value, 300)
	}
	return m.completedTool(phase, "web_search", summary)
}

func (m *TurnMapper) completedTool(phase, tool, summary string) []adapters.Event {
	if phase != itemCompleted {
		return nil
	}
	return m.then(adapters.ToolCall{Tool: tool, Summary: summary})
}

func (m *TurnMapper) mapTodoList(raw json.RawMessage) []adapters.Event {
	item, ok := decode[todoList](raw)
	if !ok || !item.Items.Set {
		return nil
	}
	steps := item.Items.Value
	done, next := 0, -1
	for i, step := range steps {
		if !step.Text.Set || !step.Completed.Set {
			return nil
		}
		switch {
		case step.Completed.Value:
			done++
		case next < 0:
			next = i
		}
	}
	if len(steps) == 0 {
		return nil
	}
	summary := "Plan: all " + strconv.Itoa(len(steps)) + " steps done"
	if next >= 0 {
		summary = "Plan: " + strconv.Itoa(done) + " of " + strconv.Itoa(len(steps)) + " steps done; next: " + m.say(steps[next].Text.Value, 300)
	}
	if summary == m.lastTodo {
		return nil
	}
	m.lastTodo = summary
	return m.activity(summary)
}

// relativePath is a path Codex reported as Moca Studio shows it: relative to the worktree. Codex
// reports absolute paths; one outside the worktree stays as it is.
func (m *TurnMapper) relativePath(path string) string {
	if !filepath.IsAbs(path) {
		return path
	}
	for _, root := range m.roots {
		inside, err := filepath.Rel(root, path)
		if err != nil || inside == "." || inside == ".." || strings.HasPrefix(inside, ".."+string(filepath.Separator)) || filepath.IsAbs(inside) {
			continue
		}
		return filepath.ToSlash(inside)
	}
	return path
}

// collabSummaries are Codex's sub-agent tools (`CollabTool` in exec_events.rs).
var collabSummaries = map[string]string{
	"spawn_agent": "Started a sub-agent",
	"send_input":  "Sent a sub-agent more instructions",
	"wait":        "Waited for a sub-agent",
	"close_agent": "Closed a sub-agent",
}

// UsageSince is one turn's usage. `turn.completed` carries the thread's running total
// (`ThreadTokenUsage.total` in the JSONL processor; a resumed thread keeps counting, as the real
// `question` and `answer` transcripts show), so a resumed turn is the difference from the
// previous total. Each Moca Studio usage event is what was used since the previous one (usage records
// are summed).
func UsageSince(total Usage, before *Usage) Usage {
	if before == nil {
		return total
	}
	return Usage{
		InputTokens:           max(0, total.InputTokens-before.InputTokens),
		CachedInputTokens:     max(0, total.CachedInputTokens-before.CachedInputTokens),
		CacheWriteInputTokens: max(0, total.CacheWriteInputTokens-before.CacheWriteInputTokens),
		OutputTokens:          max(0, total.OutputTokens-before.OutputTokens),
		ReasoningOutputTokens: max(0, total.ReasoningOutputTokens-before.ReasoningOutputTokens),
	}
}

// UsageEvent is Moca Studio's token counts for one turn (docs/03 §2.5 `usage`).
func UsageEvent(usage Usage) adapters.Usage {
	return adapters.Usage{
		// OpenAI counts cached input inside input_tokens; Moca Studio keeps them apart.
		InputTokens:  max(0, usage.InputTokens-usage.CachedInputTokens),
		OutputTokens: usage.OutputTokens,
		CacheTokens:  usage.CachedInputTokens,
		// Codex reports no model and no price, so nobody can price these tokens: the cost is
		// unknown (nil), never $0. Usage shows the tokens and says they have no price.
		CostUSD: nil,
		Exact:   false,
	}
}
