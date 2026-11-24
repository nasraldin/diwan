package channel

import (
	"encoding/json"
	"testing"

	"node/internal/schema"
)

func TestDecodeRunnerToolsAcceptsContractsCamelCase(t *testing.T) {
	t.Parallel()
	raw, err := json.Marshal([]map[string]any{
		{"name": "claude-code", "kind": "agent", "version": "2.1.0", "signedIn": true, "status": "signed_in"},
		{"name": "git", "kind": "git", "version": "2.47.1", "signedIn": false, "status": "ready"},
	})
	if err != nil {
		t.Fatal(err)
	}
	var items []json.RawMessage
	if err := json.Unmarshal(raw, &items); err != nil {
		t.Fatal(err)
	}
	tools, err := decodeRunnerTools(items)
	if err != nil {
		t.Fatal(err)
	}
	if len(tools) != 2 {
		t.Fatalf("got %d tools", len(tools))
	}
	if !tools[0].SignedIn || tools[0].Status != "signed_in" {
		t.Fatalf("claude-code: signedIn=%v status=%q", tools[0].SignedIn, tools[0].Status)
	}
	if tools[1].SignedIn || tools[1].Status != "ready" {
		t.Fatalf("git: signedIn=%v status=%q", tools[1].SignedIn, tools[1].Status)
	}
	// ListRunners emits contracts JSON; signedIn must match status for Zod's refine.
	out, err := schema.MarshalJSON(tools[0])
	if err != nil {
		t.Fatal(err)
	}
	var view map[string]any
	if err := json.Unmarshal(out, &view); err != nil {
		t.Fatal(err)
	}
	if view["signedIn"] != true || view["status"] != "signed_in" {
		t.Fatalf("marshalled tool: %s", out)
	}
}

func TestDecodeRunnerToolsAcceptsSnakeCaseFixtures(t *testing.T) {
	t.Parallel()
	raw, err := json.Marshal([]map[string]any{
		{"name": "claude-code", "kind": "agent", "version": "1.0.0", "signed_in": true, "status": "signed_in"},
	})
	if err != nil {
		t.Fatal(err)
	}
	var items []json.RawMessage
	if err := json.Unmarshal(raw, &items); err != nil {
		t.Fatal(err)
	}
	tools, err := decodeRunnerTools(items)
	if err != nil {
		t.Fatal(err)
	}
	if len(tools) != 1 || !tools[0].SignedIn {
		t.Fatalf("snake_case tool: %+v", tools)
	}
}
