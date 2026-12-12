package api

import (
	"context"
	"encoding/json"
	"math"
	"strconv"
	"testing"
	"time"

	"node/internal/schema"

	ownerv1 "node/internal/gen/app/owner/v1"
	usagev1 "node/internal/gen/app/usage/v1"
)

// The cases of apps/server/src/routes/usage.test.ts (DIW-114), carried by name. The TypeScript
// cases make usage by running a machine whose run events the server stores; capturing them is
// the runs' work (DIW-965), so here the records are written as that capture writes them, one row
// per usage event (usage_records, keyed by run and sequence), and the cases check what the
// Usage view makes of them.

// usageFixture is an owner in Dubai, a machine with Claude Code and Codex signed in (each a
// localCli account), and runs on it.
type usageFixture struct {
	*homeNode
	ctx           context.Context
	claude, codex string
	runner        string
	runs          int
}

func newUsageFixture(t *testing.T, now string) *usageFixture {
	t.Helper()
	at, err := time.Parse(time.RFC3339, now)
	if err != nil {
		t.Fatal(err)
	}
	n := newHomeNode(t, at)
	f := &usageFixture{homeNode: n, ctx: as(t.Context(), n.signUpOwner(t).GetTokens().GetAccessToken())}
	f.runner = f.insertID(t, `INSERT INTO runners (id, name, os, public_key, home_folder) VALUES (gen_random_uuid(), 'Mac', 'macos', 'key', '/Users/layla') RETURNING id::text`)
	f.claude = f.insertID(t, `INSERT INTO provider_accounts (id, provider, kind, label, state, secret_ref, runner_id, tool)
		VALUES (gen_random_uuid(), 'claude', 'localCli', 'Claude Code', 'active', 'local', $1, 'claude') RETURNING id::text`, f.runner)
	f.codex = f.insertID(t, `INSERT INTO provider_accounts (id, provider, kind, label, state, secret_ref, runner_id, tool)
		VALUES (gen_random_uuid(), 'codex', 'localCli', 'Codex', 'active', 'local', $1, 'codex') RETURNING id::text`, f.runner)
	return f
}

func (f *usageFixture) insertID(t *testing.T, sql string, args ...any) string {
	t.Helper()
	var id string
	if err := f.pool.QueryRow(t.Context(), sql, args...).Scan(&id); err != nil {
		t.Fatal(err)
	}
	return id
}

// start makes a running run on an account.
func (f *usageFixture) start(t *testing.T, account, title string) string {
	t.Helper()
	f.runs++
	return f.insertID(t, `INSERT INTO runs (id, runner_id, provider_account_id, adapter, task_key, title, slug, workspace, project, branch, prompt, stage, state, activity)
		VALUES (gen_random_uuid(), $1, $2, 'claude-code', 'DIW-'||$3::text, $4, 'slug', 'Home', 'Ajrly', 'main', 'Work on it.', 'implement', 'running', 'working')
		RETURNING id::text`, f.runner, account, strconv.Itoa(f.runs), title)
}

type usageSample struct {
	input, output, cached int64
	costMicroUSD          *int64
	exact                 bool
}

// record is one usage event as the capture stores it; a replayed event (same run and sequence)
// is stored once.
func (f *usageFixture) record(t *testing.T, run, account string, seq int, at string, sample usageSample) {
	t.Helper()
	if _, err := f.pool.Exec(t.Context(), `INSERT INTO usage_records (run_id, seq, provider_account_id, at, input_tokens, output_tokens, cache_tokens, cost_micro_usd, exact)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (run_id, seq) DO NOTHING`, run, seq, account, at, sample.input, sample.output, sample.cached, sample.costMicroUSD, sample.exact); err != nil {
		t.Fatal(err)
	}
}

func (f *usageFixture) summary(t *testing.T) *usagev1.UsageSummary {
	t.Helper()
	res, err := f.usage.GetUsage(f.ctx, &usagev1.GetUsageRequest{})
	if err != nil {
		t.Fatal(err)
	}
	return res.GetSummary()
}

func accountIn(s *usagev1.UsageSummary, id string) *usagev1.UsageAccount {
	for _, a := range s.GetAccounts() {
		if a.GetAccount().GetId() == id {
			return a
		}
	}
	return nil
}

func micro(v int64) *int64 { return &v }

