package policy

import "testing"

func FuzzNormaliseRepoPath(f *testing.F) {
	for _, seed := range []string{"", "docs/plan.md", "./C:relative", `src\..\go.mod`, "../../etc", "//server/share"} {
		f.Add(seed)
	}
	f.Fuzz(func(t *testing.T, path string) {
		canonical, ok := NormaliseRepoPath(path)
		if !ok {
			if PathMatches("**", path) != MatchUnknown {
				t.Fatal("an invalid repository path must not match a policy glob")
			}
			return
		}
		if again, ok := NormaliseRepoPath(canonical); !ok || again != canonical {
			t.Fatalf("canonical path %q changed or was rejected on second normalisation", canonical)
		}
	})
}
