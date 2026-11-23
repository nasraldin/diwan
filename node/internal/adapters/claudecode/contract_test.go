package claudecode_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"node/internal/adapters"
	"node/internal/adapters/claudecode"
	"node/internal/adapters/contract"
)

// The test program is also the fake CLI the contract suite starts.
func TestMain(m *testing.M) {
	contract.RunAsFakeCLI()
	os.Exit(m.Run())
}

// Transcripts captured from (or built on captures of) Claude Code 2.1.319: see fixtures/README.md.
var used = map[string]bool{}

func fixture(name string) string {
	path, err := filepath.Abs(filepath.Join("fixtures", "2.1.319", name+".jsonl"))
	if err != nil {
		panic(err)
	}
	used[path] = true
	return path
}

func floatPtr(value float64) *float64 { return &value }

func scenarios() contract.Scenarios {
	var s contract.Scenarios
	s.Finish = fixture("ok")
	s.Activity.Script = fixture("tools")
	s.Activity.Expect = []contract.Want{
		contract.Exactly(adapters.ToolCall{Tool: "Write", Summary: "note.txt"}),
		contract.Exactly(adapters.ToolCall{Tool: "Bash", Summary: "Print 42 using Node.js"}),
		contract.Exactly(adapters.FileChanged{Path: "note.txt", Change: "added"}),
		contract.ActivityStartingWith("Step 1 is done: I created `note.txt`"),
	}
	s.Question = &struct {
		Script string
		Answer string
		Text   string
	}{fixture("question"), "Tea", "Do you prefer tea or coffee?"}
	// Turn 1 is ok.jsonl's real result (claude-haiku-5-5: 2 in, 4 out, 12,932 cache reads, 18,231
	// cache writes, $0.0037777200000000005, subscription). Turn 2's cumulative totals are 10 in,
	// 30 out, 68,231 cache tokens, $0.01, so it reports the difference.
	first := 0.0037777200000000005
	total := 0.01
	s.Usage.Script = fixture("usage-two-turns.synthesised")
	s.Usage.Expect = []adapters.Usage{
		{InputTokens: 2, OutputTokens: 4, CacheTokens: 31_163, CostUSD: floatPtr(first)},
		{InputTokens: 8, OutputTokens: 26, CacheTokens: 37_068, CostUSD: floatPtr(total - first)},
	}
	resetAt := time.Unix(1_794_199_200, 0).UTC().Format("2006-01-02T15:04:05.000Z")
	s.RateLimited.Script = fixture("rate-limited.synthesised")
	s.RateLimited.ResetAt = &resetAt
	s.AgentError.Script = fixture("signed-out")
	s.AgentError.Retryable = false
	s.Crash = fixture("crash.synthesised")
	s.MalformedLine = fixture("malformed-line.synthesised")
	s.LongLine.Script = fixture("long-line.synthesised")
	s.LongLine.Expect = contract.Exactly(adapters.Activity{Summary: "Long: " + strings.Repeat("a", 1_572_864)})
	s.Cancel = fixture("interrupt")
	s.CancelUnresponsive = fixture("unresponsive.synthesised")
	s.Pause = fixture("interrupt")
	s.UnsupportedVersion = fixture("unsupported-version.synthesised")
	return s
}

// A missing transcript would make the fake CLI fail its scenario for an unrelated reason.
func TestPlaysOnlyTranscriptsThatExist(t *testing.T) {
	scenarios()
	if len(used) == 0 {
		t.Fatal("no transcripts")
	}
	for path := range used {
		if _, err := os.Stat(path); err != nil {
			t.Errorf("%s: %v", path, err)
		}
	}
}

func TestContract(t *testing.T) {
	contract.Suite(t, contract.Subject{
		Name: "claude-code",
		MakeAdapter: func(executable string) adapters.Adapter {
			return claudecode.New(claudecode.Options{Executable: executable, InterruptGrace: time.Second, ProbeTimeout: 5 * time.Second})
		},
		Scenarios: scenarios(),
	})
}