func sameTotals(t *testing.T, what string, got *usagev1.UsageTotals, want *usagev1.UsageTotals) {
	t.Helper()
	if got.GetInputTokens() != want.GetInputTokens() || got.GetOutputTokens() != want.GetOutputTokens() ||
		got.GetCacheTokens() != want.GetCacheTokens() || got.GetExactCostUsd() != want.GetExactCostUsd() ||
		got.GetEstimatedCostUsd() != want.GetEstimatedCostUsd() || got.GetUnpricedTokens() != want.GetUnpricedTokens() || got.GetCapped() != want.GetCapped() {
		t.Fatalf("%s: %v, want %v", what, got, want)
	}
}

func TestUsageCaptureAndTheUsageView(t *testing.T) {
	t.Run("counts today in the owner's time zone, by account, from each usage event's time", usageCaptureAndTheUsageViewCase1)
	t.Run("rolls over at the owner's midnight", usageCaptureAndTheUsageViewCase2)
	t.Run("keeps a subscription's cost as an estimate, Codex's tokens unpriced, and never counts a replay twice", usageCaptureAndTheUsageViewCase3)
	t.Run("shows the latest limit, counts limit events, and estimates what is left of a learned limit", usageCaptureAndTheUsageViewCase4)
	t.Run("sums past int64 and past 2^53 − 1 without failing or rounding silently (DIW-114 security review)", usageCaptureAndTheUsageViewCase5)
	t.Run("is empty but complete on a day with no usage, and needs a signed-in owner", usageCaptureAndTheUsageViewCase6)
}

func usageCaptureAndTheUsageViewCase1(t *testing.T) {
	f := newUsageFixture(t, "2026-11-10T10:00:00Z")
	run := f.start(t, f.claude, "Refund rules for partial cancellations")
	// 23:59:59 on 9 November in Dubai: yesterday.
	f.record(t, run, f.claude, 1, "2026-11-09T19:59:59Z", usageSample{5_000, 100, 0, micro(1_000_000), true})
	// 00:00 on 10 November in Dubai: today.
	f.record(t, run, f.claude, 2, "2026-11-09T20:00:00Z", usageSample{1_200, 340, 60, micro(420_000), true})
	f.record(t, run, f.claude, 3, "2026-11-10T09:00:00Z", usageSample{800, 60, 0, micro(100_000), true})
	s := f.summary(t)
	if s.GetPeriod() != "today" || s.GetFrom() != "2026-11-09T20:00:00.000Z" || s.GetTo() != "2026-11-10T20:00:00.000Z" ||
		s.GetTimeZone() != "Asia/Dubai" || s.GetAsOf() != "2026-11-10T10:00:00.000Z" || s.GetRunCount() != 1 {
		t.Fatalf("%v", s)
	}
	// Micro-dollar sums: 0.42 + 0.1 is exactly 0.52.
	want := &usagev1.UsageTotals{InputTokens: 2_000, OutputTokens: 400, CacheTokens: 60, ExactCostUsd: 0.52}
	sameTotals(t, "totals", s.GetTotals(), want)
	claude := accountIn(s, f.claude)
	if claude.GetBilling() != "api" || claude.GetRunCount() != 1 || claude.GetLimitEvents() != 0 || claude.GetLastLimit() != nil || claude.GetRemaining() != nil {
		t.Fatalf("claude %v", claude)
	}
	sameTotals(t, "claude", claude.GetUsage(), want)
	// An account with no usage today is listed with zeros, its billing not known yet.
	codex := accountIn(s, f.codex)
	if codex.GetBilling() != "unknown" || codex.GetRunCount() != 0 || codex.GetUsage().GetInputTokens() != 0 {
		t.Fatalf("codex %v", codex)
	}
	if len(s.GetRuns()) != 1 || s.GetRuns()[0].GetRunId() != run || s.GetRuns()[0].GetTitle() != "Refund rules for partial cancellations" ||
		s.GetRuns()[0].GetAdapter() != "claude-code" || s.GetRuns()[0].GetProviderAccountId() != f.claude || s.GetRuns()[0].GetState() != "running" {
		t.Fatalf("runs %v", s.GetRuns())
	}
	sameTotals(t, "run", s.GetRuns()[0].GetUsage(), want)
}

