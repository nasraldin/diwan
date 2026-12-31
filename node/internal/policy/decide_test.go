package policy

import (
	"encoding/json"
	"testing"
)

var catalogTable = map[string]struct {
	mode   AutonomyMode
	locked bool
	risk   Risk
	typed  bool
}{
	"agent.run.start":              {ModeAuto, false, RiskLow, false},
	"agent.run.resume_after_limit": {ModeNotify, false, RiskLow, false},
	"provider.fallback":            {ModeNotify, false, RiskLow, false},
	"provider.use_paid_api":        {ModeAsk, false, RiskMedium, false},
	"budget.exceed":                {ModeAsk, false, RiskMedium, false},
	"plan.apply":                   {ModeAsk, false, RiskMedium, false},
	"shell.exec":                   {ModeAsk, false, RiskMedium, false},
	"shell.network":                {ModeAsk, false, RiskMedium, false},
	"deps.add":                     {ModeAsk, false, RiskMedium, false},
	"files.write.sensitive":        {ModeAsk, false, RiskHigh, false},
	"files.delete":                 {ModeNotify, false, RiskMedium, false},
	"git.push":                     {ModeAuto, false, RiskLow, false},
	"ci.run":                       {ModeAuto, false, RiskLow, false},
	"git.force_push":               {ModeOff, true, RiskHigh, false},
	"git.pr.open":                  {ModeNotify, false, RiskLow, false},
	"git.merge":                    {ModeNotify, false, RiskMedium, false},
	"deploy.staging":               {ModeNotify, false, RiskMedium, false},
	"deploy.production":            {ModeAsk, true, RiskHigh, false},
	"secrets.read":                 {ModeOff, true, RiskHigh, false},
	"policy.change":                {ModeAsk, true, RiskHigh, false},
	"task.create":                  {ModeNotify, false, RiskLow, false},
	"project.create":               {ModeAsk, false, RiskMedium, false},
	"repo.create":                  {ModeAsk, false, RiskMedium, false},
	"repo.protect":                 {ModeAuto, false, RiskLow, false},
	"repo.settings.change":         {ModeAsk, false, RiskMedium, false},
	"repo.delete":                  {ModeAsk, true, RiskHigh, true},
	"assistant.act":                {ModeAsk, false, RiskLow, false},
	"assistant.run_command":        {ModeAsk, false, RiskMedium, false},
	"language.change":              {ModeAsk, true, RiskHigh, false},
}

var floored = map[string]bool{"deploy.production": true, "policy.change": true, "language.change": true}

func TestCatalogTableHasEveryAction(t *testing.T) {
	ids := KnownActionIDs()
	if len(ids) != len(catalogTable) {
		t.Fatalf("catalog table %d vs catalog %d", len(catalogTable), len(ids))
	}
	for _, id := range ids {
		if _, ok := catalogTable[id]; !ok {
			t.Errorf("missing %s", id)
		}
	}
}

func nonDefaultBranch() map[string]any {
	return map[string]any{"isDefaultBranch": false, "branch": "feature/x"}
}

func assertCatalogDefault(t *testing.T, action string, row struct {
	mode   AutonomyMode
	locked bool
	risk   Risk
	typed  bool
}) {
	t.Helper()
	d := Decide(action, fullContext(nonDefaultBranch()), []any{})
	if d.Mode != row.mode || d.Risk != row.risk || d.Refusal != nil ||
		d.RequiresTypedConfirmation != row.typed || d.RuleID != nil {
		t.Fatalf("%+v", d)
	}
	if row.locked {
		if d.Lock == nil || d.Lock.Source != "catalog" {
			t.Fatalf("lock: %+v", d.Lock)
		}
	} else if d.Lock != nil {
		t.Fatalf("unexpected lock: %+v", d.Lock)
	}
	if len(d.Chain) != len(ScopeLevels) {
		t.Fatalf("chain: %d", len(d.Chain))
	}
}

func TestCatalogDefaultModeAndLock(t *testing.T) {
	for action, row := range catalogTable {
		t.Run(action, func(t *testing.T) {
			resetRuleCounter()
			assertCatalogDefault(t, action, row)
		})
	}
}

