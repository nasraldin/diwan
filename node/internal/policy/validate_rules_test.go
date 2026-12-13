package policy

import (
	"encoding/json"
	"slices"
	"testing"
)

func TestPolicyDecisionRequiresCompleteJSONDocuments(t *testing.T) {
	const action = "task.create"
	context, err := json.Marshal(projectContext(nil))
	if err != nil {
		t.Fatal(err)
	}
	rules, err := json.Marshal([]any{rule(action, LevelProject, ModeAuto)})
	if err != nil {
		t.Fatal(err)
	}
	if result := Decide(action, append(context, '\n'), append(rules, '\n')); result.Mode != ModeAuto || result.Refusal != nil {
		t.Fatalf("well-formed JSON with trailing whitespace was refused: %+v", result)
	}
	for _, tc := range []struct {
		path    string
		context []byte
		rules   []byte
		code    RefusalCode
	}{
		{"context", append(context, "\n{}"...), rules, RefusalInvalidContext},
		{"rules", context, append(rules, "\n[]"...), RefusalInvalidPolicy},
	} {
		t.Run(tc.path, func(t *testing.T) {
			result := Decide(action, tc.context, tc.rules)
			if result.Mode != ModeOff || result.RuleID != nil || result.Refusal == nil || result.Refusal.Code != tc.code {
				t.Fatalf("extra JSON must refuse the decision: %+v", result)
			}
			want := RefusalIssue{Path: tc.path, MessageKey: invalidTypeIssue}
			if !slices.Contains(result.Refusal.Issues, want) {
				t.Fatalf("issues = %+v, want %+v", result.Refusal.Issues, want)
			}
		})
	}
}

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

func TestInvalidSavedRulesRefuseTheDecisionWithFieldDiagnostics(t *testing.T) {
	const action = "budget.exceed"
	cases := []struct {
		name  string
		field string
		value any
		path  string
		key   string
	}{
		{"misspelled mode", "mode", "automatic", ".mode", invalidValueIssue},
		{"lock must be explicit", "locked", "false", ".locked", invalidTypeIssue},
		{"revision must be positive", "version", 0, ".version", tooSmallIssue},
		{"creation time must include an offset", "createdAt", "2026-11-09T10:00:00", ".createdAt", invalidFormatIssue},
		{"creator must be known", "createdBy", "unknown", ".createdBy", invalidValueIssue},
		{"scope needs a project", "scope", map[string]any{"level": "project"}, ".scope.refId", "validation.scopeRefId"},
		{"global scope cannot select a project", "scope", map[string]any{"level": "global", "refId": projectID}, ".scope.refId", "validation.scopeRefId"},
		{"reviewers must be a list", "requireReview", "security", ".requireReview", invalidTypeIssue},
		{"review role must be known", "requireReview", []any{"security", "unknown"}, ".requireReview[1]", invalidValueIssue},
		{"budget must be nonnegative", "perTaskUsd", -1, ".perTaskUsd", tooSmallIssue},
		{"an empty path filter is invalid", "conditions", map[string]any{"paths": []any{}}, ".conditions.paths", tooSmallIssue},
		{"an empty label is invalid", "conditions", map[string]any{"labels": []any{""}}, ".conditions.labels[0]", tooSmallIssue},
		{"ISO weekdays start at one", "conditions", map[string]any{"timeWindow": map[string]any{
			"days": []any{0}, "start": "09:00", "end": "17:00",
		}}, ".conditions.timeWindow.days[0]", tooSmallIssue},
		{"a window needs a valid closing time", "conditions", map[string]any{"timeWindow": map[string]any{
			"days": []any{1}, "start": "09:00", "end": "24:00",
		}}, ".conditions.timeWindow.end", "validation.clockTime"},
	}
	for _, tt := range cases {
		t.Run(tt.name, func(t *testing.T) {
			invalid := rule(action, LevelProject, ModeAsk)
			invalid[tt.field] = tt.value
			global := rule(action, LevelGlobal, ModeAuto)
			result := Decide(action, projectContext(nil), []any{global, invalid})
			if result.Mode != ModeOff || result.RuleID != nil || result.Refusal == nil || result.Refusal.Code != RefusalInvalidPolicy {
				t.Fatalf("invalid rule must refuse the decision: %+v", result)
			}
			path := "rules[1]" + tt.path
			if !slices.ContainsFunc(result.Refusal.Issues, func(issue RefusalIssue) bool {
				return issue.Path == path && issue.MessageKey == tt.key
			}) {
				t.Errorf("missing %s at %s: %+v", tt.key, path, result.Refusal.Issues)
			}
		})
	}
}