func usageCaptureAndTheUsageViewCase2(t *testing.T) {
	// 23:55 in Dubai.
	f := newUsageFixture(t, "2026-11-10T19:55:00Z")
	run := f.start(t, f.claude, "Receipts")
	f.record(t, run, f.claude, 0, "2026-11-10T19:50:00Z", usageSample{100, 10, 0, micro(50_000), true})
	if got := f.summary(t).GetTotals().GetExactCostUsd(); got != 0.05 {
		t.Fatalf("%v", got)
	}
	f.clock.Advance(6 * time.Minute) // 00:01 in Dubai: a new day
	tomorrow := f.summary(t)
	if tomorrow.GetFrom() != "2026-11-10T20:00:00.000Z" || tomorrow.GetTotals().GetExactCostUsd() != 0 ||
		len(tomorrow.GetRuns()) != 0 || tomorrow.GetRunCount() != 0 {
		t.Fatalf("%v", tomorrow)
	}
}

func usageCaptureAndTheUsageViewCase3(t *testing.T) {
	f := newUsageFixture(t, "2026-11-10T10:00:00Z")
	claudeRun := f.start(t, f.claude, "Subscription work")
	codexRun := f.start(t, f.codex, "Codex work")
	f.record(t, claudeRun, f.claude, 0, "2026-11-10T08:00:00Z", usageSample{1_000, 200, 0, micro(300_000), false})
	f.record(t, claudeRun, f.claude, 0, "2026-11-10T08:00:00Z", usageSample{1_000, 200, 0, micro(300_000), false}) // replayed after a reconnect
	f.record(t, codexRun, f.codex, 0, "2026-11-10T08:30:00Z", usageSample{900, 40, 300, nil, false})
	s := f.summary(t)
	sameTotals(t, "totals", s.GetTotals(), &usagev1.UsageTotals{InputTokens: 1_900, OutputTokens: 240, CacheTokens: 300, EstimatedCostUsd: 0.3, UnpricedTokens: 1_240})
	claude := accountIn(s, f.claude)
	if claude.GetBilling() != "subscription" || claude.GetUsage().GetEstimatedCostUsd() != 0.3 || claude.GetUsage().GetExactCostUsd() != 0 || claude.GetRemaining() != nil {
		t.Fatalf("claude %v", claude)
	}
	codex := accountIn(s, f.codex)
	if codex.GetBilling() != "subscription" || codex.GetUsage().GetUnpricedTokens() != 1_240 || codex.GetUsage().GetExactCostUsd() != 0 || codex.GetUsage().GetEstimatedCostUsd() != 0 {
		t.Fatalf("codex %v", codex)
	}
	// The runs that cost the most first; unpriced ones after, by tokens.
	if len(s.GetRuns()) != 2 || s.GetRuns()[0].GetRunId() != claudeRun || s.GetRuns()[1].GetRunId() != codexRun {
		t.Fatalf("runs %v", s.GetRuns())
	}
}

func usageCaptureAndTheUsageViewCase4(t *testing.T) {
	f := newUsageFixture(t, "2026-11-10T10:00:00Z")
	run := f.start(t, f.claude, "Limited work")
	f.record(t, run, f.claude, 0, "2026-11-10T07:00:00Z", usageSample{300_000, 100_000, 20_000, micro(2_000_000), false})
	if _, err := f.pool.Exec(t.Context(), `INSERT INTO limit_events (run_id, seq, provider_account_id, at, reset_at) VALUES ($1, 1, $2, '2026-11-10T09:10:00Z', '2026-11-10T11:00:00Z')`, run, f.claude); err != nil {
		t.Fatal(err)
	}
	claude := accountIn(f.summary(t), f.claude)
	if claude.GetBilling() != "subscription" || claude.GetLimitEvents() != 1 || claude.GetRemaining() != nil ||
		claude.GetLastLimit().GetAt() != "2026-11-10T09:10:00.000Z" || claude.GetLastLimit().GetResetAt() != "2026-11-10T11:00:00.000Z" {
		t.Fatalf("%v", claude)
	}
	// A learned limit (DIW-213 learns them): 1M tokens per 5 hours, 420k used since 05:00 UTC.
	if _, err := f.pool.Exec(t.Context(), `UPDATE provider_accounts SET limits = $1 WHERE id = $2`,
		`[{"window":"5h","limit":1000000,"unit":"tokens","confidence":0.6}]`, f.claude); err != nil {
		t.Fatal(err)
	}
	r := accountIn(f.summary(t), f.claude).GetRemaining()
	if r.GetWindow() != "5h" || r.GetLimit() != 1_000_000 || r.GetUnit() != "tokens" || r.GetConfidence() != 0.6 || math.Abs(r.GetFractionLeft()-0.58) > 1e-10 {
		t.Fatalf("%v", r)
	}
}

