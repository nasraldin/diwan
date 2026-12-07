package claudecode

import (
	"encoding/json"
	"fmt"
	"math"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	"node/internal/adapters"
)

// PermissionDeniedMessage is the reason Claude gets for a permission prompt the adapter refuses
// (fail closed, P3).
const PermissionDeniedMessage = "Diwan runs this task unattended and doesn't allow this action here. Don't retry it or work around it: finish what you can with the tools you are allowed, and note in HANDOFF.md what you needed and why."

// Effect is what the adapter must do about one message from Claude Code.
type Effect interface{ effect() }

// EmitEffect is an event for the run.
type EmitEffect struct{ Event adapters.Event }

// DenyEffect answers a permission request: deny it, with the reason Claude gets.
type DenyEffect struct {
	RequestID string
	// ToolUseID is empty when the request names no tool call.
	ToolUseID string
	Message   string
}

// AskEffect is a question for the owner; its Question event is emitted alongside.
type AskEffect struct{ Question PendingQuestion }

// WithdrawnEffect means Claude Code withdrew a request it had sent (an interrupt, say).
type WithdrawnEffect struct{ RequestID string }

// Failure is how a turn ended in an error that is not a rate limit.
type Failure struct {
	Message   string
	Retryable bool
}

// TurnEndedEffect means a turn ended; Failure is set when it ended in an error that isn't a rate
// limit.
type TurnEndedEffect struct{ Failure *Failure }

// RateLimitedEffect means the account hit its usage limit: the run pauses until the limit resets
// (docs/06 §6).
type RateLimitedEffect struct{}

// VersionEffect is Claude Code's own version, from system/init.
type VersionEffect struct{ Version string }

func (EmitEffect) effect() {
	// Marker for the adapter’s closed set of effects.
}
func (DenyEffect) effect() {
	// Marker for the adapter’s closed set of effects.
}
func (AskEffect) effect() {
	// Marker for the adapter’s closed set of effects.
}
func (WithdrawnEffect) effect() {
	// Marker for the adapter’s closed set of effects.
}
func (TurnEndedEffect) effect() {
	// Marker for the adapter’s closed set of effects.
}
func (RateLimitedEffect) effect() {
	// Marker for the adapter’s closed set of effects.
}
func (VersionEffect) effect() {
	// Marker for the adapter’s closed set of effects.
}

// PendingQuestion is a question Claude asked through AskUserQuestion, waiting for the owner's
// answer.
type PendingQuestion struct {
	QuestionID string
	RequestID  string
	// ToolUseID is empty when the request names no tool call.
	ToolUseID string
	Input     AskUserQuestionInput
	// Raw is the tool input as Claude sent it: an answer is that, plus the answer.
	Raw map[string]json.RawMessage
}

type totals struct {
	input, output, cache, cost float64
}

type toolUse struct {
	name  string
	input map[string]any
}

// Translator turns Claude Code's stream-json messages into the normalised run events (docs/03
// §2.5), for one run. Pure bookkeeping: it never writes to the process; the adapter acts on the
// effects it returns. Not safe for concurrent use.
type Translator struct {
	// roots are the run's worktree as given and as resolved, so paths can be shown relative to it.
	roots []string
	// tools are the tool calls seen, by id, until their result arrives.
	tools map[string]toolUse
	// denied are the tool calls that were denied (by us or by Claude Code), so they don't count
	// as run.
	denied map[string]bool
	// reported is the usage reported so far (Claude's result totals are cumulative per process).
	reported totals
	// subscription is set with no API key: a subscription or cloud sign-in, so cost is an
	// estimate (docs/06 §7).
	subscription bool
	// limited is set when, in this turn, the account limit was hit.
	limited      bool
	limitResetAt *string
	// accountError is set when, in this turn, the API said the sign-in or account is the problem.
	accountError    bool
	rateLimitedSent bool
	newID           func() string
}

// NewTranslator is a translator for a run in these folders (the worktree as given and resolved).
func NewTranslator(workdirs ...string) *Translator {
	return &Translator{
		roots:        workdirs,
		tools:        map[string]toolUse{},
		denied:       map[string]bool{},
		subscription: true,
		newID:        uuid.NewString,
	}
}