func assertProjectOverride(t *testing.T, action string, locked bool) {
	t.Helper()
	ctx := fullContext(nonDefaultBranch())
	projectRule := rule(action, LevelProject, ModeAuto)
	d := Decide(action, ctx, []any{projectRule})
	if locked {
		if d.Mode != catalogTable[action].mode {
			t.Fatalf("locked: %s", d.Mode)
		}
		return
	}
	if d.Mode != ModeAuto || d.RuleID == nil || *d.RuleID != projectRule["id"] {
		t.Fatalf("%+v", d)
	}
}

func assertRunOff(t *testing.T, action string, locked bool, catalogMode AutonomyMode) {
	t.Helper()
	d := Decide(action, fullContext(nonDefaultBranch()), []any{rule(action, LevelRun, ModeOff)})
	want := catalogMode
	if !locked {
		want = ModeOff
	}
	if d.Mode != want {
		t.Fatalf("run off: %s want %s", d.Mode, want)
	}
}

func TestCatalogProjectAndRunOverrides(t *testing.T) {
	for action, row := range catalogTable {
		t.Run(action, func(t *testing.T) {
			resetRuleCounter()
			assertProjectOverride(t, action, row.locked)
			assertRunOff(t, action, row.locked, row.mode)
		})
	}
}

func assertGlobalAuto(t *testing.T, action string) {
	t.Helper()
	d := Decide(action, fullContext(nonDefaultBranch()), []any{rule(action, LevelGlobal, ModeAuto)})
	want := ModeAuto
	if floored[action] {
		want = ModeAsk
	}
	if d.Mode != want {
		t.Fatalf("global auto: %s want %s", d.Mode, want)
	}
}

func assertAlwaysAllow(t *testing.T, action string, locked bool, catalogMode AutonomyMode) {
	t.Helper()
	allow := rule(action, LevelGlobal, ModeAuto, map[string]any{"createdBy": "approval:allowAlways"})
	d := Decide(action, fullContext(nonDefaultBranch()), []any{allow})
	want := ModeAuto
	if locked {
		want = catalogMode
	}
	if d.Mode != want {
		t.Fatalf("always-allow: %s want %s", d.Mode, want)
	}
}

func TestCatalogGlobalAutoAndAlwaysAllow(t *testing.T) {
	for action, row := range catalogTable {
		t.Run(action, func(t *testing.T) {
			resetRuleCounter()
			assertGlobalAuto(t, action)
			assertAlwaysAllow(t, action, row.locked, row.mode)
		})
	}
}

func TestCatalogBrokenRuleRefused(t *testing.T) {
	for action := range catalogTable {
		t.Run(action, func(t *testing.T) {
			resetRuleCounter()
			broken := rule(action, LevelProject, ModeAuto)
			broken["mode"] = "sometimes"
			d := Decide(action, fullContext(nil), []any{broken})
			if d.Mode != ModeOff || d.Refusal == nil || d.Refusal.Code != RefusalInvalidPolicy {
				t.Fatalf("%+v", d)
			}
		})
	}
}

func TestGitMergeDefaultBranch(t *testing.T) {
	resetRuleCounter()
	d := Decide("git.merge", projectContext(map[string]any{"branch": "main", "isDefaultBranch": true}), []any{})
	if d.Mode != ModeAsk || d.Risk != RiskHigh || d.Lock == nil || d.Lock.Source != "catalog" {
		t.Fatalf("%+v", d)
	}
	d = Decide("git.merge", projectContext(nil), []any{})
	if d.Mode != ModeAsk {
		t.Fatalf("unknown default branch: %s", d.Mode)
	}
	d = Decide("git.merge", projectContext(map[string]any{"isDefaultBranch": false, "branch": "feature/x"}), []any{})
	if d.Mode != ModeNotify {
		t.Fatalf("other branch: %s", d.Mode)
	}
}

