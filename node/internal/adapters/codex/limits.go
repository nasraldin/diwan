package codex

import (
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

// FailureKind is what a Codex failure message means for Moca Studio.
type FailureKind int

// The kinds of failure.
const (
	// FailureOther is any failure that is neither of the two below.
	FailureOther FailureKind = iota
	// FailureRateLimited: the account is out of usage for now. The run is cooled down and Moca Studio
	// falls back (docs/06 §6).
	FailureRateLimited
	// FailureAuth: Codex can't use the account (not signed in, sign-in expired, a plan without
	// Codex).
	FailureAuth
)

// Failure is the classification of one failure message.
type Failure struct {
	Kind FailureKind
	// ResetAt is when the limit lifts, for FailureRateLimited, when the message says.
	ResetAt *time.Time
}

// Codex CLI 0.167.0 has no machine-readable error code in `codex exec --json` (only a message),
// so these read the messages it prints, as written in `codex-rs/protocol/src/error.rs` and
// `codex-rs/login/src/auth/manager.rs` at `rust-v0.167.0`.
var (
	// usageLimit is the ordinary usage limit: “You’ve hit your usage limit. … try again at 4:50
	// AM.”
	usageLimit = regexp.MustCompile(`(?i)you[’']ve hit your usage limit`)

	// otherLimits come back by themselves or with the owner's action elsewhere.
	otherLimits = compileAll(
		`(?i)your workspace is out of credits`,
		`(?i)you hit your spend cap`,
		`(?i)^quota exceeded\b`,
		`(?i)\brate limit exceeded\b`,
		// `unexpected status 429 Too Many Requests: …` and `exceeded retry limit, last status:
		// 429 …`.
		`(?i)\bstatus:? 429\b`,
	)

	authFailures = compileAll(
		`(?i)\bstatus:? 401\b`,
		`(?i)\bnot logged in\b`,
		`(?i)your access token could not be refreshed`,
		`(?i)to use codex with your chatgpt plan, upgrade`,
	)

	// Codex prints the reset in its own local time: `4:50 AM` when it is today, or
	// `Nov 10th, 2026 4:50 AM` otherwise (`format_retry_timestamp`).
	resetSameDay  = regexp.MustCompile(`(?i)try again at (\d{1,2}):(\d{2}) ([AP]M)\b`)
	resetOtherDay = regexp.MustCompile(`(?i)try again at ([A-Z][a-z]{2}) (\d{1,2})(?:st|nd|rd|th), (\d{4}) (\d{1,2}):(\d{2}) ([AP]M)\b`)
)

var months = []string{"jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"}

func compileAll(patterns ...string) []*regexp.Regexp {
	compiled := make([]*regexp.Regexp, len(patterns))
	for i, pattern := range patterns {
		compiled[i] = regexp.MustCompile(pattern)
	}
	return compiled
}

func matchesAny(patterns []*regexp.Regexp, message string) bool {
	for _, pattern := range patterns {
		if pattern.MatchString(message) {
			return true
		}
	}
	return false
}

// hours24 is the 24-hour clock's hour for a 12-hour one.
func hours24(hour int, meridiem string) int {
	base := hour % 12
	if strings.EqualFold(meridiem, "PM") {
		return base + 12
	}
	return base
}

// ParseResetAt is the reset time in a usage-limit message, read in now's time zone (the agent
// gets the runner's `TZ`, so both agree). It is nil when the message gives no time (“try again
// later”) or the time is not a real one.
func ParseResetAt(message string, now time.Time) *time.Time {
	if other := resetOtherDay.FindStringSubmatch(message); other != nil {
		month := slices.Index(months, strings.ToLower(other[1]))
		if month < 0 {
			return nil
		}
		day, hour, minute := atoi(other[2]), atoi(other[4]), atoi(other[5])
		at := time.Date(atoi(other[3]), time.Month(month+1), day, hours24(hour, other[6]), minute, 0, 0, now.Location())
		// Rejects a date that rolled over (Feb 30th would become Mar 2nd).
		if at.Day() != day || hour > 12 || minute >= 60 {
			return nil
		}
		return &at
	}
	if same := resetSameDay.FindStringSubmatch(message); same != nil {
		hour, minute := atoi(same[1]), atoi(same[2])
		if hour > 12 || minute >= 60 {
			return nil
		}
		at := time.Date(now.Year(), now.Month(), now.Day(), hours24(hour, same[3]), minute, 0, 0, now.Location())
		return &at
	}
	return nil
}

// atoi is a number the patterns already limited to digits; one too long to fit is 0.
func atoi(digits string) int {
	n, _ := strconv.Atoi(digits)
	return n
}

// ClassifyFailure is what the message Codex ended a turn with means.
func ClassifyFailure(message string, now time.Time) Failure {
	if usageLimit.MatchString(message) {
		return Failure{Kind: FailureRateLimited, ResetAt: ParseResetAt(message, now)}
	}
	if matchesAny(otherLimits, message) {
		return Failure{Kind: FailureRateLimited}
	}
	if matchesAny(authFailures, message) {
		return Failure{Kind: FailureAuth}
	}
	return Failure{Kind: FailureOther}
}
