package runs

import (
	"fmt"
	"testing"
	"time"
)

// The cases are the ones in apps/server/src/runs/projection.test.ts, carried by name.

func TestSumsUsageInMicroDollarsSoManySmallCostsAddUpExactly(t *testing.T) {
	progress := baseProgress()
	for seq := range 10 {
		progress = Apply(progress, usageEvent(int64(seq), 1, 0, 0, 0.1, true))
	}
	if progress.CostMicroUSD != 1_000_000 || progress.InputTokens != 10 || !progress.UsageExact {
		t.Fatalf("usage = %+v", progress)
	}
}

func TestStopsASumAt2To53Minus1AndSaysSoInsteadOfLosingPrecisionSilently(t *testing.T) {
	near := baseProgress()
	near.InputTokens = MaxSafeInteger - 10
	near.CostMicroUSD = MaxSafeInteger - 5
	next := Apply(near, usageEvent(0, 1_000_000_000, 3, 0, 100_000, true))
	if next.InputTokens != MaxSafeInteger || next.OutputTokens != 3 || next.CostMicroUSD != MaxSafeInteger || !next.UsageCapped {
		t.Fatalf("capped = %+v", next)
	}
	fits := Apply(baseProgress(), usageEvent(0, 1_000_000_000, 0, 0, 1, true))
	if fits.UsageCapped {
		t.Fatal("a sum that fits was capped")
	}
}

func TestMarksARunsCostUnknownWhenAnyOfItsUsageHasNoPrice(t *testing.T) {
	priced := Apply(baseProgress(), usageEvent(0, 5, 1, 0, 0.2, false))
	if priced.CostUnpriced {
		t.Fatal("a priced event was unpriced")
	}
	unpriced := Apply(priced, &Event{Seq: 1, At: at(1), Type: "usage", InputTokens: 7, OutputTokens: 2, CacheTokens: 9, Exact: false})
	if unpriced.InputTokens != 12 || unpriced.OutputTokens != 3 || unpriced.CacheTokens != 9 ||
		unpriced.CostMicroUSD != 200_000 || !unpriced.CostUnpriced || unpriced.UsageExact {
		t.Fatalf("unpriced = %+v", unpriced)
	}
}

func TestFollowsARunFromStartToFinish(t *testing.T) {
	steps := []*Event{
		{Seq: 0, At: at(0), Type: "started"},
		{Seq: 1, At: at(1), Type: "question"},
		{Seq: 2, At: at(2), Type: "activity", Summary: "Writing tests"},
		usageEvent(3, 1, 2, 3, 0.1, false),
		{Seq: 4, At: at(4), Type: "rate_limited"},
		{Seq: 5, At: at(5), Type: "finished", Outcome: "failed"},
	}
	progress := baseProgress()
	var states []string
	for _, event := range steps {
		progress = Apply(progress, event)
		states = append(states, progress.State)
	}
	want := []string{"running", "waiting", "running", "running", "rate_limited", "failed"}
	for i, state := range want {
		if states[i] != state {
			t.Fatalf("states = %v", states)
		}
	}
	if progress.Activity != "Writing tests" || progress.CostMicroUSD != 100_000 || progress.UsageExact || progress.LastEventSeq != 5 {
		t.Fatalf("last = %+v", progress)
	}
	if progress.StartedAt.UTC().Format(time.RFC3339) != "2026-11-09T10:00:00Z" {
		t.Fatalf("started %s", progress.StartedAt)
	}
	if progress.EndedAt.UTC().Format("2006-01-02T15:04:05.000Z") != "2026-11-09T10:00:05.000Z" {
		t.Fatalf("ended %s", progress.EndedAt)
	}
}

func TestIgnoresReplaysAndKeepsAPausedOrEndedRunAsItIs(t *testing.T) {
	started := Apply(baseProgress(), &Event{Seq: 0, At: at(0), Type: "started"})
	if again := Apply(started, &Event{Seq: 0, At: at(0), Type: "activity", Summary: "again"}); again != started {
		t.Fatal("a replay changed the progress")
	}
	paused := *started
	paused.State = "paused"
	if Apply(&paused, &Event{Seq: 1, At: at(1), Type: "activity", Summary: "x"}).State != "paused" {
		t.Fatal("activity moved a paused run")
	}
	ended := *started
	ended.State = "cancelled"
	after := Apply(&ended, &Event{Seq: 1, At: at(1), Type: "checkpoint", SHA: "abc1234"})
	if after.State != "cancelled" || after.CheckpointSHA != "abc1234" {
		t.Fatalf("checkpoint on an ended run = %+v", after)
	}
	if Apply(&ended, &Event{Seq: 2, At: at(2), Type: "finished", Outcome: "succeeded"}).State != "cancelled" {
		t.Fatal("finished moved an ended run")
	}
}