func TestScopePrecedence(t *testing.T) {
	resetRuleCounter()
	for i, upper := range ScopeLevels {
		for _, lower := range ScopeLevels[i+1:] {
			above := rule("shell.exec", upper, ModeOff)
			below := rule("shell.exec", lower, ModeAuto)
			d := Decide("shell.exec", fullContext(nil), []any{above, below})
			if d.Mode != ModeAuto || d.Scope.Level != lower {
				t.Fatalf("%s vs %s: %+v", upper, lower, d)
			}
		}
	}
	d := Decide("shell.exec", map[string]any{
		"scope": map[string]any{}, "now": "2026-11-09T10:00:00Z", "timeZone": "Asia/Dubai",
	}, []any{rule("shell.exec", LevelProject, ModeAuto)})
	if d.Mode != ModeAsk || len(d.Chain) != 1 {
		t.Fatalf("missing levels: %+v", d)
	}
	d = Decide("shell.exec", projectContext(nil), []any{
		rule("shell.exec", LevelProject, ModeAuto, map[string]any{"refId": otherProject}),
		rule("deps.add", LevelProject, ModeAuto),
	})
	if d.Mode != ModeAsk {
		t.Fatalf("other project: %s", d.Mode)
	}
}

func TestLockBeatsOtherLevels(t *testing.T) {
	resetRuleCounter()
	for _, lockLevel := range ScopeLevels {
		for _, otherLevel := range ScopeLevels {
			if lockLevel == otherLevel {
				continue
			}
			d := Decide("deps.add", fullContext(nil), []any{
				rule("deps.add", lockLevel, ModeAsk, map[string]any{"locked": true}),
				rule("deps.add", otherLevel, ModeAuto),
			})
			if d.Mode != ModeAsk || d.Scope.Level != lockLevel {
				t.Fatalf("%s vs %s: %+v", lockLevel, otherLevel, d)
			}
		}
	}
}

func TestLockSpecialCases(t *testing.T) {
	resetRuleCounter()
	d := Decide("deps.add", fullContext(nil), []any{
		rule("deps.add", LevelWorkspace, ModeNotify, map[string]any{"locked": true}),
		rule("deps.add", LevelProject, ModeOff, map[string]any{"locked": true}),
	})
	if d.Mode != ModeNotify {
		t.Fatalf("most general lock: %s", d.Mode)
	}
	d = Decide("deps.add", fullContext(nil), []any{
		rule("deps.add", LevelProject, ModeNotify, map[string]any{"locked": true}),
		rule("deps.add", LevelProject, ModeOff),
	})
	if d.Mode != ModeNotify {
		t.Fatalf("locked beats unlocked: %s", d.Mode)
	}
	d = Decide("git.merge", projectContext(map[string]any{"isDefaultBranch": true}), []any{
		rule("git.merge", LevelGlobal, ModeAsk, map[string]any{"locked": true, "createdAt": "2026-10-28T21:30:00Z"}),
	})
	if d.Lock == nil || d.Lock.LockedOn == nil || *d.Lock.LockedOn != "2026-10-29" {
		t.Fatalf("lockedOn: %+v", d.Lock)
	}
	d = Decide("git.force_push", projectContext(nil), []any{
		rule("git.force_push", LevelGlobal, ModeAsk),
		rule("git.force_push", LevelProject, ModeNotify),
	})
	if d.Mode != ModeNotify || d.Lock != nil {
		t.Fatalf("unlock: %+v", d)
	}
	d = Decide("deploy.production", projectContext(nil), []any{
		rule("deploy.production", LevelGlobal, ModeOff, map[string]any{"createdBy": "approval:allowAlways"}),
		rule("deploy.production", LevelProject, ModeAuto),
	})
	if d.Mode != ModeOff || d.Lock == nil || d.Lock.Source != "catalog" {
		t.Fatalf("approval lock: %+v", d)
	}
	d = Decide("policy.change", projectContext(nil), []any{
		rule("policy.change", LevelGlobal, ModeOff),
		rule("policy.change", LevelProject, ModeAsk),
	})
	if d.Mode != ModeOff || d.Lock == nil || d.Lock.Scope.Level != LevelGlobal {
		t.Fatalf("floor lock: %+v", d)
	}
}

