package policy

import "fmt"

const conditionsPath = ".conditions"

func ruleMap(raw any, prefix string) (map[string]any, []parseIssue) {
	m, ok := raw.(map[string]any)
	if !ok {
		return nil, []parseIssue{issue(prefix, invalidTypeIssue)}
	}
	allowed := map[string]bool{
		"id": true, "scope": true, "action": true, "conditions": true, "mode": true,
		"requireReview": true, "perTaskUsd": true, "locked": true, "version": true,
		"createdBy": true, "createdAt": true,
	}
	for k := range m {
		if !allowed[k] {
			return nil, []parseIssue{issue(prefix, unrecognizedKeysIssue)}
		}
	}
	return m, nil
}

func parseRuleID(m map[string]any, prefix string, rule *PolicyRule, issues []parseIssue) []parseIssue {
	id, ok := m["id"].(string)
	if !ok || !uuidRE.MatchString(id) {
		return append(issues, issue(prefix+".id", invalidFormatIssue))
	}
	rule.ID = id
	return issues
}

func parseRuleActionMode(m map[string]any, prefix string, rule *PolicyRule, issues []parseIssue) []parseIssue {
	action, ok := m["action"].(string)
	if !ok || !knownActions[action] {
		issues = append(issues, issue(prefix+".action", invalidValueIssue))
	} else {
		rule.Action = action
	}
	mode, ok := m["mode"].(string)
	if !ok || !knownModes[AutonomyMode(mode)] {
		issues = append(issues, issue(prefix+".mode", invalidValueIssue))
	} else {
		rule.Mode = AutonomyMode(mode)
	}
	return issues
}

func parseRuleMeta(m map[string]any, prefix string, rule *PolicyRule, issues []parseIssue) []parseIssue {
	locked, ok := m["locked"].(bool)
	if !ok {
		issues = append(issues, issue(prefix+".locked", invalidTypeIssue))
	} else {
		rule.Locked = locked
	}
	if v, ok := m["version"]; ok {
		if n, ok := asInt(v); ok && n > 0 {
			rule.Version = n
		} else {
			issues = append(issues, issue(prefix+".version", tooSmallIssue))
		}
	} else {
		issues = append(issues, issue(prefix+".version", invalidTypeIssue))
	}
	cb, ok := m["createdBy"].(string)
	if !ok || !knownCreatedBy[CreatedBy(cb)] {
		issues = append(issues, issue(prefix+".createdBy", invalidValueIssue))
	} else {
		rule.CreatedBy = CreatedBy(cb)
	}
	ca, ok := m["createdAt"].(string)
	if !ok || !tsRE.MatchString(ca) {
		issues = append(issues, issue(prefix+".createdAt", invalidFormatIssue))
	} else {
		rule.CreatedAt = ca
	}
	return issues
}

func parseRuleScopeAndConditions(m map[string]any, prefix string, rule *PolicyRule, issues []parseIssue) []parseIssue {
	scopeRaw, ok := m["scope"].(map[string]any)
	if !ok {
		issues = append(issues, issue(prefix+".scope", invalidTypeIssue))
	} else {
		scope, iss := parseRuleScope(scopeRaw, prefix+".scope")
		issues = append(issues, iss...)
		rule.Scope = scope
	}
	condRaw, ok := m["conditions"]
	if !ok {
		return append(issues, issue(prefix+conditionsPath, invalidTypeIssue))
	}
	condMap, ok := condRaw.(map[string]any)
	if !ok {
		return append(issues, issue(prefix+conditionsPath, invalidTypeIssue))
	}
	cond, iss := parseConditions(condMap, prefix+conditionsPath)
	issues = append(issues, iss...)
	rule.Conditions = cond
	return issues
}

func parseRequireReview(m map[string]any, prefix string, rule *PolicyRule, issues []parseIssue) []parseIssue {
	v, ok := m["requireReview"]
	if !ok {
		rule.RequireReview = []string{}
		return issues
	}
	arr, ok := v.([]any)
	if !ok {
		return append(issues, issue(prefix+".requireReview", invalidTypeIssue))
	}
	for i, item := range arr {
		s, ok := item.(string)
		if !ok || !knownAgentRoles[s] {
			issues = append(issues, issue(fmt.Sprintf("%s.requireReview[%d]", prefix, i), invalidValueIssue))
			continue
		}
		rule.RequireReview = append(rule.RequireReview, s)
	}
	return issues
}

