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

func TestDecodeRunnerToolsAcceptsGeneratedProtobufNames(t *testing.T) {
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

func TestMissingRunnerInventoryIsAnEmptyList(t *testing.T) {
	t.Parallel()
	tools, err := decodeRunnerTools(nil)
	if err != nil || tools == nil || len(tools) != 0 {
		t.Fatalf("missing tools: got %v, %v", tools, err)
	}
	adapters, err := decodeRunnerAdapters(nil)
	if err != nil || adapters == nil || len(adapters) != 0 {
		t.Fatalf("missing adapters: got %v, %v", adapters, err)
	}
}

func TestInvalidRunnerInventoryRejectsWholeList(t *testing.T) {
	t.Parallel()
	tools, err := decodeRunnerTools([]json.RawMessage{json.RawMessage(`{"name":"git"}`), json.RawMessage(`{"name":42}`)})
	if err == nil || tools != nil {
		t.Fatalf("partially invalid tools: got %v, %v", tools, err)
	}
	adapters, err := decodeRunnerAdapters([]json.RawMessage{json.RawMessage(`{"id":"first"}`), json.RawMessage(`{"id":42}`)})
	if err == nil || adapters != nil {
		t.Fatalf("partially invalid adapters: got %v, %v", adapters, err)
	}
}

func TestDecodeRunnerAdaptersPreservesIdentityAndVersion(t *testing.T) {
	t.Parallel()
	adapters, err := decodeRunnerAdapters([]json.RawMessage{json.RawMessage(`{"id":"codex","version":"1.0"}`)})
	if err != nil || len(adapters) != 1 {
		t.Fatalf("got %v, %v", adapters, err)
	}
	if adapters[0].Id != "codex" || adapters[0].Version != "1.0" {
		t.Fatalf("adapter changed on decode: %v", adapters[0])
	}
}

func TestRunnerInventoryRefusesContradictionsAndUnknownFields(t *testing.T) {
	for _, item := range []string{
		`{"name":"claude-code","kind":"agent","status":"signed_in","signedIn":false}`,
		`{"name":"claude-code","kind":"agent","status":"signed_in"}`,
		`{"name":"claude-code","kind":"agent","status":"signed_out","signedIn":true}`,
		`{"name":"git","kind":"git","status":"ready","other":true}`,
	} {
		if _, err := decodeRunnerTools([]json.RawMessage{json.RawMessage(item)}); err == nil {
			t.Errorf("accepted %s", item)
		}
	}
	if _, err := decodeRunnerAdapters([]json.RawMessage{json.RawMessage(`{"id":"codex","version":"1","other":true}`)}); err == nil {
		t.Fatal("unknown adapter field accepted")
	}
}
