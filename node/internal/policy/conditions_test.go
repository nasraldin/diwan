package policy

import "testing"

func TestGlobs(t *testing.T) {
	cases := []struct {
		glob, path string
		yes        bool
	}{
		{"infra/**", "infra/a/b.tf", true},
		{"infra/**", "infrastructure/a", false},
		{"**/migrations/**", "migrations/001.sql", true},
		{"**/migrations/**", "apps/server/migrations/001.sql", true},
		{"*.env*", ".env", true},
		{"*.env*", "apps/server/.env.local", true},
		{"src/*.ts", "src/a/b.ts", false},
		{"src/?.ts", "src/a.ts", true},
		{"a.b", "axb", false},
		{".github/**", ".github/workflows/ci.yml", true},
	}
	for _, tc := range cases {
		got := PathMatches(tc.glob, tc.path)
		want := MatchNo
		if tc.yes {
			want = MatchYes
		}
		if got != want {
			t.Errorf("%s against %s: got %s want %s", tc.glob, tc.path, got, want)
		}
	}
	if PathMatches("a+(b)", "a+(b)") != MatchYes {
		t.Error("escapes regular-expression characters")
	}
	if !Compares("<50", 49) || !Compares(">=3", 3) || !Compares("10", 10) || Compares("10", 11) {
		t.Error("compares numbers as config writes them")
	}
}

func TestPathsNormalised(t *testing.T) {
	resetRuleCounter()
	sensitive := func() []any {
		return []any{rule("files.write.sensitive", LevelProject, ModeOff, map[string]any{
			"conditions": map[string]any{"paths": []any{"infra/**"}},
		})}
	}
	decideFor := func(paths []any) AutonomyMode {
		return Decide("files.write.sensitive", projectContext(map[string]any{"paths": paths}), sensitive()).Mode
	}
	for _, path := range []string{"./infra/main.tf", "infra//main.tf", "src/../infra/main.tf", `infra\main.tf`} {
		if decideFor([]any{path}) != ModeOff {
			t.Errorf("%s can't dodge an infra/** rule", path)
		}
	}
	if decideFor([]any{"INFRA/main.tf"}) != ModeOff {
		t.Error("case-insensitive path should tighten")
	}
	if PathMatches("infra/**", "Infra/main.tf") != MatchUnknown {
		t.Error("case difference is unknown")
	}
	d := Decide("files.delete", projectContext(map[string]any{"paths": []any{"DOCS/a.md"}}), []any{
		rule("files.delete", LevelProject, ModeAuto, map[string]any{
			"conditions": map[string]any{"paths": []any{"docs/**"}},
		}),
	})
	if d.Mode != ModeNotify {
		t.Errorf("loosening rule on case-different path: got %s", d.Mode)
	}
	d = Decide("files.write.sensitive", projectContext(map[string]any{"paths": []any{"infra/a.tf"}}), []any{
		rule("files.write.sensitive", LevelProject, ModeOff, map[string]any{
			"conditions": map[string]any{"paths": []any{"./infra/**"}},
		}),
	})
	if d.Mode != ModeOff {
		t.Error("glob with ./ should match")
	}
	d = Decide("files.delete", projectContext(map[string]any{"paths": []any{"../x"}}), []any{})
	if d.Mode != ModeOff || d.Refusal == nil || d.Refusal.Code != RefusalInvalidContext {
		t.Errorf("path outside repo: %+v", d)
	}
}

func TestWildcardsMatchEveryCharacter(t *testing.T) {
	for _, path := range []string{"infra/\nmain.tf", "infra/a\rb", "infra/\u2028x"} {
		if PathMatches("infra/**", path) != MatchYes || PathMatches("infra/*", path) != MatchYes {
			t.Errorf("infra/** should match %q", path)
		}
	}
	resetRuleCounter()
	d := Decide("files.delete", projectContext(map[string]any{"paths": []any{"infra/\nmain.tf"}}), []any{
		rule("files.delete", LevelProject, ModeOff, map[string]any{
			"locked": true, "conditions": map[string]any{"paths": []any{"infra/**"}},
		}),
	})
	if d.Refusal == nil || d.Refusal.Code != RefusalInvalidContext {
		t.Errorf("control character in context path: %+v", d)
	}
}