func parseRuleExtras(m map[string]any, prefix string, rule *PolicyRule, issues []parseIssue) []parseIssue {
	issues = parseRequireReview(m, prefix, rule, issues)
	if v, ok := m["perTaskUsd"]; ok && v != nil {
		if n, ok := asFloat(v); ok && n >= 0 {
			rule.PerTaskUsd = &n
		} else {
			issues = append(issues, issue(prefix+".perTaskUsd", tooSmallIssue))
		}
	}
	return issues
}

func parseOneRule(raw any, prefix string) (PolicyRule, []parseIssue) {
	m, issues := ruleMap(raw, prefix)
	if len(issues) > 0 {
		return PolicyRule{}, issues
	}
	var rule PolicyRule
	issues = parseRuleID(m, prefix, &rule, issues)
	issues = parseRuleActionMode(m, prefix, &rule, issues)
	issues = parseRuleMeta(m, prefix, &rule, issues)
	issues = parseRuleScopeAndConditions(m, prefix, &rule, issues)
	issues = parseRuleExtras(m, prefix, &rule, issues)
	if len(issues) > 0 {
		return PolicyRule{}, issues
	}
	if rule.RequireReview == nil {
		rule.RequireReview = []string{}
	}
	return rule, nil
}

func parseRuleScope(m map[string]any, prefix string) (Scope, []parseIssue) {
	for k := range m {
		if k != "level" && k != "refId" {
			return Scope{}, []parseIssue{issue(prefix, unrecognizedKeysIssue)}
		}
	}
	var scope Scope
	var issues []parseIssue
	level, ok := m["level"].(string)
	if !ok || !knownLevels[ScopeLevel(level)] {
		issues = append(issues, issue(prefix+".level", invalidValueIssue))
	} else {
		scope.Level = ScopeLevel(level)
	}
	if v, ok := m["refId"]; ok && v != nil {
		s, ok := v.(string)
		if !ok || !uuidRE.MatchString(s) {
			issues = append(issues, issue(prefix+".refId", invalidFormatIssue))
		} else {
			scope.RefID = &s
		}
	}
	if len(issues) == 0 && (scope.Level == LevelGlobal) == (scope.RefID != nil) {
		issues = append(issues, issue(prefix+".refId", "validation.scopeRefId"))
	}
	return scope, issues
}

func parseStringArrayField(m map[string]any, key, prefix string) ([]string, []parseIssue) {
	v, ok := m[key]
	if !ok {
		return nil, nil
	}
	arr, ok := v.([]any)
	if !ok || len(arr) < 1 {
		return nil, []parseIssue{issue(prefix+"."+key, tooSmallIssue)}
	}
	var out []string
	var issues []parseIssue
	for i, item := range arr {
		s, ok := item.(string)
		if !ok || s == "" {
			issues = append(issues, issue(fmt.Sprintf("%s.%s[%d]", prefix, key, i), tooSmallIssue))
			continue
		}
		out = append(out, s)
	}
	return out, issues
}

func parseComparisonFields(m map[string]any, prefix string, c *PolicyConditions, issues []parseIssue) []parseIssue {
	for _, key := range []string{"diffLines", "filesChanged", "costUsd"} {
		if v, ok := m[key].(string); ok {
			if !numCmpRE.MatchString(v) {
				issues = append(issues, issue(prefix+"."+key, "validation.numericComparison"))
				continue
			}
			s := v
			switch key {
			case "diffLines":
				c.DiffLines = &s
			case "filesChanged":
				c.FilesChanged = &s
			case "costUsd":
				c.CostUsd = &s
			}
		} else if _, ok := m[key]; ok {
			issues = append(issues, issue(prefix+"."+key, invalidTypeIssue))
		}
	}
	return issues
}

