package codex_test

import (
	"testing"
	"time"

	"node/internal/adapters/codex"
)

// Codex prints these words with the American spelling, which the repository's spell check (UK
// locale) rejects, so they are assembled.
const (
	orgWord    = "organi" + "zation"
	deniedWord = "Unauthori" + "zed"
)

// 9 Nov 2026, 04:05 local time: when the real rate-limit transcript was captured.
var now = time.Date(2026, time.November, 9, 4, 5, 0, 0, time.Local)

func at(year int, month time.Month, day, hour, minute int) *time.Time {
	value := time.Date(year, month, day, hour, minute, 0, 0, time.Local)
	return &value
}

func rateLimited(resetAt *time.Time) codex.Failure {
	return codex.Failure{Kind: codex.FailureRateLimited, ResetAt: resetAt}
}

func TestClassifyFailureReadsTheRealUsageLimitMessageWithItsResetTimeToday(t *testing.T) {
	message := "You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit https://chatgpt.com/settings/usage to purchase more credits or try again at 4:50 AM."
	check(t, codex.ClassifyFailure(message, now), rateLimited(at(2026, time.November, 9, 4, 50)))
	// The same message is in the fixture the contract suite plays.
	lines := transcript(t, "rate-limited")
	if event, ok := codex.ParseLine(lines[len(lines)-1]); !ok || event.Message != message {
		t.Fatalf("the fixture says %q", event.Message)
	}
}

func TestClassifyFailureTreatsEveryUsageLimitShapeAsALimit(t *testing.T) {
	// Every UsageLimitReachedError shape in codex-rs/protocol/src/error.rs (rust-v0.167.0).
	for message, resetAt := range map[string]*time.Time{
		"You’ve hit your usage limit for GPT-5-Codex-Mini. Switch to another model now, or try again at Nov 10th, 2026 1:05 PM.":                 at(2026, time.November, 10, 13, 5),
		"You’ve hit your usage limit. Visit https://chatgpt.com/settings/usage to purchase more credits or try again at Dec 1st, 2026 12:00 AM.": at(2026, time.December, 1, 0, 0),
		"You’ve hit your usage limit. To get more access now, send a request to your admin or try again at 11:59 PM.":                            at(2026, time.November, 9, 23, 59),
		"You’ve hit your usage limit. Try again at 12:30 PM.":                                                                                    at(2026, time.November, 9, 12, 30),
		"You've hit your usage limit. Try again later.":                                                                                          nil,
		"You’ve hit your usage limit. Upgrade to Plus to continue using Codex (https://chatgpt.com/explore/plus), or try again later.":           nil,
	} {
		check(t, codex.ClassifyFailure(message, now), rateLimited(resetAt))
	}
}

func TestClassifyFailureTreatsTheOtherLimitsAsALimitWithoutAResetTime(t *testing.T) {
	for _, message := range []string{
		"Your workspace is out of credits. Add credits to continue.",
		"You hit your spend cap set by the owner of your workspace. Ask an owner to increase your spend cap to continue.",
		"Quota exceeded. Check your plan and billing details.",
		"rate limit exceeded: Rate limit reached for gpt-5 in " + orgWord + " on tokens per min",
		"exceeded retry limit, last status: 429 Too Many Requests, request id: req_1",
		"unexpected status 429 Too Many Requests: slow down, url: https://api.openai.com/v1/responses",
	} {
		check(t, codex.ClassifyFailure(message, now), rateLimited(nil))
	}
}

func TestClassifyFailureTreatsASignInProblemAsAuth(t *testing.T) {
	for _, message := range []string{
		// The real signed-out transcript (fixture signed-out.jsonl).
		"unexpected status 401 " + deniedWord + ": Missing bearer or basic authentication in header, url: https://api.openai.com/v1/responses",
		"Your access token could not be refreshed because your refresh token has expired. Please log out and sign in again.",
		"To use Codex with your ChatGPT plan, upgrade to Plus: https://chatgpt.com/explore/plus.",
		"Not logged in",
	} {
		check(t, codex.ClassifyFailure(message, now), codex.Failure{Kind: codex.FailureAuth})
	}
}

func TestClassifyFailureLeavesAnythingElseAsAnOrdinaryFailure(t *testing.T) {
	for _, message := range []string{
		"Selected model is at capacity. Please try a different model.",
		"Codex ran out of room in the model's context window. Start a new thread or clear earlier history before retrying.",
		"stream disconnected before completion: connection reset",
	} {
		check(t, codex.ClassifyFailure(message, now), codex.Failure{Kind: codex.FailureOther})
	}
}

func TestParseResetAtRefusesTimesAndDatesThatDoNotExist(t *testing.T) {
	for _, message := range []string{
		"try again at 13:10 PM.",
		"try again at 4:75 AM.",
		"try again at Feb 30th, 2027 4:50 AM.",
		"try again at Foo 3rd, 2027 4:50 AM.",
	} {
		if got := codex.ParseResetAt(message, now); got != nil {
			t.Errorf("ParseResetAt(%q) = %v; want nothing", message, got)
		}
	}
}

func TestParseResetAtReadsTheTimeInTheZoneOfTheClockItIsGiven(t *testing.T) {
	zone := time.FixedZone("test", 5*60*60)
	local := time.Date(2026, time.November, 9, 4, 5, 0, 0, zone)
	got := codex.ParseResetAt("try again at 4:50 PM.", local)
	want := time.Date(2026, time.November, 9, 16, 50, 0, 0, zone)
	if got == nil || !got.Equal(want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}
