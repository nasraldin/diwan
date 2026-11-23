package codex_test

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"

	"node/internal/adapters"
	"node/internal/adapters/codex"
	"node/internal/adapters/contract"
)

// The test program is also the fake CLI the contract suite starts.
func TestMain(m *testing.M) {
	contract.RunAsFakeCLI()
	os.Exit(m.Run())
}

type step = map[string]any

// transcript is the lines of a real transcript of the supported Codex CLI (fixtures/README.md).
// The paths the real run printed point into the test's worktree.
func transcript(t testing.TB, name string) []string {
	t.Helper()
	text := readFile(t, filepath.Join("fixtures", codex.SupportedVersion), name+".jsonl")
	var lines []string
	for _, line := range strings.Split(string(text), "\n") {
		if strings.TrimSpace(line) != "" {
			lines = append(lines, strings.ReplaceAll(line, "/tmp/diwan-codex-real", "{{CWD}}"))
		}
	}
	return lines
}

// readFile reads a file in its own folder, which no path can leave.
func readFile(t testing.TB, dir, name string) []byte {
	t.Helper()
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	text, err := root.ReadFile(name)
	if err != nil {
		t.Fatal(err)
	}
	return text
}

// version is the fake's answer to `codex --version`.
func version(printed string) step {
	return step{"respond": step{"args": []string{"--version"}, "stdout": printed + "\n", "exit": 0}}
}

func supported() step { return version("codex-cli " + codex.SupportedVersion) }

// header is the script's note about where it came from, which the fake ignores.
func header(note string) step {
	return step{"fake": "header", "cliVersion": codex.SupportedVersion, "note": note}
}

// turn is one `codex exec` process: it reads its input from stdin to the end, then prints its
// JSONL and exits.
func turn(input string, lines []string, exit int) []step {
	steps := []step{{"stdin": step{"contains": []string{input}}}, {"stdinEnd": true}}
	for _, line := range lines {
		steps = append(steps, step{"stdout": line})
	}
	return append(steps, step{"exit": exit})
}

// held is a turn that prints its first lines and then waits for a signal: SIGINT ends it, the
// way it ends Codex (no turn event).
func held(input string, lines []string) []step {
	steps := []step{{"stdin": step{"contains": []string{input}}}, {"stdinEnd": true}}
	for _, line := range lines {
		steps = append(steps, step{"stdout": line})
	}
	return append(steps, step{"hang": true})
}

// forEveryTurn and forTurnsThatResume pick which of a script's starts play the steps after them.
func forFirstTurns() step   { return step{"when": step{"argsExclude": "resume"}} }
func forResumedTurns() step { return step{"when": step{"argsInclude": "resume"}} }

// script is a fake-CLI script made of steps (one object per line).
func script(t testing.TB, steps ...[]step) string {
	t.Helper()
	var lines []string
	for _, group := range steps {
		for _, s := range group {
			line, err := json.Marshal(s)
			if err != nil {
				t.Fatal(err)
			}
			lines = append(lines, string(line))
		}
	}
	path := filepath.Join(t.TempDir(), "script.jsonl")
	if err := os.WriteFile(path, []byte(strings.Join(lines, "\n")+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	return path
}

func one(s step) []step { return []step{s} }

// capturedAt is the capture's reset time, “4:50 AM”, read on the day it was captured.
var capturedAt = time.Date(2026, time.November, 9, 4, 5, 0, 0, time.Local)

// started is a run of the adapter against a fake CLI that plays a script.
type started struct {
	adapter *codex.Adapter
	cli     *contract.FakeCLI
	run     *contract.Run
}

func launch(t *testing.T, scriptPath string, opts codex.Options, run contract.StartOptions) started {
	t.Helper()
	cli := contract.NewFakeCLI(t, scriptPath)
	return launchWith(t, cli, opts, run)
}

func launchWith(t *testing.T, cli *contract.FakeCLI, opts codex.Options, run contract.StartOptions) started {
	t.Helper()
	opts.Executable = cli.Executable
	if opts.InterruptGrace == 0 {
		opts.InterruptGrace = 500 * time.Millisecond
	}
	if opts.TerminateGrace == 0 {
		opts.TerminateGrace = 500 * time.Millisecond
	}
	if opts.Now == nil {
		opts.Now = func() time.Time { return capturedAt }
	}
	adapter := codex.New(opts)
	return started{adapter: adapter, cli: cli, run: contract.StartRun(t, adapter, run)}
}

func check(t *testing.T, got, want any) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("\n got %#v\nwant %#v", got, want)
	}
}

func finishedWith(outcome string) adapters.Event { return adapters.Finished{Outcome: outcome} }

func typesOf(events []adapters.Event) []string {
	names := make([]string, len(events))
	for i, event := range events {
		names[i] = event.EventType()
	}
	return names
}

func contains(events []adapters.Event, eventType string) bool {
	for _, event := range events {
		if event.EventType() == eventType {
			return true
		}
	}
	return false
}

func last(events []adapters.Event) adapters.Event { return events[len(events)-1] }

func intPtr(value int) *int { return &value }

// execs are the starts of the fake that were `codex exec`, not the version probe.
func execs(record contract.Record) []contract.Start {
	var found []contract.Start
	for _, start := range record.Starts {
		if len(start.Argv) > 0 && start.Argv[0] == "exec" {
			found = append(found, start)
		}
	}
	return found
}
