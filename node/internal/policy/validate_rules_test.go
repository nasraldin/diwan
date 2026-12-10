package policy

import (
	"slices"
	"testing"
)

func TestRejectsInvalidConditionValuesInsteadOfDroppingThem(t *testing.T) {
	tests := []struct {
		name  string
		field string
		value any
		key   string
	}{
		{"provider must be a string", "provider", true, invalidValueIssue},
		{"provider must be in the catalog", "provider", "unknown", invalidValueIssue},
		{"profile must be a string", "profile", 2, invalidTypeIssue},
		{"profile must have a name", "profile", "", tooSmallIssue},
		{"risk must be a catalog string", "risk", 2, invalidValueIssue},
		{"risk must be in the catalog", "risk", "unknown", invalidValueIssue},
		{"risk cannot be null", "risk", nil, invalidValueIssue},
		{"comparison must be numeric", "costUsd", "about ten", "validation.numericComparison"},
		{"comparison must be a string", "diffLines", 5, invalidTypeIssue},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			conditions := map[string]any{tt.field: tt.value}
			config := rule("task.create", LevelProject, ModeAsk, map[string]any{"conditions": conditions})
			decision := Decide("task.create", projectContext(nil), []any{config})
			if decision.Mode != ModeOff || decision.Refusal == nil || decision.Refusal.Code != RefusalInvalidPolicy {
				t.Fatalf("expected invalid policy refusal, got %+v", decision)
			}
			path := "rules[0].conditions." + tt.field
			if !slices.ContainsFunc(decision.Refusal.Issues, func(issue RefusalIssue) bool {
				return issue.Path == path && issue.MessageKey == tt.key
			}) {
				t.Errorf("missing %s at %s: %+v", tt.key, path, decision.Refusal.Issues)
			}
		})
	}
}