// Handle handles one stdout line. Anything that is not a valid message gives nothing.
func (t *Translator) Handle(line []byte) []Effect {
	head, ok := decode[struct {
		Type string `json:"type"`
	}](line)
	if !ok {
		return nil
	}
	switch head.Type {
	case "system":
		return t.system(line)
	case "assistant":
		return t.assistant(line)
	case "user":
		return t.user(line)
	case "result":
		return t.result(line)
	case "rate_limit_event":
		return t.rateLimit(line)
	case "control_request":
		return t.controlRequest(line)
	case "control_cancel_request":
		if cancel, ok := decode[controlCancelRequest](line); ok && cancel.RequestID != nil {
			return []Effect{WithdrawnEffect{RequestID: *cancel.RequestID}}
		}
	}
	return nil
}

// MarkDenied records that the adapter denied this tool call.
func (t *Translator) MarkDenied(toolUseID string) {
	if toolUseID != "" {
		t.denied[toolUseID] = true
	}
}

func (t *Translator) system(line []byte) []Effect {
	message, ok := decode[systemMessage](line)
	if !ok {
		return nil
	}
	if version, subscription, ok := message.init(); ok {
		t.subscription = subscription
		return []Effect{VersionEffect{Version: version}}
	}
	if id, ok := message.deniedTool(); ok {
		t.denied[id] = true
	}
	return nil
}

func (t *Translator) assistant(line []byte) []Effect {
	message, ok := decode[assistantMessage](line)
	if !ok {
		return nil
	}
	blocks, ok := message.blocks()
	if !ok {
		return nil
	}
	if message.Error != nil {
		if *message.Error == rateLimitError {
			t.limited = true
		}
		if slices.Contains(accountErrors, *message.Error) {
			t.accountError = true
		}
		// An API error comes as a synthetic assistant message whose text is the error; the turn's
		// result reports it, so it is not the agent's activity.
		return nil
	}
	var effects []Effect
	for _, raw := range blocks {
		effects = append(effects, t.assistantBlock(raw)...)
	}
	return effects
}

// assistantBlock is what one content block of an assistant message makes: text is activity, a
// tool use is a tool call; anything else (thinking, say) is skipped.
func (t *Translator) assistantBlock(raw json.RawMessage) []Effect {
	if text, ok := decode[textBlock](raw); ok && text.Type == "text" && text.Text != nil {
		if summary := strings.TrimSpace(*text.Text); summary != "" {
			return []Effect{EmitEffect{adapters.Activity{Summary: summary}}}
		}
		return nil
	}
	tool, ok := decode[toolUseBlock](raw)
	if !ok || tool.Type != "tool_use" || tool.ID == nil || tool.Name == nil {
		return nil
	}
	if tool.Input == nil {
		tool.Input = map[string]any{}
	}
	t.tools[*tool.ID] = toolUse{*tool.Name, tool.Input}
	return []Effect{EmitEffect{adapters.ToolCall{Tool: *tool.Name, Summary: t.summarise(*tool.Name, tool.Input)}}}
}

func (t *Translator) user(line []byte) []Effect {
	message, ok := decode[userMessage](line)
	if !ok {
		return nil
	}
	blocks, ok := message.blocks()
	if !ok {
		return nil
	}
	var effects []Effect
	for _, raw := range blocks {
		result, ok := decode[toolResultBlock](raw)
		if !ok || result.Type != "tool_result" || result.ToolUseID == nil {
			continue
		}
		id := *result.ToolUseID
		tool, known := t.tools[id]
		delete(t.tools, id)
		if !known || t.denied[id] {
			continue
		}
		effects = append(effects, t.toolResultEffects(tool, result.IsError, message.ToolUseResult)...)
	}
	return effects
}

func (t *Translator) toolResultEffects(tool toolUse, isError *bool, output json.RawMessage) []Effect {
	var effects []Effect
	if command, ok := tool.input["command"].(string); ok && tool.name == "Bash" {
		// Claude Code's Bash result has no exit code (`BashOutput`), so it stays unknown.
		if command = strings.TrimSpace(command); command != "" {
			effects = append(effects, EmitEffect{adapters.Command{Command: command}})
		}
	}
	if slices.Contains(fileTools, tool.name) && (isError == nil || !*isError) {
		if change, ok := t.fileChange(tool, output); ok {
			effects = append(effects, change)
		}
	}
	return effects
}

func (t *Translator) fileChange(tool toolUse, output json.RawMessage) (Effect, bool) {
	written, _ := decode[fileWriteOutput](output)
	var path string
	if withPath, ok := decode[struct {
		FilePath *string `json:"filePath"`
	}](output); ok && withPath.FilePath != nil {
		path = *withPath.FilePath
	} else {
		inputPath, present := tool.input["file_path"]
		if !present || inputPath == nil {
			inputPath = tool.input["notebook_path"]
		}
		path, _ = inputPath.(string)
	}
	if path == "" {
		return nil, false
	}
	change := "modified"
	if written.valid() && *written.Type == "create" {
		change = "added"
	}
	return EmitEffect{adapters.FileChanged{Path: t.show(path), Change: change}}, true
}