func TestRulesAtOneLevel(t *testing.T) {
	resetRuleCounter()
	d := Decide("git.pr.open", projectContext(nil), []any{
		rule("git.pr.open", LevelProject, ModeAuto),
		rule("git.pr.open", LevelProject, ModeAsk),
		rule("git.pr.open", LevelProject, ModeNotify),
	})
	if d.Mode != ModeAsk {
		t.Fatalf("strictest: %s", d.Mode)
	}
	a := rule("git.pr.open", LevelProject, ModeAsk, map[string]any{
		"id": "00000000-0000-4000-8000-00000000000a", "requireReview": []any{"security"},
	})
	b := rule("git.pr.open", LevelProject, ModeAsk, map[string]any{
		"id": "00000000-0000-4000-8000-00000000000b",
	})
	if Decide("git.pr.open", projectContext(nil), []any{b, a}).RuleID == nil ||
		*Decide("git.pr.open", projectContext(nil), []any{b, a}).RuleID != a["id"] {
		t.Fatal("tie break by id")
	}
	d = Decide("budget.exceed", projectContext(nil), []any{
		rule("budget.exceed", LevelProject, ModeAsk, map[string]any{
			"requireReview": []any{"security"}, "perTaskUsd": 5.0,
		}),
	})
	if len(d.RequireReview) != 1 || d.RequireReview[0] != "security" || d.PerTaskUsd == nil || *d.PerTaskUsd != 5 {
		t.Fatalf("review/limit: %+v", d)
	}
}

func TestConditions(t *testing.T) {
	resetRuleCounter()
	merge := func(conditions, facts map[string]any, mode ...AutonomyMode) AutonomyMode {
		m := ModeAuto
		if len(mode) > 0 {
			m = mode[0]
		}
		f := map[string]any{"isDefaultBranch": false}
		for k, v := range facts {
			f[k] = v
		}
		return Decide("git.merge", projectContext(f), []any{
			rule("git.merge", LevelProject, m, map[string]any{"conditions": conditions}),
		}).Mode
	}
	cases := []struct {
		cond, facts map[string]any
		want        AutonomyMode
	}{
		{map[string]any{"branch": "release/*"}, map[string]any{"branch": "release/1.2"}, ModeAuto},
		{map[string]any{"branch": "release/*"}, map[string]any{"branch": "feature/x"}, ModeNotify},
		{map[string]any{"labels": []any{"docs"}}, map[string]any{"labels": []any{"docs", "ui"}}, ModeAuto},
		{map[string]any{"labels": []any{"docs", "ui"}}, map[string]any{"labels": []any{"docs"}}, ModeNotify},
		{map[string]any{"diffLines": "<50"}, map[string]any{"diffLines": 49}, ModeAuto},
		{map[string]any{"diffLines": "<50"}, map[string]any{"diffLines": 50}, ModeNotify},
		{map[string]any{"diffLines": "<=50"}, map[string]any{"diffLines": 50}, ModeAuto},
		{map[string]any{"filesChanged": ">3"}, map[string]any{"filesChanged": 4}, ModeAuto},
		{map[string]any{"filesChanged": ">=3"}, map[string]any{"filesChanged": 2}, ModeNotify},
		{map[string]any{"costUsd": "=2"}, map[string]any{"costUsd": 2.0}, ModeAuto},
		{map[string]any{"costUsd": "2.5"}, map[string]any{"costUsd": 2.5}, ModeAuto},
		{map[string]any{"provider": "codex"}, map[string]any{"provider": "codex"}, ModeAuto},
		{map[string]any{"provider": "codex"}, map[string]any{"provider": "claude-code"}, ModeNotify},
		{map[string]any{"profile": "builder"}, map[string]any{"profile": "builder"}, ModeAuto},
		{map[string]any{"paths": []any{"docs/**"}}, map[string]any{"paths": []any{"docs/a.md", "docs/b/c.md"}}, ModeAuto},
		{map[string]any{"paths": []any{"docs/**"}}, map[string]any{"paths": []any{"src/a.ts"}}, ModeNotify},
		{map[string]any{"paths": []any{"docs/**"}}, map[string]any{"paths": []any{}}, ModeNotify},
		{map[string]any{"risk": "medium"}, map[string]any{}, ModeAuto},
		{map[string]any{"risk": "high"}, map[string]any{"risk": "high"}, ModeAuto},
		{map[string]any{"risk": "low"}, map[string]any{}, ModeNotify},
	}
	for _, tc := range cases {
		if got := merge(tc.cond, tc.facts); got != tc.want {
			t.Errorf("%v with %v → %s want %s", tc.cond, tc.facts, got, tc.want)
		}
	}
	if merge(map[string]any{"diffLines": "<50"}, map[string]any{}) != ModeNotify {
		t.Error("missing fact should not loosen")
	}
	d := Decide("git.merge", projectContext(map[string]any{"isDefaultBranch": false}), []any{
		rule("git.merge", LevelProject, ModeAsk, map[string]any{
			"conditions": map[string]any{"labels": []any{"security"}},
		}),
	})
	if d.Mode != ModeAsk {
		t.Fatalf("unsure tighten: %s", d.Mode)
	}
	row := d.Chain[len(d.Chain)-1]
	if len(row.Assumed) != 1 || row.Assumed[0] != "labels" {
		t.Fatalf("assumed: %+v", row.Assumed)
	}
}