func parseConditionScalars(m map[string]any, prefix string, c *PolicyConditions, issues []parseIssue) []parseIssue {
	if raw, present := m["provider"]; present {
		v, ok := raw.(string)
		if !ok || !knownProviders[v] {
			issues = append(issues, issue(prefix+".provider", invalidValueIssue))
		} else {
			c.Provider = &v
		}
	}
	if raw, present := m["profile"]; present {
		v, ok := raw.(string)
		switch {
		case !ok:
			issues = append(issues, issue(prefix+".profile", invalidTypeIssue))
		case v == "":
			issues = append(issues, issue(prefix+".profile", tooSmallIssue))
		default:
			c.Profile = &v
		}
	}
	if raw, present := m["risk"]; present {
		v, ok := raw.(string)
		if !ok || !knownRisks[Risk(v)] {
			issues = append(issues, issue(prefix+".risk", invalidValueIssue))
		} else {
			r := Risk(v)
			c.Risk = &r
		}
	}
	return issues
}

func parseConditions(m map[string]any, prefix string) (PolicyConditions, []parseIssue) {
	allowed := map[string]bool{
		"branch": true, "paths": true, "labels": true, "diffLines": true, "filesChanged": true,
		"costUsd": true, "provider": true, "profile": true, "timeWindow": true, "risk": true,
	}
	for k := range m {
		if !allowed[k] {
			return PolicyConditions{}, []parseIssue{issue(prefix, unrecognizedKeysIssue)}
		}
	}
	var c PolicyConditions
	var issues []parseIssue
	if v, ok := m["branch"].(string); ok && v != "" {
		c.Branch = &v
	} else if _, ok := m["branch"]; ok {
		issues = append(issues, issue(prefix+".branch", tooSmallIssue))
	}
	paths, pathIssues := parseStringArrayField(m, "paths", prefix)
	c.Paths = paths
	issues = append(issues, pathIssues...)
	labels, labelIssues := parseStringArrayField(m, "labels", prefix)
	c.Labels = labels
	issues = append(issues, labelIssues...)
	issues = parseComparisonFields(m, prefix, &c, issues)
	issues = parseConditionScalars(m, prefix, &c, issues)
	if v, ok := m["timeWindow"]; ok {
		tw, iss := parseTimeWindow(v, prefix+".timeWindow")
		issues = append(issues, iss...)
		if len(iss) == 0 {
			c.TimeWindow = &tw
		}
	}
	return c, issues
}

func parseTimeWindowDays(m map[string]any, prefix string, w *WeeklyWindow, issues []parseIssue) []parseIssue {
	days, ok := m["days"].([]any)
	if !ok || len(days) < 1 || len(days) > 7 {
		return append(issues, issue(prefix+".days", tooSmallIssue))
	}
	for i, d := range days {
		n, ok := asInt(d)
		if !ok || n < 1 || n > 7 {
			issues = append(issues, issue(fmt.Sprintf("%s.days[%d]", prefix, i), tooSmallIssue))
			continue
		}
		w.Days = append(w.Days, n)
	}
	return issues
}

func parseTimeWindow(raw any, prefix string) (WeeklyWindow, []parseIssue) {
	m, ok := raw.(map[string]any)
	if !ok {
		return WeeklyWindow{}, []parseIssue{issue(prefix, invalidTypeIssue)}
	}
	for k := range m {
		if k != "days" && k != "start" && k != "end" {
			return WeeklyWindow{}, []parseIssue{issue(prefix, unrecognizedKeysIssue)}
		}
	}
	var w WeeklyWindow
	var issues []parseIssue
	issues = parseTimeWindowDays(m, prefix, &w, issues)
	start, ok := m["start"].(string)
	if !ok || !clockRE.MatchString(start) {
		issues = append(issues, issue(prefix+".start", "validation.clockTime"))
	} else {
		w.Start = start
	}
	end, ok := m["end"].(string)
	if !ok || !clockRE.MatchString(end) {
		issues = append(issues, issue(prefix+".end", "validation.clockTime"))
	} else {
		w.End = end
	}
	return w, issues
}
