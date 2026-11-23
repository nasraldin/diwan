package claudecode

import (
	"encoding/json"
	"slices"
)

// The parts of Claude Code's stream-json protocol the adapter reads, validated before use
// (docs/16 §3). Sources: code.claude.com/docs/en/agent-sdk/typescript (`SDKMessage` and the tool
// input/output types), …/headless, …/agent-sdk/user-input, and real transcripts from Claude Code
// 2.1.319 (`fixtures/`). Objects are loose: the CLI adds fields often, and unknown fields and
// unknown message types are ignored, never an error. A field the adapter needs that is missing or
// has the wrong type makes the whole message invalid: it is then ignored (the run log has it).
//
// Required fields are pointers: nil means missing (or null).

// fileTools are the tools whose successful results are file changes (file_changed).
var fileTools = []string{"Write", "Edit", "MultiEdit", "NotebookEdit"}

// accountErrors are the assistant errors that mean the sign-in or the account is the problem:
// retrying won't help.
var accountErrors = []string{"authentication_failed", "oauth_org_not_allowed", "account_on_hold", "billing_error"}

// rateLimitError means the model's request was rejected against the account's quota (a 429).
const rateLimitError = "rate_limit"

// decode parses a JSON document into T; false when it isn't one, or has the wrong shape.
func decode[T any](data []byte) (T, bool) {
	var value T
	return value, json.Unmarshal(data, &value) == nil
}

// block is a content block; only its type is read here.
type block struct {
	Type *string `json:"type"`
}

type systemMessage struct {
	Subtype           *string `json:"subtype"`
	SessionID         *string `json:"session_id"`
	ClaudeCodeVersion *string `json:"claude_code_version"`
	// APIKeySource is "none" for no API key: a claude.ai subscription sign-in, a bearer token or
	// a cloud provider.
	APIKeySource *string `json:"apiKeySource"`
	ToolUseID    *string `json:"tool_use_id"`
}

// initMessage is a valid system/init message: its Claude Code version and whether an API key is
// in use.
func (m systemMessage) init() (version string, subscription, ok bool) {
	if m.Subtype == nil || *m.Subtype != "init" || m.SessionID == nil || m.ClaudeCodeVersion == nil || m.APIKeySource == nil {
		return "", false, false
	}
	return *m.ClaudeCodeVersion, *m.APIKeySource == "none", true
}

// deniedTool is the tool call a valid system/permission_denied message is about.
func (m systemMessage) deniedTool() (string, bool) {
	if m.Subtype == nil || *m.Subtype != "permission_denied" || m.ToolUseID == nil {
		return "", false
	}
	return *m.ToolUseID, true
}

type assistantMessage struct {
	Message *struct {
		Content *[]json.RawMessage `json:"content"`
	} `json:"message"`
	// Error is `SDKAssistantMessageError`: rate_limit, authentication_failed, …
	Error *string `json:"error"`
}

// blocks are the content blocks of a valid assistant message.
func (m assistantMessage) blocks() ([]json.RawMessage, bool) {
	if m.Message == nil || m.Message.Content == nil || !allTyped(*m.Message.Content) {
		return nil, false
	}
	return *m.Message.Content, true
}

// allTyped is whether every block is an object with a string type.
func allTyped(blocks []json.RawMessage) bool {
	return !slices.ContainsFunc(blocks, func(raw json.RawMessage) bool {
		b, ok := decode[block](raw)
		return !ok || b.Type == nil
	})
}

type textBlock struct {
	Type string  `json:"type"`
	Text *string `json:"text"`
}

type toolUseBlock struct {
	Type  string         `json:"type"`
	ID    *string        `json:"id"`
	Name  *string        `json:"name"`
	Input map[string]any `json:"input"`
}

type toolResultBlock struct {
	Type      string  `json:"type"`
	ToolUseID *string `json:"tool_use_id"`
	IsError   *bool   `json:"is_error"`
}

type userMessage struct {
	Message *struct {
		Content json.RawMessage `json:"content"`
	} `json:"message"`
	ToolUseResult json.RawMessage `json:"tool_use_result"`
}