func TestTimeWindows(t *testing.T) {
	resetRuleCounter()
	at := func(now string, window map[string]any) AutonomyMode {
		return Decide("deps.add", projectContext(map[string]any{"now": now}), []any{
			rule("deps.add", LevelProject, ModeAuto, map[string]any{"conditions": map[string]any{"timeWindow": window}}),
		}).Mode
	}
	work := map[string]any{"days": []any{1, 2, 3, 4, 5}, "start": "09:00", "end": "18:00"}
	overnight := map[string]any{"days": []any{1}, "start": "22:00", "end": "06:00"}
	cases := []struct {
		now  string
		w    map[string]any
		want AutonomyMode
	}{
		{"2026-11-09T05:00:00Z", work, ModeAuto},
		{"2026-11-09T04:59:00Z", work, ModeAsk},
		{"2026-11-09T14:00:00Z", work, ModeAsk},
		{"2026-11-08T06:00:00Z", work, ModeAsk},
		{"2026-11-09T19:00:00Z", overnight, ModeAuto},
		{"2026-11-10T01:00:00Z", overnight, ModeAuto},
		{"2026-11-10T19:00:00Z", overnight, ModeAsk},
		{"2026-11-09T02:00:00Z", map[string]any{"days": []any{1}, "start": "00:00", "end": "00:00"}, ModeAuto},
	}
	for _, tc := range cases {
		if got := at(tc.now, tc.w); got != tc.want {
			t.Errorf("%s in %v → %s want %s", tc.now, tc.w, got, tc.want)
		}
	}
}

func TestUnknownActionFailsClosed(t *testing.T) {
	for _, action := range []any{"cloud.bill.pay", "", 42.0, nil} {
		d := Decide(action, projectContext(nil), []any{})
		if d.Mode != ModeOff || d.Refusal == nil || d.Refusal.Code != RefusalUnknownAction {
			t.Fatalf("%v: %+v", action, d)
		}
	}
}

func TestInvalidContextFailsClosed(t *testing.T) {
	d := Decide("git.push", map[string]any{"scope": map[string]any{}, "timeZone": "Asia/Dubai"}, []any{})
	if d.Refusal == nil || d.Refusal.Code != RefusalInvalidContext {
		t.Fatalf("no time: %+v", d)
	}
	found := false
	for _, iss := range d.Refusal.Issues {
		if iss.Path == "context.now" {
			found = true
		}
	}
	if !found {
		t.Fatalf("issues: %+v", d.Refusal.Issues)
	}
	cases := []any{
		projectContext(map[string]any{"timeZone": "+04:00"}),
		map[string]any{"scope": map[string]any{"projectId": projectID}, "now": "2026-11-09T10:00:00Z", "timeZone": "Asia/Dubai"},
		projectContext(map[string]any{"branchName": "main"}),
		nil,
	}
	for i, ctx := range cases {
		d = Decide("git.push", ctx, []any{})
		if d.Refusal == nil || d.Refusal.Code != RefusalInvalidContext {
			t.Fatalf("case %d: %+v", i, d)
		}
	}
}