func (t *Translator) result(line []byte) []Effect {
	result, ok := decode[resultMessage](line)
	if !ok || !result.valid() {
		// The turn is over even if its result is not what we expect: say so rather than wait.
		return []Effect{TurnEndedEffect{Failure: &Failure{
			Message:   "Claude Code ended its turn with a result Diwan couldn’t read. The run log has the full output.",
			Retryable: true,
		}}}
	}
	var effects []Effect
	if usage, ok := t.usage(result); ok {
		effects = append(effects, EmitEffect{usage})
	}
	limited := t.limited || (result.APIErrorStatus != nil && *result.APIErrorStatus == 429)
	failed := *result.IsError || *result.Subtype != "success"
	switch {
	case limited && failed:
		if !t.rateLimitedSent {
			t.rateLimitedSent = true
			effects = append(effects, EmitEffect{adapters.RateLimited{ResetAt: t.limitResetAt}})
		}
		effects = append(effects, RateLimitedEffect{}, TurnEndedEffect{})
	case failed:
		effects = append(effects, TurnEndedEffect{Failure: &Failure{Message: failureText(result), Retryable: !t.accountError}})
	default:
		effects = append(effects, TurnEndedEffect{})
	}
	t.limited = false
	t.accountError = false
	return effects
}

func (t *Translator) rateLimit(line []byte) []Effect {
	message, ok := decode[rateLimitEvent](line)
	if !ok || message.Info == nil || message.Info.Status == nil || *message.Info.Status != "rejected" {
		return nil
	}
	t.limited = true
	t.limitResetAt = nil
	if resetsAt := message.Info.ResetsAt; resetsAt != nil {
		t.limitResetAt = isoTime(*resetsAt)
	}
	return nil
}

// isoTime is Unix seconds as an ISO 8601 time with milliseconds in UTC, or nil when it is not a
// time.
func isoTime(seconds float64) *string {
	millis := math.Trunc(seconds * 1000)
	// The range of times an ISO string can hold: 275760 years either side of 1970.
	if math.IsNaN(millis) || math.Abs(millis) > 8.64e15 {
		return nil
	}
	text := time.UnixMilli(int64(millis)).UTC().Format("2006-01-02T15:04:05.000Z")
	return &text
}

func (t *Translator) controlRequest(line []byte) []Effect {
	message, ok := decode[controlRequest](line)
	if !ok || !message.valid() || *message.Request.Subtype != "can_use_tool" {
		return nil
	}
	requestID := *message.RequestID
	toolUseID := ""
	if message.Request.ToolUseID != nil {
		toolUseID = *message.Request.ToolUseID
	}
	if message.Request.ToolName != nil && *message.Request.ToolName == "AskUserQuestion" {
		if input, ok := parseAskInput(message.Request.Input); ok {
			raw, _ := decode[map[string]json.RawMessage](message.Request.Input)
			question := PendingQuestion{QuestionID: t.newID(), RequestID: requestID, ToolUseID: toolUseID, Input: input, Raw: raw}
			return []Effect{
				EmitEffect{adapters.Question{QuestionID: question.QuestionID, Text: QuestionText(input)}},
				AskEffect{Question: question},
			}
		}
	}
	t.MarkDenied(toolUseID)
	return []Effect{DenyEffect{RequestID: requestID, ToolUseID: toolUseID, Message: PermissionDeniedMessage}}
}

// usage is the usage since the last report, or false when there is none.
func (t *Translator) usage(result resultMessage) (adapters.Usage, bool) {
	var total totals
	for _, model := range result.ModelUsage {
		total.input += model.InputTokens
		total.output += model.OutputTokens
		total.cache += model.CacheReadInputTokens + model.CacheCreationInputTokens
		total.cost += model.CostUSD
	}
	// The totals are cumulative; a crashed or reset session can report less than before, and
	// then the new totals are all new.
	base := t.reported
	if total.input < base.input || total.output < base.output || total.cache < base.cache || total.cost < base.cost {
		base = totals{}
	}
	delta := adapters.Usage{
		InputTokens:  int(math.Round(total.input - base.input)),
		OutputTokens: int(math.Round(total.output - base.output)),
		CacheTokens:  int(math.Round(total.cache - base.cache)),
		Exact:        !t.subscription,
	}
	cost := math.Max(0, total.cost-base.cost)
	delta.CostUSD = &cost
	t.reported = total
	if delta.InputTokens == 0 && delta.OutputTokens == 0 && delta.CacheTokens == 0 && cost == 0 {
		return adapters.Usage{}, false
	}
	return delta, true
}