func usageCaptureAndTheUsageViewCase5(t *testing.T) {
	f := newUsageFixture(t, "2026-11-10T10:00:00Z")
	run := f.start(t, f.claude, "Huge usage")
	f.record(t, run, f.claude, 0, "2026-11-10T08:00:00Z", usageSample{1, 1, 1, micro(10_000), true})
	// Rows the contract would never let in, written straight to the table: the sums must
	// still come back (numeric, not int64) and say they are capped.
	const maxInt64 = math.MaxInt64
	for seq := 1; seq <= 3; seq++ {
		f.record(t, run, f.claude, 100+seq, "2026-11-10T08:00:00Z", usageSample{maxInt64, maxInt64, maxInt64, micro(maxInt64), true})
	}
	s := f.summary(t)
	if s.GetTotals().GetInputTokens() != 1<<53-1 || s.GetTotals().GetExactCostUsd() != (1<<53-1)/1_000_000.0 || !s.GetTotals().GetCapped() {
		t.Fatalf("%v", s.GetTotals())
	}
	if !accountIn(s, f.claude).GetUsage().GetCapped() || !s.GetRuns()[0].GetUsage().GetCapped() {
		t.Fatalf("%v", s)
	}
	// Just past 2^53 − 1 but well inside int64: capped too, not rounded.
	g := newUsageFixture(t, "2026-11-10T10:00:00Z")
	small := g.start(t, g.claude, "Past 2^53")
	g.record(t, small, g.claude, 0, "2026-11-10T08:00:00Z", usageSample{1, 0, 0, nil, false})
	g.record(t, small, g.claude, 1, "2026-11-10T08:00:00Z", usageSample{1<<53 - 1, 0, 0, nil, false})
	totals := g.summary(t).GetTotals()
	if totals.GetInputTokens() != 1<<53-1 || totals.GetUnpricedTokens() != 1<<53-1 || !totals.GetCapped() {
		t.Fatalf("%v", totals)
	}
}

func usageCaptureAndTheUsageViewCase6(t *testing.T) {
	f := newUsageFixture(t, "2026-11-10T10:00:00Z")
	s := f.summary(t)
	sameTotals(t, "totals", s.GetTotals(), &usagev1.UsageTotals{})
	if len(s.GetRuns()) != 0 || len(s.GetAccounts()) < 2 {
		t.Fatalf("%v", s)
	}
	// Zod's UsageAccount requires lastLimit and remaining as null when unset (DIW-975 desktop).
	raw, err := schema.MarshalJSON(s)
	if err != nil {
		t.Fatal(err)
	}
	var body map[string]any
	if err := json.Unmarshal(raw, &body); err != nil {
		t.Fatal(err)
	}
	for i, item := range body["accounts"].([]any) {
		acc := item.(map[string]any)
		if v, ok := acc["lastLimit"]; !ok || v != nil {
			t.Fatalf("accounts[%d].lastLimit = %v, want null", i, v)
		}
		if v, ok := acc["remaining"]; !ok || v != nil {
			t.Fatalf("accounts[%d].remaining = %v, want null", i, v)
		}
	}
	if _, err := f.usage.GetUsage(t.Context(), &usagev1.GetUsageRequest{}); codeOf(err) != CodeUnauthorized {
		t.Fatalf("anonymous: %v", err)
	}
	week := "week"
	if _, err := f.usage.GetUsage(f.ctx, &usagev1.GetUsageRequest{Period: &week}); codeOf(err) != CodeBadRequest {
		t.Fatalf("a week: %v", err)
	}
}

func TestUsageRunRankingKeepsAllRunsInTheTotals(t *testing.T) {
	f := newUsageFixture(t, "2026-11-10T10:00:00Z")
	const totalRuns = 22
	var ids [totalRuns]string
	for i := range ids {
		ids[i] = f.start(t, f.claude, "Ranked run")
		// Insert least expensive first and give the cheapest run the most tokens.
		f.record(t, ids[i], f.claude, 1, "2026-11-10T08:00:00Z",
			usageSample{int64(totalRuns - i), 0, 0, micro(int64(i+1) * 1_000_000), i%2 == 0})
	}
	summary := f.summary(t)
	if summary.GetRunCount() != totalRuns || len(summary.GetRuns()) != 20 {
		t.Fatalf("run count %d with %d ranked rows", summary.GetRunCount(), len(summary.GetRuns()))
	}
	for rank, run := range summary.GetRuns() {
		if run.GetRunId() != ids[totalRuns-1-rank] {
			t.Fatalf("rank %d: got run %s, want %s", rank, run.GetRunId(), ids[totalRuns-1-rank])
		}
	}
	want := &usagev1.UsageTotals{InputTokens: 253, ExactCostUsd: 121, EstimatedCostUsd: 132}
	sameTotals(t, "all runs", summary.GetTotals(), want)
	account := accountIn(summary, f.claude)
	if account.GetRunCount() != totalRuns {
		t.Fatalf("account counts %d runs", account.GetRunCount())
	}
	sameTotals(t, "all runs in the account", account.GetUsage(), want)
}

