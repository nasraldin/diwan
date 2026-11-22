package policy

import (
	"fmt"
	"time"
)

// Fact is a condition fact a rule can test.
type Fact string

const (
	FactBranch       Fact = "branch"
	FactPaths        Fact = "paths"
	FactLabels       Fact = "labels"
	FactDiffLines    Fact = "diffLines"
	FactFilesChanged Fact = "filesChanged"
	FactCostUsd      Fact = "costUsd"
	FactProvider     Fact = "provider"
	FactProfile      Fact = "profile"
	FactTimeWindow   Fact = "timeWindow"
	FactRisk         Fact = "risk"
)

// ConditionResult is whether a rule's conditions hold.
type ConditionResult struct {
	Match  Match
	Unsure []Fact
}

func minutes(clock string) int {
	h := int(clock[0]-'0')*10 + int(clock[1]-'0')
	m := int(clock[3]-'0')*10 + int(clock[4]-'0')
	return h*60 + m
}

func parseInstant(instant string) (time.Time, error) {
	if t, err := time.Parse(time.RFC3339Nano, instant); err == nil {
		return t, nil
	}
	return time.Parse(time.RFC3339, instant)
}

// LocalTime is ISO weekday (1 = Monday) and minutes since midnight of instant in timeZone.
func LocalTime(instant, timeZone string) (day, minute int, ok bool) {
	loc, err := time.LoadLocation(timeZone)
	if err != nil {
		return 0, 0, false
	}
	t, err := parseInstant(instant)
	if err != nil {
		return 0, 0, false
	}
	local := t.In(loc)
	wd := int(local.Weekday())
	if wd == 0 {
		wd = 7
	}
	return wd, local.Hour()*60 + local.Minute(), true
}

// LocalDate is the calendar date (YYYY-MM-DD) of instant in timeZone.
func LocalDate(instant, timeZone string) (string, bool) {
	loc, err := time.LoadLocation(timeZone)
	if err != nil {
		return "", false
	}
	t, err := parseInstant(instant)
	if err != nil {
		return "", false
	}
	local := t.In(loc)
	return fmt.Sprintf("%04d-%02d-%02d", local.Year(), int(local.Month()), local.Day()), true
}

// InTimeWindow whether instant falls in the weekly window, read in timeZone.
func InTimeWindow(window WeeklyWindow, instant, timeZone string) bool {
	day, minute, ok := LocalTime(instant, timeZone)
	if !ok {
		return false
	}
	start := minutes(window.Start)
	end := minutes(window.End)
	if start == end {
		return containsDay(window.Days, day)
	}
	if start < end {
		return containsDay(window.Days, day) && minute >= start && minute < end
	}
	previous := day - 1
	if previous == 0 {
		previous = 7
	}
	return (containsDay(window.Days, day) && minute >= start) ||
		(containsDay(window.Days, previous) && minute < end)
}

func containsDay(days []int, day int) bool {
	for _, d := range days {
		if d == day {
			return true
		}
	}
	return false
}

func knownBool[T any](ok bool, value T, test func(T) bool) Match {
	if !ok {
		return MatchUnknown
	}
	if test(value) {
		return MatchYes
	}
	return MatchNo
}

func matchPaths(globs []string, touched []string, unknown bool) Match {
	if unknown {
		return MatchUnknown
	}
	perPath := make([]Match, len(touched))
	for i, path := range touched {
		results := map[Match]bool{}
		for _, glob := range globs {
			results[PathMatches(glob, path)] = true
		}
		switch {
		case results[MatchYes]:
			perPath[i] = MatchYes
		case results[MatchUnknown]:
			perPath[i] = MatchUnknown
		default:
			perPath[i] = MatchNo
		}
	}
	// [].every(...) is true in JS, and the "no" check runs first → MatchNo for empty.
	all := func(v Match) bool {
		for _, r := range perPath {
			if r != v {
				return false
			}
		}
		return true
	}
	if all(MatchNo) {
		return MatchNo
	}
	if all(MatchYes) {
		return MatchYes
	}
	return MatchUnknown
}

type factResult struct {
	fact   Fact
	result Match
}

// EvaluateConditions evaluates every condition of a rule; all must hold.
func EvaluateConditions(conditions PolicyConditions, context ActionContext, risk Risk) ConditionResult {
	results := collectConditionResults(conditions, context, risk)
	for _, r := range results {
		if r.result == MatchNo {
			return ConditionResult{Match: MatchNo, Unsure: nil}
		}
	}
	var unsure []Fact
	for _, r := range results {
		if r.result == MatchUnknown {
			unsure = append(unsure, r.fact)
		}
	}
	if len(unsure) > 0 {
		return ConditionResult{Match: MatchUnknown, Unsure: unsure}
	}
	return ConditionResult{Match: MatchYes, Unsure: nil}
}
