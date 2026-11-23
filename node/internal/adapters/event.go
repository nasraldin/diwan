package adapters

import (
	"encoding/json"
	"fmt"
	"time"

	"google.golang.org/protobuf/types/known/structpb"

	domainv1 "node/internal/gen/app/domain/v1"
)

// Event is a normalised run event as an adapter yields it: its type and payload only. The runner
// adds the run id, the sequence number and the time (docs/03 §2.5), because only the runner can
// keep the sequence gap-free and durable across reconnects and restarts. Each payload is the
// matching RunEvent variant's payload in the schema, and its JSON tags are the schema's names.
type Event interface {
	// EventType is the RunEvent type: started, activity, tool_call, …
	EventType() string
}

// Started is the first event of a run.
type Started struct {
	Adapter        string `json:"adapter"`
	AdapterVersion string `json:"adapterVersion"`
}

// Activity is something the agent said or did, in plain language.
type Activity struct {
	Summary string `json:"summary"`
}

// ToolCall is the agent using a tool.
type ToolCall struct {
	Tool    string `json:"tool"`
	Summary string `json:"summary"`
}

// FileChanged is a file the agent wrote, relative to the worktree when it is inside it.
type FileChanged struct {
	Path   string `json:"path"`
	Change string `json:"change"` // added, modified, deleted or renamed
	// PreviousPath is set when renamed, and only then.
	PreviousPath *string `json:"previousPath"`
}

// Command is a command the agent ran.
type Command struct {
	Command string `json:"command"`
	// ExitCode is nil when the agent's CLI does not report it.
	ExitCode *int `json:"exitCode"`
}

// Question is a question for the owner, waiting for an answer through Send.
type Question struct {
	QuestionID string `json:"questionId"`
	Text       string `json:"text"`
}

// Usage is the usage since the previous Usage event, so the run's total is their sum.
type Usage struct {
	InputTokens  int `json:"inputTokens"`
	OutputTokens int `json:"outputTokens"`
	CacheTokens  int `json:"cacheTokens"`
	// CostUSD is nil when the tokens have no known price.
	CostUSD *float64 `json:"costUsd"`
	// Exact is false when the cost is an estimate (a subscription pays, not an API key).
	Exact bool `json:"exact"`
}

// RateLimited means the provider's usage limit was reached. The stream then ends without
// Finished, and the runner pauses the run.
type RateLimited struct {
	// ResetAt is an ISO time, or nil when the provider gave none.
	ResetAt *string `json:"resetAt"`
}

// Checkpoint is a commit the runner made of the agent's work.
type Checkpoint struct {
	SHA string `json:"sha"`
}

// Paused is the runner stopping a run at a safe point, with why.
type Paused struct {
	Reason string `json:"reason"` // requested, runner_stopping, outbox_full or rate_limited
}

// Finished is the end of a run.
type Finished struct {
	Outcome string `json:"outcome"` // succeeded, failed or cancelled
}

// AgentError is a failure the agent or the adapter reports. A failed run has one before its
// Finished.
type AgentError struct {
	// Message is the reason in English, for the run log and as a fallback.
	Message   string `json:"message"`
	Retryable bool   `json:"retryable"`
	// Code is a failure code such as HANDOFF_MISSING; nil when there is none.
	Code *string `json:"code"`
}

// EventType implements Event.
func (Started) EventType() string { return "started" }

// EventType implements Event.
func (Activity) EventType() string { return "activity" }

// EventType implements Event.
func (ToolCall) EventType() string { return "tool_call" }

// EventType implements Event.
func (FileChanged) EventType() string { return "file_changed" }

// EventType implements Event.
func (Command) EventType() string { return "command" }

// EventType implements Event.
func (Question) EventType() string { return "question" }

// EventType implements Event.
func (Usage) EventType() string { return "usage" }

// EventType implements Event.
func (RateLimited) EventType() string { return "rate_limited" }

// EventType implements Event.
func (Checkpoint) EventType() string { return "checkpoint" }

// EventType implements Event.
func (Paused) EventType() string { return "paused" }

// EventType implements Event.
func (Finished) EventType() string { return "finished" }

// EventType implements Event.
func (AgentError) EventType() string { return "error" }

// Payload is the event's payload as the schema's RunEvent carries it.
func Payload(e Event) (*structpb.Struct, error) {
	raw, err := json.Marshal(e)
	if err != nil {
		return nil, err
	}
	var fields map[string]any
	if err := json.Unmarshal(raw, &fields); err != nil {
		return nil, err
	}
	return structpb.NewStruct(fields)
}

// RunEvent puts the envelope the runner adds around an event.
func RunEvent(e Event, runID string, seq int64, at time.Time) (*domainv1.RunEvent, error) {
	payload, err := Payload(e)
	if err != nil {
		return nil, fmt.Errorf("the payload of a %s event: %w", e.EventType(), err)
	}
	return &domainv1.RunEvent{
		RunId:   runID,
		Seq:     float64(seq),
		At:      at.UTC().Format("2006-01-02T15:04:05.000Z"),
		Type:    e.EventType(),
		Payload: payload,
	}, nil
}
