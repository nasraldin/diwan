package policy

import (
	"bytes"
	"encoding/json"
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var (
	uuidRE   = regexp.MustCompile(`(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)
	ianaRE   = regexp.MustCompile(`^(UTC|[A-Z][A-Za-z]+(/[A-Z0-9][A-Za-z0-9_+-]*)+)$`)
	clockRE  = regexp.MustCompile(`^([01]\d|2[0-3]):[0-5]\d$`)
	numCmpRE = regexp.MustCompile(`^(<|>|<=|>=|=)?\d+(\.\d+)?$`)
	tsRE     = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$`)
)

const (
	invalidTypeIssue      = "validation.issue.invalid_type"
	unrecognizedKeysIssue = "validation.issue.unrecognized_keys"
	invalidFormatIssue    = "validation.issue.invalid_format"
	invalidValueIssue     = "validation.issue.invalid_value"
	tooSmallIssue         = "validation.issue.too_small"
)

func describeAction(action any) string {
	switch v := action.(type) {
	case string:
		return v
	case float64:
		if v == float64(int64(v)) {
			return strconv.FormatInt(int64(v), 10)
		}
		return strconv.FormatFloat(v, 'f', -1, 64)
	case json.Number:
		return v.String()
	case bool:
		return strconv.FormatBool(v)
	case nil:
		return "null"
	default:
		return "object"
	}
}

func toJSON(v any) ([]byte, error) {
	switch x := v.(type) {
	case json.RawMessage:
		return x, nil
	case []byte:
		return x, nil
	case string:
		// A bare string action is not JSON-encoded by callers of describe; for context/rules
		// a string is invalid JSON object input.
		return json.Marshal(x)
	default:
		return json.Marshal(x)
	}
}

func decodePolicyJSON(data []byte, dest any) bool {
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.UseNumber()
	return decoder.Decode(dest) == nil && len(bytes.Trim(data[decoder.InputOffset():], " \t\r\n")) == 0
}

func readableRisk(context any) *Risk {
	raw, err := toJSON(context)
	if err != nil {
		return nil
	}
	var m map[string]any
	if !decodePolicyJSON(raw, &m) {
		return nil
	}
	r, ok := m["risk"].(string)
	if !ok || !knownRisks[Risk(r)] {
		return nil
	}
	risk := Risk(r)
	return &risk
}

func parseActionID(action any) (string, bool) {
	s, ok := action.(string)
	if !ok {
		return describeAction(action), false
	}
	if !knownActions[s] {
		return s, false
	}
	return s, true
}

type parseIssue struct {
	path       string
	messageKey string
}

func issue(path, key string) parseIssue { return parseIssue{path, key} }

func isTimeZone(value string) bool {
	if !ianaRE.MatchString(value) {
		return false
	}
	loc, err := time.LoadLocation(value)
	if err != nil {
		return false
	}
	// Match TS: resolved name equals value, or differs ignoring case (alias).
	resolved := loc.String()
	return resolved == value || !strings.EqualFold(resolved, value)
}

func parseScopeChain(m map[string]any) (ScopeChain, []parseIssue) {
	var chain ScopeChain
	var issues []parseIssue
	allowed := map[string]bool{
		"workspaceId": true, "projectId": true, "agentProfileId": true, "workItemId": true, "runId": true,
	}
	for k := range m {
		if !allowed[k] {
			return chain, []parseIssue{issue("context.scope", unrecognizedKeysIssue)}
		}
	}
	get := func(key string) *string {
		v, ok := m[key]
		if !ok || v == nil {
			return nil
		}
		s, ok := v.(string)
		if !ok || !uuidRE.MatchString(s) {
			issues = append(issues, issue("context.scope."+key, invalidFormatIssue))
			return nil
		}
		return &s
	}
	chain.WorkspaceID = get("workspaceId")
	chain.ProjectID = get("projectId")
	chain.AgentProfileID = get("agentProfileId")
	chain.WorkItemID = get("workItemId")
	chain.RunID = get("runId")
	needs := func(field, parent string, fieldID, parentID *string) {
		if fieldID != nil && parentID == nil {
			issues = append(issues, issue("context.scope."+parent, "validation.scopeChain"))
		}
	}
	needs("projectId", "workspaceId", chain.ProjectID, chain.WorkspaceID)
	needs("workItemId", "projectId", chain.WorkItemID, chain.ProjectID)
	needs("runId", "workItemId", chain.RunID, chain.WorkItemID)
	needs("runId", "agentProfileId", chain.RunID, chain.AgentProfileID)
	return chain, issues
}

func parsePathList(m map[string]any, key, prefix string, issues []parseIssue) ([]string, bool, []parseIssue) {
	v, ok := m[key]
	if !ok {
		return nil, true, issues
	}
	if v == nil {
		return nil, true, issues
	}
	arr, ok := v.([]any)
	if !ok {
		return nil, false, append(issues, issue(prefix, invalidTypeIssue))
	}
	out := make([]string, 0, len(arr))
	for i, item := range arr {
		s, ok := item.(string)
		if !ok || s == "" {
			issues = append(issues, issue(fmt.Sprintf("%s[%d]", prefix, i), invalidTypeIssue))
			continue
		}
		if HasControlCharacter(s) || !pathOK(s) {
			issues = append(issues, issue(fmt.Sprintf("%s[%d]", prefix, i), "validation.repoPath"))
			continue
		}
		out = append(out, s)
	}
	return out, false, issues
}

func pathOK(path string) bool {
	_, ok := NormaliseRepoPath(path)
	return ok
}

func parseStringList(m map[string]any, key, prefix string, issues []parseIssue) ([]string, bool, []parseIssue) {
	v, ok := m[key]
	if !ok {
		return nil, true, issues
	}
	if v == nil {
		return nil, true, issues
	}
	arr, ok := v.([]any)
	if !ok {
		return nil, false, append(issues, issue(prefix, invalidTypeIssue))
	}
	out := make([]string, 0, len(arr))
	for i, item := range arr {
		s, ok := item.(string)
		if !ok || s == "" {
			issues = append(issues, issue(fmt.Sprintf("%s[%d]", prefix, i), tooSmallIssue))
			continue
		}
		out = append(out, s)
	}
	return out, false, issues
}

func optionalString(m map[string]any, key string) *string {
	v, ok := m[key]
	if !ok || v == nil {
		return nil
	}
	s, ok := v.(string)
	if !ok || s == "" {
		return nil
	}
	return &s
}

func optionalBool(m map[string]any, key string) *bool {
	v, ok := m[key]
	if !ok || v == nil {
		return nil
	}
	b, ok := v.(bool)
	if !ok {
		return nil
	}
	return &b
}

func asInt(v any) (int, bool) {
	switch n := v.(type) {
	case float64:
		if n == float64(int(n)) && n >= 0 {
			return int(n), true
		}
	case json.Number:
		i, err := n.Int64()
		if err == nil && i >= 0 {
			return int(i), true
		}
	}
	return 0, false
}

func asFloat(v any) (float64, bool) {
	switch n := v.(type) {
	case float64:
		return n, true
	case json.Number:
		f, err := n.Float64()
		return f, err == nil
	}
	return 0, false
}

func parseRules(raw any) ([]PolicyRule, []parseIssue) {
	data, err := toJSON(raw)
	if err != nil {
		return nil, []parseIssue{issue("rules", invalidTypeIssue)}
	}
	var arr []any
	if !decodePolicyJSON(data, &arr) {
		return nil, []parseIssue{issue("rules", invalidTypeIssue)}
	}
	rules := make([]PolicyRule, 0, len(arr))
	var issues []parseIssue
	seen := map[string]bool{}
	for i, item := range arr {
		rule, iss := parseOneRule(item, fmt.Sprintf("rules[%d]", i))
		issues = append(issues, iss...)
		if len(iss) == 0 {
			if seen[rule.ID] {
				issues = append(issues, issue(fmt.Sprintf("rules[%d].id", i), "validation.ruleIdsUnique"))
			}
			seen[rule.ID] = true
			rules = append(rules, rule)
		}
	}
	if len(issues) > 0 {
		return nil, issues
	}
	return rules, nil
}