func TestInvalidPolicyFailsClosed(t *testing.T) {
	resetRuleCounter()
	broken := rule("git.push", LevelGlobal, ModeAuto)
	broken["action"] = "git.yolo"
	d := Decide("git.push", projectContext(nil), []any{broken})
	if d.Refusal == nil || d.Refusal.Code != RefusalInvalidPolicy {
		t.Fatalf("%+v", d)
	}
	id := "00000000-0000-4000-8000-000000000999"
	d = Decide("git.push", projectContext(nil), []any{
		rule("git.push", LevelGlobal, ModeAuto, map[string]any{"id": id}),
		rule("git.push", LevelProject, ModeAuto, map[string]any{"id": id}),
	})
	if d.Refusal == nil || d.Refusal.Code != RefusalInvalidPolicy {
		t.Fatalf("duplicate: %+v", d)
	}
}

func TestUndecidable(t *testing.T) {
	resetRuleCounter()
	rules := make([]any, MaxUnsureRules+1)
	for i := range rules {
		rules[i] = rule("shell.exec", LevelProject, ModeAuto, map[string]any{
			"conditions": map[string]any{"diffLines": "<" + itoa(i+1)},
		})
	}
	d := Decide("shell.exec", projectContext(nil), rules)
	if d.Mode != ModeOff || d.Refusal == nil || d.Refusal.Code != RefusalUndecidable {
		t.Fatalf("%+v", d)
	}
	d = Decide("shell.exec", projectContext(map[string]any{"risk": "high"}), rules)
	if d.Risk != RiskHigh {
		t.Fatalf("risk: %s", d.Risk)
	}
}

func TestUnknownKeysRefuse(t *testing.T) {
	resetRuleCounter()
	malformed := rule("shell.exec", LevelProject, ModeAuto)
	malformed["conditions"] = map[string]any{"branches": []any{"feature/*"}}
	d := Decide("shell.exec", projectContext(map[string]any{"branch": "main"}), []any{malformed})
	if d.Refusal == nil || d.Refusal.Code != RefusalInvalidPolicy {
		t.Fatalf("%+v", d)
	}
}

func TestPurity(t *testing.T) {
	resetRuleCounter()
	rules := []any{
		rule("git.merge", LevelWorkspace, ModeAsk, map[string]any{"conditions": map[string]any{"labels": []any{"security"}}}),
		rule("git.merge", LevelProject, ModeAuto, map[string]any{"conditions": map[string]any{"diffLines": "<50"}}),
		rule("git.merge", LevelRun, ModeNotify, map[string]any{"locked": true}),
	}
	ctx := fullContext(map[string]any{"isDefaultBranch": false, "diffLines": 10})
	first := Decide("git.merge", ctx, []any{rules[0], rules[1], rules[2]})
	second := Decide("git.merge", ctx, []any{rules[2], rules[0], rules[1]})
	b1, _ := json.Marshal(first)
	b2, _ := json.Marshal(second)
	if string(b1) != string(b2) {
		t.Fatalf("order changed answer")
	}
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var b [16]byte
	i := len(b)
	for n > 0 {
		i--
		b[i] = byte('0' + n%10)
		n /= 10
	}
	return string(b[i:])
}

func TestProtectedActionsKeepMandatoryFloor(t *testing.T) {
	for _, action := range []string{"git.merge", "deploy.production"} {
		for _, ctx := range []map[string]any{nil, {"isDefaultBranch": true}} {
			for input, expected := range map[AutonomyMode]AutonomyMode{ModeOff: ModeOff, ModeAuto: ModeAsk, ModeNotify: ModeAsk, ModeAsk: ModeAsk} {
				d := Decide(action, projectContext(ctx), []any{rule(action, LevelGlobal, input)})
				if d.Mode != expected {
					t.Errorf("%s, global %s: got %s, want %s", action, input, d.Mode, expected)
				}
			}
		}
	}
}
