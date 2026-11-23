package policy

import (
	"bytes"
	"encoding/json"
)

func contextMap(raw any) (map[string]any, []parseIssue) {
	data, err := toJSON(raw)
	if err != nil || raw == nil {
		return nil, []parseIssue{issue("context", "validation.issue.invalid_type")}
	}
	var m map[string]any
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.UseNumber()
	if err := dec.Decode(&m); err != nil || m == nil {
		return nil, []parseIssue{issue("context", "validation.issue.invalid_type")}
	}
	allowed := map[string]bool{
		"scope": true, "now": true, "timeZone": true, "branch": true, "isDefaultBranch": true,
		"paths": true, "labels": true, "diffLines": true, "filesChanged": true, "costUsd": true,
		"provider": true, "profile": true, "risk": true,
	}
	for k := range m {
		if !allowed[k] {
			return nil, []parseIssue{issue("context", "validation.issue.unrecognized_keys")}
		}
	}
	return m, nil
}

func parseContextScope(m map[string]any, ctx *ActionContext, issues []parseIssue) []parseIssue {
	scopeRaw, hasScope := m["scope"]
	if !hasScope {
		return append(issues, issue("context.scope", "validation.issue.invalid_type"))
	}
	scopeMap, ok := scopeRaw.(map[string]any)
	if !ok {
		return append(issues, issue("context.scope", "validation.issue.invalid_type"))
	}
	scope, scopeIssues := parseScopeChain(scopeMap)
	ctx.Scope = scope
	return append(issues, scopeIssues...)
}

func parseContextNow(m map[string]any, ctx *ActionContext, issues []parseIssue) []parseIssue {
	if now, ok := m["now"].(string); ok && tsRE.MatchString(now) {
		ctx.Now = now
		return issues
	}
	if _, ok := m["now"]; !ok {
		return append(issues, issue("context.now", "validation.issue.invalid_type"))
	}
	return append(issues, issue("context.now", "validation.issue.invalid_format"))
}

func parseContextTimeZone(m map[string]any, ctx *ActionContext, issues []parseIssue) []parseIssue {
	if tz, ok := m["timeZone"].(string); ok {
		if isTimeZone(tz) {
			ctx.TimeZone = tz
			return issues
		}
		return append(issues, issue("context.timeZone", "validation.timeZone"))
	}
	return append(issues, issue("context.timeZone", "validation.issue.invalid_type"))
}

func parseContextRisk(m map[string]any, ctx *ActionContext, issues []parseIssue) []parseIssue {
	v, ok := m["risk"]
	if !ok || v == nil {
		return issues
	}
	s, ok := v.(string)
	if !ok || !knownRisks[Risk(s)] {
		return append(issues, issue("context.risk", "validation.issue.invalid_value"))
	}
	r := Risk(s)
	ctx.Risk = &r
	return issues
}

func parseContextInt(m map[string]any, key, path string, dest **int, issues []parseIssue) []parseIssue {
	v, ok := m[key]
	if !ok || v == nil {
		return issues
	}
	n, ok := asInt(v)
	if !ok || n < 0 {
		return append(issues, issue(path, "validation.issue.too_small"))
	}
	*dest = &n
	return issues
}

func parseContextFloat(m map[string]any, key, path string, dest **float64, issues []parseIssue) []parseIssue {
	v, ok := m[key]
	if !ok || v == nil {
		return issues
	}
	n, ok := asFloat(v)
	if !ok || n < 0 {
		return append(issues, issue(path, "validation.issue.too_small"))
	}
	*dest = &n
	return issues
}

func parseContext(raw any) (ActionContext, []parseIssue) {
	m, issues := contextMap(raw)
	if len(issues) > 0 {
		return ActionContext{}, issues
	}
	var ctx ActionContext
	issues = parseContextScope(m, &ctx, issues)
	issues = parseContextNow(m, &ctx, issues)
	issues = parseContextTimeZone(m, &ctx, issues)
	ctx.Branch = optionalString(m, "branch")
	ctx.IsDefaultBranch = optionalBool(m, "isDefaultBranch")
	ctx.Provider = optionalString(m, "provider")
	ctx.Profile = optionalString(m, "profile")
	issues = parseContextRisk(m, &ctx, issues)
	issues = parseContextInt(m, "diffLines", "context.diffLines", &ctx.DiffLines, issues)
	issues = parseContextInt(m, "filesChanged", "context.filesChanged", &ctx.FilesChanged, issues)
	issues = parseContextFloat(m, "costUsd", "context.costUsd", &ctx.CostUsd, issues)
	ctx.Paths, ctx.pathsNull, issues = parsePathList(m, "paths", "context.paths", issues)
	ctx.Labels, ctx.labelsNull, issues = parseStringList(m, "labels", "context.labels", issues)
	if len(issues) > 0 {
		return ActionContext{}, issues
	}
	if _, ok := m["paths"]; !ok {
		ctx.pathsNull = true
		ctx.Paths = nil
	}
	if _, ok := m["labels"]; !ok {
		ctx.labelsNull = true
		ctx.Labels = nil
	}
	return ctx, nil
}
