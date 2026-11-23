package codex_test

import (
	"encoding/json"
	"regexp"
	"testing"
	"time"

	"node/internal/adapters"
	"node/internal/adapters/codex"
	"node/internal/adapters/contract"
)

// The shared adapter contract, played from the real Codex CLI 0.167.0 transcripts in
// fixtures/0.167.0 (see its README). The fake-CLI scripts are built from them here, so the
// captures stay the single source; the few scenarios a real CLI can't be made to produce on
// demand (a crash, a malformed or 1.5 MiB line, a run that never ends) are the real `command`
// transcript with one step changed, and say so in their header.

const answer = "Call it hello.txt."

func fixtureHeader(note string) []step {
	return one(header(note + " (fixtures/0.167.0, built into a script by contract_test.go)"))
}

func holding(t *testing.T, note string) string {
	t.Helper()
	command := transcript(t, "command")
	return script(t, one(supported()), fixtureHeader(note), []step{
		{"stdin": step{"contains": []string{contract.Prompt}}},
		{"stdinEnd": true},
		{"stdout": command[0]},
		{"stdout": command[1]},
		{"hang": true},
	})
}

func scenarios(t *testing.T) contract.Scenarios {
	t.Helper()
	command := transcript(t, "command")
	threadStarted, turnStarted, afterStart := command[0], command[1], command[2:]
	var s contract.Scenarios

	s.Finish = script(t, one(supported()), fixtureHeader("command.jsonl as captured"),
		turn(contract.Prompt, command, 0))
	s.Activity.Script = s.Finish
	s.Activity.Expect = []contract.Want{
		contract.Exactly(adapters.Activity{Summary: "I’ll run `ls` in the current folder and count its entries without changing anything."}),
		contract.Exactly(adapters.Activity{Summary: "Running /bin/zsh -lc 'ls -1'"}),
		contract.Exactly(adapters.Command{Command: "/bin/zsh -lc 'ls -1'", ExitCode: intPtr(0)}),
		contract.Exactly(adapters.Activity{Summary: "`ls` lists 1 entry: README.md. Nothing was changed."}),
	}

	questionScript := script(t, one(supported()),
		fixtureHeader("question.jsonl, then answer.jsonl for the resumed turn, as captured"),
		one(forFirstTurns()), turn(contract.Prompt, transcript(t, "question"), 0),
		one(forResumedTurns()), turn(answer, transcript(t, "answer"), 0))
	s.Question = &struct {
		Script string
		Answer string
		Text   string
	}{questionScript, answer, "Which file name should I use for the greeting file?"}

	// Codex reports the thread's running total per turn (question: 23,764 in, 22,656 of them
	// cached, 29 out; after the answer: 47,574 / 46,208 / 57), so turn 2 is the difference.
	s.Usage.Script = questionScript
	s.Usage.Answer = answer
	s.Usage.Expect = []adapters.Usage{
		{InputTokens: 1_108, OutputTokens: 29, CacheTokens: 22_656},
		{InputTokens: 258, OutputTokens: 28, CacheTokens: 23_552},
	}

	resetAt := time.Date(2026, time.November, 9, 4, 50, 0, 0, time.Local).UTC().Format("2006-01-02T15:04:05.000Z")
	s.RateLimited.Script = script(t, one(supported()),
		fixtureHeader("rate-limited.jsonl as captured (the account was at its usage limit)"),
		turn(contract.Prompt, transcript(t, "rate-limited"), 1))
	s.RateLimited.ResetAt = &resetAt

	s.AgentError.Script = script(t, one(supported()),
		fixtureHeader("signed-out.jsonl as captured (CODEX_HOME was an empty folder)"),
		turn(contract.Prompt, transcript(t, "signed-out"), 1))
	s.AgentError.Retryable = false

	s.Crash = script(t, one(supported()),
		fixtureHeader("command.jsonl, but the CLI dies after the first message (synthesised)"),
		turn(contract.Prompt, []string{threadStarted, turnStarted, afterStart[0]}, 1))

	s.MalformedLine = script(t, one(supported()),
		fixtureHeader("command.jsonl with a line that is not JSON (synthesised)"),
		turn(contract.Prompt, append([]string{threadStarted, turnStarted, "not JSON at all"}, afterStart...), 0))

	long, err := json.Marshal(step{"type": "item.completed", "item": step{"id": "item_9", "type": "reasoning", "text": "Long: {{PAD:1572864}}"}})
	if err != nil {
		t.Fatal(err)
	}
	s.LongLine.Script = script(t, one(supported()),
		fixtureHeader("command.jsonl with a 1.5 MiB reasoning item (synthesised)"),
		turn(contract.Prompt, append([]string{threadStarted, turnStarted, string(long)}, afterStart...), 0))
	summary := regexp.MustCompile(`^Long: a{900,}…$`)
	s.LongLine.Expect = contract.Want{
		Describe: "an activity matching " + summary.String(),
		Match: func(got adapters.Event) bool {
			activity, ok := got.(adapters.Activity)
			return ok && summary.MatchString(activity.Summary)
		},
	}

	s.Cancel = holding(t, "command.jsonl's start, then the turn keeps going (synthesised)")
	s.CancelUnresponsive = holding(t, "command.jsonl's start, then the CLI hangs until it is killed (synthesised)")
	s.Pause = holding(t, "command.jsonl's start, then the turn keeps going (synthesised)")
	s.UnsupportedVersion = script(t, one(version("codex-cli 0.166.1")),
		fixtureHeader("another Codex version (synthesised)"),
		turn(contract.Prompt, command, 0))
	return s
}

// The scripts below split the capture into its first two lines and the rest: they must be these.
func TestBuildsItsScriptsFromACaptureThatOpensWithThreadStartedThenTurnStarted(t *testing.T) {
	command := transcript(t, "command")
	if event, ok := codex.ParseLine(command[0]); !ok || event.Type != "thread.started" {
		t.Fatalf("the first line is %q", command[0])
	}
	if event, ok := codex.ParseLine(command[1]); !ok || event.Type != "turn.started" {
		t.Fatalf("the second line is %q", command[1])
	}
	if len(command) <= 2 {
		t.Fatal("the capture has nothing after its start")
	}
}

func TestContract(t *testing.T) {
	contract.Suite(t, contract.Subject{
		Name: "codex",
		MakeAdapter: func(executable string) adapters.Adapter {
			return codex.New(codex.Options{
				Executable:     executable,
				TerminateGrace: 500 * time.Millisecond,
				InterruptGrace: 500 * time.Millisecond,
				ProbeTimeout:   5 * time.Second,
				Now:            func() time.Time { return capturedAt },
			})
		},
		Scenarios: scenarios(t),
	})
}
