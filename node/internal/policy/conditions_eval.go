package policy

import "regexp"

func checkBranch(conditions PolicyConditions, context ActionContext) (Fact, Match, bool) {
	if conditions.Branch == nil {
		return "", "", false
	}
	re := regexp.MustCompile("^" + GlobToRegExpSource(*conditions.Branch) + "$")
	ok := context.Branch != nil
	branch := ""
	if ok {
		branch = *context.Branch
	}
	return FactBranch, knownBool(ok, branch, re.MatchString), true
}

func checkPaths(conditions PolicyConditions, context ActionContext) (Fact, Match, bool) {
	if conditions.Paths == nil {
		return "", "", false
	}
	return FactPaths, matchPaths(conditions.Paths, context.Paths, context.pathsNull), true
}

func checkLabels(conditions PolicyConditions, context ActionContext) (Fact, Match, bool) {
	if conditions.Labels == nil {
		return "", "", false
	}
	wanted := conditions.Labels
	ok := !context.labelsNull
	return FactLabels, knownBool(ok, context.Labels, func(labels []string) bool {
		for _, label := range wanted {
			found := false
			for _, have := range labels {
				if have == label {
					found = true
					break
				}
			}
			if !found {
				return false
			}
		}
		return true
	}), true
}

func checkComparison(fact Fact, comparison *string, ok bool, value float64) (Fact, Match, bool) {
	if comparison == nil {
		return "", "", false
	}
	cmp := *comparison
	return fact, knownBool(ok, value, func(v float64) bool { return Compares(cmp, v) }), true
}

func checkEqual(fact Fact, want *string, ok bool, value string) (Fact, Match, bool) {
	if want == nil {
		return "", "", false
	}
	w := *want
	return fact, knownBool(ok, value, func(v string) bool { return v == w }), true
}

func checkTimeWindow(conditions PolicyConditions, context ActionContext) (Fact, Match, bool) {
	if conditions.TimeWindow == nil {
		return "", "", false
	}
	if InTimeWindow(*conditions.TimeWindow, context.Now, context.TimeZone) {
		return FactTimeWindow, MatchYes, true
	}
	return FactTimeWindow, MatchNo, true
}

func checkRisk(conditions PolicyConditions, risk Risk) (Fact, Match, bool) {
	if conditions.Risk == nil {
		return "", "", false
	}
	if *conditions.Risk == risk {
		return FactRisk, MatchYes, true
	}
	return FactRisk, MatchNo, true
}

func collectConditionResults(conditions PolicyConditions, context ActionContext, risk Risk) []factResult {
	var results []factResult
	add := func(fact Fact, result Match, ok bool) {
		if ok {
			results = append(results, factResult{fact, result})
		}
	}
	add(checkBranch(conditions, context))
	add(checkPaths(conditions, context))
	add(checkLabels(conditions, context))
	diffOK, diffVal := false, 0.0
	if context.DiffLines != nil {
		diffOK, diffVal = true, float64(*context.DiffLines)
	}
	add(checkComparison(FactDiffLines, conditions.DiffLines, diffOK, diffVal))
	filesOK, filesVal := false, 0.0
	if context.FilesChanged != nil {
		filesOK, filesVal = true, float64(*context.FilesChanged)
	}
	add(checkComparison(FactFilesChanged, conditions.FilesChanged, filesOK, filesVal))
	costOK, costVal := false, 0.0
	if context.CostUsd != nil {
		costOK, costVal = true, *context.CostUsd
	}
	add(checkComparison(FactCostUsd, conditions.CostUsd, costOK, costVal))
	provOK, provVal := false, ""
	if context.Provider != nil {
		provOK, provVal = true, *context.Provider
	}
	add(checkEqual(FactProvider, conditions.Provider, provOK, provVal))
	profOK, profVal := false, ""
	if context.Profile != nil {
		profOK, profVal = true, *context.Profile
	}
	add(checkEqual(FactProfile, conditions.Profile, profOK, profVal))
	add(checkTimeWindow(conditions, context))
	add(checkRisk(conditions, risk))
	return results
}