func TestUsageRecoversAfterRepairedStoredLimits(t *testing.T) {
	f := newUsageFixture(t, "2026-11-10T10:00:00Z")
	run := f.start(t, f.claude, "Subscription work")
	f.record(t, run, f.claude, 1, "2026-11-10T09:00:00Z", usageSample{300, 0, 0, nil, false})

	for _, window := range []string{"0h", "106752d", "5w"} {
		if _, err := f.pool.Exec(t.Context(), `UPDATE provider_accounts
			SET limits = jsonb_build_array(jsonb_build_object('window', $1::text, 'limit', 1000, 'unit', 'tokens', 'confidence', 0.7))
			WHERE id = $2`, window, f.claude); err != nil {
			t.Fatal(err)
		}
		if partial, err := f.usage.GetUsage(f.ctx, &usagev1.GetUsageRequest{}); err == nil || partial != nil {
			t.Fatalf("window %q returned a partial summary: %v (error %v)", window, partial, err)
		}
	}
	if _, err := f.pool.Exec(t.Context(), `UPDATE provider_accounts SET limits = '[{"window":"5h","limit":1000,"unit":"tokens","confidence":0.7}]' WHERE id = $1`, f.claude); err != nil {
		t.Fatal(err)
	}
	remaining := accountIn(f.summary(t), f.claude).GetRemaining()
	if remaining.GetWindow() != "5h" || remaining.GetLimit() != 1_000 || math.Abs(remaining.GetFractionLeft()-0.7) > 1e-10 {
		t.Fatalf("repaired limit returned %v", remaining)
	}
}

func TestUsageAppliesBothLearnedLimitsToTheSameRollingWindow(t *testing.T) {
	f := newUsageFixture(t, "2026-11-10T00:00:00Z")
	run := f.start(t, f.claude, "Subscription work across midnight")
	otherRun := f.start(t, f.codex, "Work on another account")

	// The five-hour window starts at 19:00 UTC. The Dubai calendar day starts at 20:00 UTC.
	f.record(t, run, f.claude, 1, "2026-11-09T19:00:00Z", usageSample{900, 0, 0, micro(9_000_000), false})
	f.record(t, run, f.claude, 2, "2026-11-09T19:30:00Z", usageSample{100, 0, 0, micro(3_000_000), false})
	f.record(t, run, f.claude, 3, "2026-11-10T00:00:00Z", usageSample{200, 50, 50, micro(5_000_000), false})
	f.record(t, otherRun, f.codex, 1, "2026-11-09T23:00:00Z", usageSample{900, 0, 0, micro(9_000_000), true})

	limits := `[{"window":"5h","limit":1000,"unit":"tokens","confidence":0.6},
		{"window":"5h","limit":10,"unit":"usd","confidence":0.8}]`
	if _, err := f.pool.Exec(t.Context(), `UPDATE provider_accounts SET limits = $1 WHERE id = $2`, limits, f.claude); err != nil {
		t.Fatal(err)
	}

	account := accountIn(f.summary(t), f.claude)
	sameTotals(t, "subscription usage today", account.GetUsage(), &usagev1.UsageTotals{
		InputTokens: 200, OutputTokens: 50, CacheTokens: 50, EstimatedCostUsd: 5,
	})
	remaining := account.GetRemaining()
	if remaining.GetWindow() != "5h" || remaining.GetUnit() != "usd" || remaining.GetLimit() != 10 ||
		remaining.GetConfidence() != 0.8 || math.Abs(remaining.GetFractionLeft()-0.2) > 1e-10 {
		t.Fatalf("the tighter cost limit should use $8 from the rolling window, got %v", remaining)
	}
}