// blocks are the content blocks of a valid user message; none when its content is a plain
// string.
func (m userMessage) blocks() ([]json.RawMessage, bool) {
	if m.Message == nil || len(m.Message.Content) == 0 {
		return nil, false
	}
	content, ok := decode[[]json.RawMessage](m.Message.Content)
	if !ok || m.Message.Content[0] != '[' || !allTyped(content) {
		return nil, false
	}
	return content, true
}

// fileWriteOutput is `FileWriteOutput`: `create` for a new file, `update` for an existing one.
type fileWriteOutput struct {
	Type     *string `json:"type"`
	FilePath *string `json:"filePath"`
}

func (o fileWriteOutput) valid() bool {
	return o.Type != nil && (*o.Type == "create" || *o.Type == "update") && o.FilePath != nil
}

type modelUsage struct {
	InputTokens              float64 `json:"inputTokens"`
	OutputTokens             float64 `json:"outputTokens"`
	CacheReadInputTokens     float64 `json:"cacheReadInputTokens"`
	CacheCreationInputTokens float64 `json:"cacheCreationInputTokens"`
	CostUSD                  float64 `json:"costUSD"`
}

func (u modelUsage) valid() bool {
	return u.InputTokens >= 0 && u.OutputTokens >= 0 && u.CacheReadInputTokens >= 0 && u.CacheCreationInputTokens >= 0 && u.CostUSD >= 0
}

type resultMessage struct {
	// Subtype is success, or error_max_turns · error_during_execution · error_max_budget_usd · …
	Subtype *string  `json:"subtype"`
	IsError *bool    `json:"is_error"`
	Result  *string  `json:"result"`
	Errors  []string `json:"errors"`
	// APIErrorStatus is the HTTP status of a failed API call, when there was one.
	APIErrorStatus *float64 `json:"api_error_status"`
	// ModelUsage is per model, cumulative over this process (the totals the docs say to account
	// with).
	ModelUsage     map[string]modelUsage `json:"modelUsage"`
	TerminalReason *string               `json:"terminal_reason"`
}

func (m resultMessage) valid() bool {
	if m.Subtype == nil || m.IsError == nil {
		return false
	}
	for _, usage := range m.ModelUsage {
		if !usage.valid() {
			return false
		}
	}
	return true
}

type rateLimitEvent struct {
	Info *struct {
		// Status is allowed · allowed_warning · rejected.
		Status *string `json:"status"`
		// ResetsAt is Unix time in seconds.
		ResetsAt *float64 `json:"resetsAt"`
	} `json:"rate_limit_info"`
}

type controlRequest struct {
	RequestID *string `json:"request_id"`
	Request   *struct {
		Subtype   *string         `json:"subtype"`
		ToolName  *string         `json:"tool_name"`
		Input     json.RawMessage `json:"input"`
		ToolUseID *string         `json:"tool_use_id"`
	} `json:"request"`
}

// valid is whether the request has an id and a subtype, and its input (when there is one) is an
// object.
func (m controlRequest) valid() bool {
	if m.RequestID == nil || m.Request == nil || m.Request.Subtype == nil {
		return false
	}
	if len(m.Request.Input) == 0 {
		return true
	}
	_, ok := decode[map[string]json.RawMessage](m.Request.Input)
	return ok
}

type controlCancelRequest struct {
	RequestID *string `json:"request_id"`
}

// AskUserQuestionInput is the input of an `AskUserQuestion` tool call: 1–4 questions with 2–4
// options each.
type AskUserQuestionInput struct {
	Questions []AskQuestion `json:"questions"`
}

// AskQuestion is one question of an AskUserQuestionInput.
type AskQuestion struct {
	Question    *string     `json:"question"`
	Header      *string     `json:"header"`
	Options     []AskOption `json:"options"`
	MultiSelect *bool       `json:"multiSelect"`
}

// AskOption is one option of a question.
type AskOption struct {
	Label       *string `json:"label"`
	Description *string `json:"description"`
}

// parseAskInput is the question input, or false when it is not a valid one.
func parseAskInput(raw json.RawMessage) (AskUserQuestionInput, bool) {
	input, ok := decode[AskUserQuestionInput](raw)
	if !ok || len(input.Questions) == 0 {
		return input, false
	}
	for _, question := range input.Questions {
		if question.Question == nil || *question.Question == "" {
			return input, false
		}
		if slices.ContainsFunc(question.Options, func(option AskOption) bool { return option.Label == nil }) {
			return input, false
		}
	}
	return input, true
}
