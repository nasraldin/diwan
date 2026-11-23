package adapters

import (
	"encoding/json"
	"maps"
	"slices"
	"testing"
	"time"

	"node/internal/runner/outbox"
)

func ptr[T any](v T) *T { return &v }

func TestEveryEventIsAValidRunEventOnceTheRunnerAddsItsEnvelope(t *testing.T) {
	events := []Event{
		Started{Adapter: "claude-code", AdapterVersion: "1.0.0 (Claude Code 2.1.319)"},
		Activity{Summary: "Step 1 is done"},
		ToolCall{Tool: "Bash", Summary: "pnpm test"},
		FileChanged{Path: "a.ts", Change: "added"},
		FileChanged{Path: "b.ts", Change: "renamed", PreviousPath: ptr("a.ts")},
		Command{Command: "pnpm test"},
		Command{Command: "pnpm test", ExitCode: ptr(1)},
		Question{QuestionID: "0b5e5a52-0000-4000-8000-000000000000", Text: "Tea or coffee?"},
		Usage{InputTokens: 2, OutputTokens: 4, CacheTokens: 31_163, CostUSD: ptr(0.0037)},
		Usage{InputTokens: 2, Exact: true},
		RateLimited{},
		RateLimited{ResetAt: ptr("2026-11-09T04:40:00.000Z")},
		Finished{Outcome: "succeeded"},
		AgentError{Message: "Claude Code stopped", Retryable: true},
		AgentError{Message: "no", Code: ptr("HANDOFF_MISSING")},
	}
	for _, event := range events {
		run, err := RunEvent(event, "0b5e5a52-0000-4000-8000-000000000001", 7, time.Date(2026, 11, 9, 4, 40, 0, 0, time.UTC))
		if err != nil {
			t.Fatalf("%T: %v", event, err)
		}
		entry, err := outbox.Encode(run)
		if err != nil {
			t.Fatalf("%T is not a valid run event: %v", event, err)
		}
		if entry.Type != event.EventType() || entry.Seq != 7 {
			t.Fatalf("%T: type %q, seq %d", event, entry.Type, entry.Seq)
		}
	}
}

func TestAnUnsetOptionalFieldIsNullAsTheContractsWriteIt(t *testing.T) {
	run, err := RunEvent(Command{Command: "ls"}, "0b5e5a52-0000-4000-8000-000000000001", 0, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	entry, err := outbox.Encode(run)
	if err != nil {
		t.Fatal(err)
	}
	var written struct {
		Payload map[string]any `json:"payload"`
	}
	if err := json.Unmarshal(entry.JSON, &written); err != nil {
		t.Fatal(err)
	}
	if value, present := written.Payload["exitCode"]; !present || value != nil {
		t.Fatalf("payload %v", written.Payload)
	}
}

func TestTheAgentGetsTheAllowListedVariablesAndTheRunsOwnValuesOnly(t *testing.T) {
	source := []string{"PATH=/usr/bin", "HOME=/home/owner", "CLAUDE_CONFIG_DIR=/cfg", "ANTHROPIC_API_KEY=secret", "APP_RUNNER_ONLY=1", "malformed"}
	env := AgentEnvironment(source, []string{"CLAUDE_CONFIG_DIR", "NOT_SET"}, map[string]string{"RUN_VALUE": "run", "HOME": "/run/home"})
	want := map[string]string{"PATH": "/usr/bin", "HOME": "/run/home", "CLAUDE_CONFIG_DIR": "/cfg", "RUN_VALUE": "run"}
	if !maps.Equal(env, want) {
		t.Fatalf("got %v, want %v", env, want)
	}
	if slices.Contains(BaseEnvAllowlist, "ANTHROPIC_API_KEY") {
		t.Fatal("the base allow-list names a key")
	}
}