func TestUsageFollowsTheOwnersChangedTimeZone(t *testing.T) {
	f := newUsageFixture(t, "2026-11-10T03:00:00Z")
	run := f.start(t, f.claude, "Work across the owner's midnight")
	f.record(t, run, f.claude, 1, "2026-11-09T19:00:00Z", usageSample{300, 0, 0, micro(300_000), true})
	f.record(t, run, f.claude, 2, "2026-11-09T22:00:00Z", usageSample{400, 0, 0, micro(400_000), true})

	for _, c := range []struct {
		zone, from string
		tokens     float64
		cost       float64
	}{
		{"Asia/Dubai", "2026-11-09T20:00:00.000Z", 400, 0.4},
		{"America/Los_Angeles", "2026-11-09T08:00:00.000Z", 700, 0.7},
		{"Asia/Dubai", "2026-11-09T20:00:00.000Z", 400, 0.4},
	} {
		if _, err := f.owner.UpdateOwner(f.ctx, &ownerv1.UpdateOwnerRequest{Timezone: &c.zone}); err != nil {
			t.Fatalf("set time zone %s: %v", c.zone, err)
		}
		summary := f.summary(t)
		if summary.GetTimeZone() != c.zone || summary.GetFrom() != c.from || summary.GetRunCount() != 1 {
			t.Fatalf("unexpected date range or run count for %s: %v", c.zone, summary)
		}
		want := &usagev1.UsageTotals{InputTokens: c.tokens, ExactCostUsd: c.cost}
		sameTotals(t, c.zone, summary.GetTotals(), want)
		sameTotals(t, c.zone+" by account", accountIn(summary, f.claude).GetUsage(), want)
	}
}

func TestUsageKeepsOneSnapshotAcrossAConcurrentOwnerUpdate(t *testing.T) {
	f := newUsageFixture(t, "2026-11-10T02:00:00Z")
	run := f.start(t, f.claude, "Usage across a changed time zone")
	f.record(t, run, f.claude, 1, "2026-11-09T18:00:00Z", usageSample{100, 0, 0, nil, false})
	f.record(t, run, f.claude, 2, "2026-11-10T00:00:00Z", usageSample{200, 0, 0, nil, false})

	ctx, cancel := context.WithTimeout(f.ctx, 20*time.Second)
	defer cancel()
	writer, err := f.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = writer.Rollback(t.Context()) }()
	if _, err := writer.Exec(ctx, "LOCK TABLE provider_accounts IN ACCESS EXCLUSIVE MODE"); err != nil {
		t.Fatal(err)
	}
	var pid int32
	if err := writer.QueryRow(ctx, "SELECT pg_backend_pid()").Scan(&pid); err != nil {
		t.Fatal(err)
	}

	type result struct {
		response *usagev1.GetUsageResponse
		err      error
	}
	done := make(chan result, 1)
	go func() {
		res, err := f.usage.GetUsage(ctx, &usagev1.GetUsageRequest{})
		done <- result{res, err}
	}()
	waitFor(t, func() bool {
		var blocked bool
		err := f.pool.QueryRow(ctx, `SELECT EXISTS (
			SELECT 1 FROM pg_stat_activity WHERE $1::int = ANY(pg_blocking_pids(pid))
		)`, pid).Scan(&blocked)
		return err == nil && blocked
	}, "the summary did not reach provider accounts after reading the owner")

	if _, err := writer.Exec(ctx, "UPDATE owner SET timezone = 'Asia/Tokyo' WHERE id = 1"); err != nil {
		t.Fatal(err)
	}
	if _, err := writer.Exec(ctx, `INSERT INTO usage_records
		(run_id, seq, provider_account_id, at, input_tokens, output_tokens, cache_tokens, exact)
		VALUES ($1, 3, $2, '2026-11-10T01:00:00Z', 300, 0, 0, false)`, run, f.claude); err != nil {
		t.Fatal(err)
	}
	if err := writer.Commit(ctx); err != nil {
		t.Fatal(err)
	}

	select {
	case outcome := <-done:
		if outcome.err != nil {
			t.Fatal(outcome.err)
		}
		snapshot := outcome.response.GetSummary()
		if snapshot.GetTimeZone() != "Asia/Dubai" || snapshot.GetTotals().GetInputTokens() != 200 {
			t.Fatalf("expected the old zone and its own usage snapshot, got %v", snapshot)
		}
	case <-ctx.Done():
		t.Fatal("the original request did not finish after PostgreSQL released the lock")
	}

	latest := f.summary(t)
	if latest.GetTimeZone() != "Asia/Tokyo" || latest.GetTotals().GetInputTokens() != 600 {
		t.Fatalf("the next request did not see both committed changes: %v", latest)
	}
}