func TestPausesARunItsMachinePausedByItselfWithTheReasonAndMarksTheMachineDone(t *testing.T) {
	running := Apply(baseProgress(), &Event{Seq: 0, At: at(0), Type: "activity", Summary: "Writing tests"})
	paused := Apply(running, &Event{Seq: 1, At: at(1), Type: "paused", Reason: "runner_stopping"})
	if paused.State != "paused" || paused.PauseReason != "runner_stopping" || !paused.MachineDone {
		t.Fatalf("paused = %+v", paused)
	}
}

func TestKeepsTheOwnersPauseReasonWhenTheMachinesPausedEventArrives(t *testing.T) {
	owner := baseProgress()
	owner.State = "paused"
	owner.PauseReason = "requested"
	next := Apply(owner, &Event{Seq: 0, At: at(0), Type: "paused", Reason: "requested"})
	if next.State != "paused" || next.PauseReason != "requested" || !next.MachineDone {
		t.Fatalf("owner pause = %+v", next)
	}
}

func TestPausesARateLimitedRunWithTheReasonSoItCanBeResumed(t *testing.T) {
	limited := Apply(baseProgress(), &Event{Seq: 0, At: at(0), Type: "rate_limited"})
	paused := Apply(limited, &Event{Seq: 1, At: at(1), Type: "paused", Reason: "rate_limited"})
	if paused.State != "paused" || paused.PauseReason != "rate_limited" || !paused.MachineDone {
		t.Fatalf("rate limited = %+v", paused)
	}
}

func TestAQuestionOrLimitReplayedAfterAPauseDoesNotMoveTheRunBack(t *testing.T) {
	for _, reason := range []string{"requested", "machine_lost"} {
		next := baseProgress()
		next.State = "paused"
		next.PauseReason = reason
		for i, event := range []*Event{
			{Seq: 0, At: at(0), Type: "question"},
			{Seq: 1, At: at(1), Type: "rate_limited"},
			{Seq: 2, At: at(2), Type: "activity", Summary: "Still writing"},
		} {
			next = Apply(next, event)
			if next.State != "paused" || next.PauseReason != reason {
				t.Fatalf("replay %d of %s moved the run to %+v", i, reason, next)
			}
		}
	}
}

func TestMarksTheMachineDoneOnFinishedEvenForARunTheServerAlreadyEnded(t *testing.T) {
	cancelled := baseProgress()
	cancelled.State = "cancelled"
	next := Apply(cancelled, &Event{Seq: 0, At: at(0), Type: "finished", Outcome: "failed"})
	if next.State != "cancelled" || !next.MachineDone {
		t.Fatalf("finished on cancelled = %+v", next)
	}
}

func TestReadsAnOlderRunnersCodexUsageCost0NotExactAsUnpricedNever000(t *testing.T) {
	event := usageEvent(0, 900, 40, 300, 0, false)
	read := UnpricedLegacyUsage("codex", event)
	if read == event || read.CostUSDSet {
		t.Fatal("legacy Codex usage was left priced at zero")
	}
	next := Apply(baseProgress(), read)
	if !next.CostUnpriced || next.CostMicroUSD != 0 {
		t.Fatalf("legacy = %+v", next)
	}
}

func TestLeavesEveryOtherUsageAsItCame(t *testing.T) {
	priced := usageEvent(0, 1, 0, 0, 0.2, false)
	exactZero := usageEvent(0, 1, 0, 0, 0, true)
	otherAdapter := usageEvent(0, 1, 0, 0, 0, false)
	alreadyNull := &Event{Seq: 0, At: at(0), Type: "usage", Exact: false}
	activity := &Event{Seq: 1, At: at(1), Type: "activity", Summary: "Reading"}
	if UnpricedLegacyUsage("codex", priced) != priced || UnpricedLegacyUsage("codex", exactZero) != exactZero ||
		UnpricedLegacyUsage("claude-code", otherAdapter) != otherAdapter || UnpricedLegacyUsage("codex", alreadyNull) != alreadyNull ||
		UnpricedLegacyUsage("codex", activity) != activity {
		t.Fatal("usage that is not the legacy Codex shape was rewritten")
	}
}

func TestSlugifyKeepsAFolderSafeSlug(t *testing.T) {
	if got := Slugify("Refund Rules", "run"); got != "refund-rules" {
		t.Fatalf("slug = %q", got)
	}
	if got := Slugify("!!!", "folder"); got != "folder" {
		t.Fatalf("fallback = %q", got)
	}
}

func baseProgress() *Progress {
	return &Progress{State: "starting", UsageExact: true, LastEventSeq: -1}
}

func at(seq int) time.Time {
	parsed, _ := time.Parse(time.RFC3339, fmt.Sprintf("2026-11-09T10:00:0%dZ", seq))
	return parsed
}

func usageEvent(seq, in, out, cache int64, usd float64, exact bool) *Event {
	return &Event{
		Seq: seq, At: at(int(seq)), Type: "usage", InputTokens: in, OutputTokens: out, CacheTokens: cache,
		CostUSD: usd, CostUSDSet: true, Exact: exact,
	}
}