// summarise is one plain line about a tool call, from its input.
func (t *Translator) summarise(name string, input map[string]any) string {
	text := func(key string) string {
		value, _ := input[key].(string)
		return strings.TrimSpace(value)
	}
	if name == "Bash" {
		return firstOf(name, text("description"), text("command"))
	}
	shown := ""
	if path := firstOf("", text("file_path"), text("notebook_path"), text("path")); path != "" {
		shown = t.show(path)
	}
	return firstOf(name, text("description"), shown, text("pattern"), text("url"), text("query"), text("prompt"))
}

// firstOf is the first value that is not empty, or fallback.
func firstOf(fallback string, values ...string) string {
	for _, value := range values {
		if value != "" {
			return value
		}
	}
	return fallback
}

// show is a path relative to the worktree when it is inside it.
func (t *Translator) show(path string) string {
	if !filepath.IsAbs(path) {
		return path
	}
	for _, root := range t.roots {
		inside, err := filepath.Rel(root, path)
		if err == nil && inside != "." && inside != ".." && !strings.HasPrefix(inside, ".."+string(filepath.Separator)) && !filepath.IsAbs(inside) {
			return inside
		}
	}
	return path
}

// QuestionText is the question as the owner reads it: each question, then its numbered options.
func QuestionText(input AskUserQuestionInput) string {
	questions := make([]string, len(input.Questions))
	for i, question := range input.Questions {
		lines := []string{*question.Question}
		for index, option := range question.Options {
			description := ""
			if option.Description != nil {
				description = strings.TrimSpace(*option.Description)
			}
			if description == "" || description == *option.Label {
				lines = append(lines, fmt.Sprintf("%d. %s", index+1, *option.Label))
			} else {
				lines = append(lines, fmt.Sprintf("%d. %s — %s", index+1, *option.Label, description))
			}
		}
		questions[i] = strings.Join(lines, "\n")
	}
	return strings.Join(questions, "\n\n")
}

var optionNumbers = regexp.MustCompile(`^\d+(\s*,\s*\d+)*$`)

// AnswerInput is the `updatedInput` that answers a question (agent-sdk/user-input “Response
// format”). One question: the answer is its `answers` entry, where a number (or a
// comma-separated list for a multi-select) picks options by position. Several questions: the
// owner's text is a free reply (`response`), which Claude reads as “The user responded: …”.
func AnswerInput(question PendingQuestion, answer string) map[string]json.RawMessage {
	text := strings.TrimSpace(answer)
	updated := make(map[string]json.RawMessage, len(question.Raw)+1)
	for key, value := range question.Raw {
		updated[key] = value
	}
	if len(question.Input.Questions) != 1 {
		updated["response"] = jsonText(text)
		return updated
	}
	only := question.Input.Questions[0]
	value := text
	if optionNumbers.MatchString(text) {
		var labels []string
		for _, part := range strings.Split(text, ",") {
			if n, err := strconv.Atoi(strings.TrimSpace(part)); err == nil && n >= 1 && n <= len(only.Options) {
				labels = append(labels, *only.Options[n-1].Label)
			}
		}
		if len(labels) > 0 {
			value = strings.Join(labels, ", ")
		}
	}
	answers, _ := json.Marshal(map[string]string{*only.Question: value})
	updated["answers"] = answers
	return updated
}

func jsonText(text string) json.RawMessage {
	encoded, _ := json.Marshal(text)
	return encoded
}

func failureText(result resultMessage) string {
	detail := ""
	if result.Result != nil {
		detail = strings.TrimSpace(*result.Result)
	} else {
		var lines []string
		for _, line := range result.Errors {
			if line = strings.TrimSpace(line); line != "" {
				lines = append(lines, line)
			}
		}
		detail = strings.Join(lines, "; ")
	}
	if detail != "" {
		return "Claude Code stopped with an error: " + detail
	}
	reason := *result.Subtype
	if result.TerminalReason != nil {
		reason = *result.TerminalReason
	}
	return "Claude Code stopped with an error: " + reason
}
