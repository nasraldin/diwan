package codex_test

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"node/internal/adapters"
	"node/internal/adapters/codex"
	"node/internal/adapters/contract"
	"node/internal/adapters/process"
)

const prompt = "Add a greeting to README.md."

// playedRun is the id of the run `play` starts.
const playedRun = "3f2a8d4e-5b1c-4e7a-9d3f-6a1b2c3d4e5f"

// execArgs is what every turn runs with, the prompt read from stdin (`-`).
func execArgs(workdir, schema string) []string {
	return []string{
		"exec", "--json", "--ignore-user-config",
		"--sandbox", "workspace-write",
		"--cd", workdir,
		"--output-schema", schema,
		"--config", `approval_policy="never"`,
		"--config", "sandbox_workspace_write.network_access=false",
		"-",
	}
}

// schemaOf is the schema file an exec start was given.
func schemaOf(argv []string) string {
	at := slices.Index(argv, "--output-schema")
	if at < 0 || at+1 >= len(argv) {
		return ""
	}
	return argv[at+1]
}

// lastLine is the last line the fake CLI read from stdin.
func lastLine(record contract.Record) string { return record.Stdin[len(record.Stdin)-1] }

func withPrompt() contract.StartOptions { return contract.StartOptions{Prompt: prompt} }

func finishing(t *testing.T) string {
	t.Helper()
	return script(t, one(supported()), turn(prompt, transcript(t, "command"), 0))
}

// holdingTurn is a turn that stops after its fourth line, so Codex is mid-turn, and the turn that
// resumes the thread afterwards with message.
func holdingTurn(t *testing.T, message string) string {
	t.Helper()
	return script(t, one(supported()),
		one(forFirstTurns()), held(prompt, transcript(t, "command")[:4]),
		one(forResumedTurns()), turn(message, transcript(t, "answer"), 0))
}

func usageOf(events []adapters.Event) []adapters.Usage {
	var found []adapters.Usage
	for _, event := range events {
		if usage, ok := event.(adapters.Usage); ok {
			found = append(found, usage)
		}
	}
	return found
}

func finishedCount(events []adapters.Event) int {
	count := 0
	for _, event := range events {
		if event.EventType() == "finished" {
			count++
		}
	}
	return count
}

// play reads a run's stream the way the TypeScript tests did: react runs inside the stream, as
// each event is handed over, so what it does (a stop, a message) lands while the adapter waits
// for it.
func play(t *testing.T, adapter *codex.Adapter, react func(adapters.Event)) ([]adapters.Event, []*process.Agent) {
	t.Helper()
	var mu sync.Mutex
	var registered []*process.Agent
	rc := adapters.RunContext{
		Workdir: t.TempDir(),
		Env:     adapters.AgentEnvironment(os.Environ(), adapter.EnvAllowlist(), nil),
		Output:  func(process.Stream, string) error { return nil },
		Redact:  func(text string) string { return text },
		Register: func(agent adapters.Stoppable) {
			proc, ok := agent.(*process.Agent)
			if !ok {
				return
			}
			mu.Lock()
			defer mu.Unlock()
			registered = append(registered, proc)
		},
	}
	spec := adapters.RunSpec{RunID: playedRun, Prompt: prompt}
	stream, err := adapter.Start(context.Background(), spec, rc)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		for _, agent := range registered {
			_, _ = agent.Terminate(time.Second)
		}
	})
	var events []adapters.Event
	for event, err := range stream {
		if err != nil {
			t.Fatal(err)
		}
		if err := contract.CheckEvent(event); err != nil {
			t.Fatal(err)
		}
		events = append(events, event)
		react(event)
	}
	return events, registered
}

func newAdapter(t *testing.T, cli *contract.FakeCLI, opts codex.Options) *codex.Adapter {
	t.Helper()
	opts.Executable = cli.Executable
	if opts.InterruptGrace == 0 {
		opts.InterruptGrace = 500 * time.Millisecond
	}
	if opts.TerminateGrace == 0 {
		opts.TerminateGrace = 500 * time.Millisecond
	}
	return codex.New(opts)
}

func allGone(t *testing.T, agents []*process.Agent) {
	t.Helper()
	if !contract.AllExited(agents, 10*time.Second) {
		t.Fatal("a process is still running")
	}
}

func TestStartActivityCommandUsageFinishRunsCodexExecAndMapsItsEvents(t *testing.T) {
	s := launch(t, finishing(t), codex.Options{}, withPrompt())
	events := s.run.Rest()
	check(t, events[0], adapters.Started{Adapter: "codex", AdapterVersion: s.adapter.Version()})
	for _, kind := range []string{"activity", "command"} {
		if !contains(events, kind) {
			t.Errorf("no %s event in %v", kind, typesOf(events))
		}
	}
	if len(usageOf(events)) != 1 {
		t.Errorf("%d usage events", len(usageOf(events)))
	}
	check(t, last(events), finishedWith("succeeded"))

	record := s.cli.Read()
	check(t, record.Starts[0].Argv, []string{"--version"})
	schema := schemaOf(record.Starts[1].Argv)
	// The exact argv: only Diwan's flags decide sandbox, approvals and config (docs/06 §3a).
	check(t, record.Starts[1].Argv, execArgs(s.run.Workdir, schema))
	// The prompt (task content, instructions included) arrives on stdin, never argv.
	check(t, strings.Join(record.Stdin, "\n"), prompt+codex.Note)
	for _, start := range record.Starts {
		if slices.Contains(start.Argv, prompt) {
			t.Error("the prompt is on the command line")
		}
	}
	if strings.HasPrefix(schema, s.run.Workdir) {
		t.Errorf("the schema %s is inside the worktree", schema)
	}
	if _, err := os.Stat(schema); !os.IsNotExist(err) {
		t.Errorf("the schema file is still there: %v", err)
	}
	// The version probe and the turn were both registered, and both are gone.
	check(t, len(s.run.Registered()), 2)
	allGone(t, s.run.Registered())
	if !slices.ContainsFunc(s.run.Output(), func(e contract.OutputEntry) bool { return strings.HasPrefix(e.Line, "{") }) {
		t.Error("the run log has no line of Codex's output")
	}
}

func TestTheFinalMessageSchemaIsAPrivateFileOutsideTheWorktreeWhileTheTurnRuns(t *testing.T) {
	s := launch(t, holdingTurn(t, "unused"), codex.Options{}, withPrompt())
	s.run.Until("activity")
	record, err := s.cli.Until(func(r contract.Record) bool { return len(execs(r)) > 0 }, 10*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	schema := schemaOf(execs(record)[0].Argv)
	info, err := os.Stat(schema)
	if err != nil {
		t.Fatal(err)
	}
	if info.Mode().Perm()&0o077 != 0 {
		t.Errorf("the schema file is %v: others can read it", info.Mode().Perm())
	}
	if strings.HasPrefix(schema, s.run.Workdir) {
		t.Errorf("the schema %s is inside the worktree", schema)
	}
	text := readFile(t, filepath.Dir(schema), filepath.Base(schema))
	var parsed struct {
		Required   []string       `json:"required"`
		Properties map[string]any `json:"properties"`
	}
	if err := json.Unmarshal(text, &parsed); err != nil || !slices.Equal(parsed.Required, []string{"status", "message"}) || len(parsed.Properties) != 2 {
		t.Fatalf("the schema is %s (%v)", text, err)
	}
	if err := s.adapter.Stop(s.run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	s.run.Rest()
	if _, err := os.Stat(filepath.Dir(schema)); !os.IsNotExist(err) {
		t.Errorf("the schema's folder is still there: %v", err)
	}
}

func TestQuestionAsksWaitsForSendResumesTheSameThreadWithTheAnswerThenFinishes(t *testing.T) {
	const reply = "Call it hello.txt."
	path := script(t, one(supported()),
		one(forFirstTurns()), turn(prompt, transcript(t, "question"), 0),
		one(forResumedTurns()), turn(reply, transcript(t, "answer"), 0))
	s := launch(t, path, codex.Options{}, withPrompt())
	question, ok := s.run.Until("question").(adapters.Question)
	if !ok || !strings.Contains(question.Text, "?") {
		t.Fatalf("the question is %+v", question)
	}
	if err := s.adapter.Send(s.run.Spec.RunID, reply); err != nil {
		t.Fatal(err)
	}
	events := append(s.run.Events(), s.run.Rest()...)
	// Codex reports the thread's running total; each usage event is that turn's share.
	check(t, usageOf(events), []adapters.Usage{
		{InputTokens: 1108, OutputTokens: 29, CacheTokens: 22656},
		{InputTokens: 258, OutputTokens: 28, CacheTokens: 23552},
	})
	check(t, last(events), finishedWith("succeeded"))

	starts := execs(s.cli.Read())
	check(t, len(starts), 2)
	thread, ok := codex.ParseLine(transcript(t, "question")[0])
	if !ok {
		t.Fatal("the capture has no thread")
	}
	argv := starts[1].Argv
	schema := schemaOf(argv)
	check(t, argv, append(execArgs(s.run.Workdir, schema)[:len(execArgs(s.run.Workdir, schema))-1], "resume", thread.ThreadID, "-"))
	check(t, lastLine(s.cli.Read()), reply)
}

func TestRateLimitedTheRealUsageLimitTranscriptEndsTheStreamWithoutFinished(t *testing.T) {
	path := script(t, one(supported()), turn(prompt, transcript(t, "rate-limited"), 1))
	s := launch(t, path, codex.Options{}, withPrompt())
	resetAt := time.Date(2026, time.November, 9, 4, 50, 0, 0, time.Local).UTC().Format("2006-01-02T15:04:05.000Z")
	events := s.run.Rest()
	check(t, typesOf(events), []string{"started", "rate_limited"})
	check(t, events[1], adapters.RateLimited{ResetAt: &resetAt})
}

func TestSignedOutANonRetryableErrorThatSaysToRunCodexLoginThenFailed(t *testing.T) {
	path := script(t, one(supported()), turn(prompt, transcript(t, "signed-out"), 1))
	events := launch(t, path, codex.Options{}, withPrompt()).run.Rest()
	check(t, events[len(events)-2:], []adapters.Event{
		adapters.AgentError{Message: "Codex isn’t signed in on this machine, or its sign-in has expired. Run `codex login` on this machine, then retry the run."},
		finishedWith("failed"),
	})
	// Codex's own retries (“Reconnecting… 2/5”) are not reported as errors of their own.
	check(t, countOf(events, "error"), 1)
}

func countOf(events []adapters.Event, eventType string) int {
	count := 0
	for _, event := range events {
		if event.EventType() == eventType {
			count++
		}
	}
	return count
}

func TestRefusesAnotherCodexCLIVersionWithAnActionableErrorBeforeRunningAnything(t *testing.T) {
	path := script(t, one(version("codex-cli 0.166.1")), turn(prompt, transcript(t, "command"), 0))
	s := launch(t, path, codex.Options{}, withPrompt())
	check(t, s.run.Rest(), []adapters.Event{
		adapters.AgentError{Message: "This machine has Codex CLI 0.166.1, and Diwan supports 0.167.0. Install it with `npm install -g @openai/codex@0.167.0`, then retry the run."},
		finishedWith("failed"),
	})
	check(t, execs(s.cli.Read()), []contract.Start(nil))
}

func TestSaysHowToInstallCodexWhenItIsNotOnPATH(t *testing.T) {
	adapter := codex.New(codex.Options{Executable: "codex-not-installed-for-diwan-tests"})
	events := contract.StartRun(t, adapter, withPrompt()).Rest()
	failure, ok := events[0].(adapters.AgentError)
	if !ok || failure.Retryable || !strings.Contains(failure.Message, "can’t find the Codex CLI") || !strings.Contains(failure.Message, "@openai/codex@0.167.0") {
		t.Fatalf("got %+v", events[0])
	}
	check(t, last(events), finishedWith("failed"))
}

func TestStopMidTurnEndsTheProcessGroupAndFinishesCancelled(t *testing.T) {
	s := launch(t, holdingTurn(t, "unused"), codex.Options{}, withPrompt())
	// The first activity comes from the held turn: Codex is mid-turn.
	s.run.Until("activity")
	if err := s.adapter.Stop(s.run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	check(t, last(s.run.Rest()), finishedWith("cancelled"))
	allGone(t, s.run.Registered())
}

func TestPauseMidTurnInterruptsCodexWithSIGINTAndEndsTheStreamWithoutFinished(t *testing.T) {
	// A long grace: only the interrupt itself can end the held turn quickly.
	s := launch(t, holdingTurn(t, "unused"), codex.Options{InterruptGrace: time.Minute}, withPrompt())
	s.run.Until("activity")
	began := time.Now()
	if err := s.adapter.Pause(s.run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	events := s.run.Rest()
	if contains(events, "finished") || contains(events, "error") {
		t.Fatalf("a pause ends the stream without finished or error: %v", typesOf(events))
	}
	if took := time.Since(began); took > 10*time.Second {
		t.Fatalf("the pause took %s", took)
	}
	allGone(t, s.run.Registered())
}

func TestAMessageSentMidTurnInterruptsTheTurnAndResumesTheThreadWithIt(t *testing.T) {
	const message = "Stop and write the test first."
	s := launch(t, holdingTurn(t, message), codex.Options{}, withPrompt())
	s.run.Until("activity")
	if err := s.adapter.Send(s.run.Spec.RunID, message); err != nil {
		t.Fatal(err)
	}
	events := s.run.Rest()
	starts := execs(s.cli.Read())
	check(t, len(starts), 2)
	if !slices.Contains(starts[1].Argv, "resume") {
		t.Errorf("the second turn is %q", starts[1].Argv)
	}
	check(t, lastLine(s.cli.Read()), message)
	check(t, last(events), finishedWith("succeeded"))
}

func TestAStopThatLandsWhileTheLastTurnsUsageIsDeliveredFinishesCancelledR1(t *testing.T) {
	adapter := newAdapter(t, contract.NewFakeCLI(t, finishing(t)), codex.Options{})
	events, _ := play(t, adapter, func(event adapters.Event) {
		if event.EventType() == "usage" {
			if err := adapter.Stop(playedRun); err != nil {
				t.Error(err)
			}
		}
	})
	check(t, last(events), finishedWith("cancelled"))
	check(t, finishedCount(events), 1)
}

func TestAMessageThatLandsWhileTheFinalSummaryIsDeliveredResumesTheThreadR1(t *testing.T) {
	const message = "Now list hidden files too."
	path := script(t, one(supported()),
		one(forFirstTurns()), turn(prompt, transcript(t, "command"), 0),
		one(forResumedTurns()), turn(message, transcript(t, "answer"), 0))
	cli := contract.NewFakeCLI(t, path)
	adapter := newAdapter(t, cli, codex.Options{})
	events, _ := play(t, adapter, func(event adapters.Event) {
		if a, ok := event.(adapters.Activity); ok && strings.HasPrefix(a.Summary, "`ls` lists") {
			if err := adapter.Send(playedRun, message); err != nil {
				t.Error(err)
			}
		}
	})
	starts := execs(cli.Read())
	check(t, len(starts), 2)
	if !slices.Contains(starts[1].Argv, "resume") {
		t.Errorf("the second turn is %q", starts[1].Argv)
	}
	check(t, lastLine(cli.Read()), message)
	check(t, finishedCount(events), 1)
	check(t, last(events), finishedWith("succeeded"))
}

// ignoringSIGINT is an executable that runs cli with SIGINT ignored, as a Codex that doesn't end
// its turn on an interrupt does: the setting is inherited by the program it starts.
func ignoringSIGINT(t *testing.T, cli *contract.FakeCLI) string {
	t.Helper()
	dir := t.TempDir()
	path := filepath.Join(dir, "codex")
	text := "#!/bin/sh\ntrap '' INT\nexec '" + cli.Executable + "' \"$@\"\n"
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	if err := root.WriteFile("codex", []byte(text), 0o700); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestAMessageSentMidTurnReachesACodexThatIgnoresSIGINTBoundedThenResumedR2(t *testing.T) {
	const message = "Stop and write the test first."
	cli := contract.NewFakeCLI(t, holdingTurn(t, message))
	adapter := codex.New(codex.Options{Executable: ignoringSIGINT(t, cli), InterruptGrace: 400 * time.Millisecond, TerminateGrace: 400 * time.Millisecond})
	run := contract.StartRun(t, adapter, withPrompt())
	run.Until("activity")
	began := time.Now()
	if err := adapter.Send(run.Spec.RunID, message); err != nil {
		t.Fatal(err)
	}
	events := run.Rest()
	took := time.Since(began)
	check(t, len(execs(cli.Read())), 2)
	check(t, lastLine(cli.Read()), message)
	check(t, last(events), finishedWith("succeeded"))
	// The interrupt was ignored, so only the grace period ended the turn; and it did end it.
	if took < 400*time.Millisecond || took > 10*time.Second {
		t.Fatalf("the message took %s to reach Codex", took)
	}
	allGone(t, run.Registered())
}

func TestStopWhileWaitingForAnAnswerAndTheAbortSignalFinishCancelled(t *testing.T) {
	path := script(t, one(supported()), turn(prompt, transcript(t, "question"), 0))
	stopped := launch(t, path, codex.Options{}, withPrompt())
	stopped.run.Until("question")
	if err := stopped.adapter.Stop(stopped.run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	check(t, last(stopped.run.Rest()), finishedWith("cancelled"))

	aborted := launch(t, path, codex.Options{}, withPrompt())
	aborted.run.Until("question")
	aborted.run.Abort()
	check(t, last(aborted.run.Rest()), finishedWith("cancelled"))
}

func TestHonoursStopAndPauseThatArriveBeforeAnythingStarted(t *testing.T) {
	stopped := launch(t, finishing(t), codex.Options{}, withPrompt())
	if err := stopped.adapter.Stop(stopped.run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	check(t, stopped.run.Rest(), []adapters.Event{finishedWith("cancelled")})

	paused := launch(t, finishing(t), codex.Options{}, withPrompt())
	if err := paused.adapter.Pause(paused.run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	check(t, paused.run.Rest(), []adapters.Event(nil))
	check(t, len(stopped.run.Registered())+len(paused.run.Registered()), 0)
	check(t, len(stopped.cli.Read().Starts)+len(paused.cli.Read().Starts), 0)
}

func TestThrowsForRunsItDoesNotKnow(t *testing.T) {
	adapter := codex.New(codex.Options{})
	const unknown = "00000000-0000-4000-8000-000000000000"
	for name, err := range map[string]error{
		"send":  adapter.Send(unknown, "hi"),
		"pause": adapter.Pause(unknown),
		"stop":  adapter.Stop(unknown),
	} {
		if err == nil || !strings.Contains(err.Error(), "no codex run") {
			t.Errorf("%s: %v", name, err)
		}
	}
}

func TestDetectInstalledVersionAndSignInStateWithOnlyTheAllowListedEnvironment(t *testing.T) {
	t.Setenv("CODEX_HOME", "/nonexistent/codex-home")
	t.Setenv(contract.RunnerEnvMarker, "runner")
	signedIn := contract.NewFakeCLI(t, script(t, one(supported()),
		one(step{"respond": step{"args": []string{"login", "status"}, "stdout": "Logged in using ChatGPT\n", "exit": 0}})))
	info := codex.New(codex.Options{Executable: signedIn.Executable}).Detect(context.Background())
	check(t, info, adapters.Info{ID: "codex", Installed: true, Version: "0.167.0", SignedIn: true})
	record := signedIn.Read()
	check(t, len(record.Starts), 2)
	for _, start := range record.Starts {
		if !slices.Contains(start.Env, "CODEX_HOME") || slices.Contains(start.Env, contract.RunnerEnvMarker) {
			t.Errorf("the probe's environment is %v", start.Env)
		}
	}

	for name, said := range map[string]struct {
		output string
		exit   int
	}{
		"signed out":                          {"Not logged in\n", 1},
		"a zero exit that says not logged in": {"Not logged in\n", 0},
		"a zero exit that says nothing":       {"\n", 0},
		"a failure":                           {"Logged in using ChatGPT\n", 1},
	} {
		signedOut := contract.NewFakeCLI(t, script(t, one(supported()),
			one(step{"respond": step{"args": []string{"login", "status"}, "stdout": said.output, "exit": said.exit}})))
		info := codex.New(codex.Options{Executable: signedOut.Executable}).Detect(context.Background())
		if !info.Installed || info.SignedIn {
			t.Errorf("%s: %+v", name, info)
		}
	}
}

func TestDetectReportsAMissingCLIAsNotInstalled(t *testing.T) {
	check(t, codex.New(codex.Options{Executable: "codex-not-installed-for-diwan-tests"}).Detect(context.Background()),
		adapters.Info{ID: "codex"})
	check(t, codex.New(codex.Options{Executable: filepath.Join(t.TempDir(), "codex")}).Detect(context.Background()),
		adapters.Info{ID: "codex"})
}

func TestPassesTheModelSandboxAndNetworkAccessThroughToCodex(t *testing.T) {
	s := launch(t, finishing(t), codex.Options{Model: "a-model", Sandbox: codex.ReadOnly, NetworkAccess: true}, withPrompt())
	s.run.Rest()
	argv := execs(s.cli.Read())[0].Argv
	at := slices.Index(argv, "--sandbox")
	check(t, argv[at:at+2], []string{"--sandbox", "read-only"})
	if !slices.Contains(argv, "sandbox_workspace_write.network_access=true") {
		t.Errorf("network access is not set in %q", argv)
	}
	check(t, argv[len(argv)-3:], []string{"--model", "a-model", "-"})
}

func TestAsksForItsHomeFolderOnlyAndNeverForAPIKeys(t *testing.T) {
	check(t, codex.New(codex.Options{}).EnvAllowlist(), []string{"CODEX_HOME"})
	check(t, codex.New(codex.Options{}).ID(), "codex")
	check(t, codex.New(codex.Options{}).Version(), "1.0.0+codex-cli.0.167.0")
}

func TestRefusesASecondStartOfTheSameRun(t *testing.T) {
	s := launch(t, finishing(t), codex.Options{}, withPrompt())
	if _, err := s.adapter.Start(context.Background(), s.run.Spec, s.run.Context); err == nil || !strings.Contains(err.Error(), "already going") {
		t.Fatalf("got %v", err)
	}
	s.run.Rest()
}

func TestAMessageDuringAPauseOrAStopIsRefused(t *testing.T) {
	s := launch(t, holdingTurn(t, "unused"), codex.Options{}, withPrompt())
	s.run.Until("activity")
	if err := s.adapter.Pause(s.run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	if err := s.adapter.Send(s.run.Spec.RunID, "hello"); err == nil || !strings.Contains(err.Error(), "ending") {
		t.Fatalf("got %v", err)
	}
	s.run.Rest()
}

// synthesised is a turn that ends with finalText as its last message.
func synthesised(t *testing.T, finalText string, exit int) []step {
	t.Helper()
	line := func(value object) string {
		data, err := json.Marshal(value)
		if err != nil {
			t.Fatal(err)
		}
		return string(data)
	}
	return turn(prompt, []string{
		line(object{"type": "thread.started", "thread_id": "019a0000-0000-7000-8000-000000000002"}),
		line(object{"type": "turn.started"}),
		line(completed(item("item_0", "agent_message", object{"text": finalText}))),
		line(object{"type": "turn.completed", "usage": object{"input_tokens": 3, "cached_input_tokens": 1, "output_tokens": 2}}),
	}, exit)
}

func TestTheFinalMessageIsTheSummaryWhateverItsShapeAndOnlyAQuestionAsksTheOwner(t *testing.T) {
	for name, c := range map[string]struct {
		final   string
		summary string
	}{
		"plain words":                         {"All set, nothing to change.", "All set, nothing to change."},
		"done under the schema":               {`{"status":"done","message":"All set."}`, "All set."},
		"a status the schema doesn't have":    {`{"status":"maybe","message":"x"}`, `{"status":"maybe","message":"x"}`},
		"a message of the wrong type":         {`{"status":"done","message":4}`, `{"status":"done","message":4}`},
		"a question with nothing to ask":      {`{"status":"question","message":"  "}`, ""},
		"JSON that is not an object":          {`["done"]`, `["done"]`},
		"an empty message, which is no final": {"   ", ""},
	} {
		t.Run(name, func(t *testing.T) {
			s := launch(t, script(t, one(supported()), synthesised(t, c.final, 0)), codex.Options{}, withPrompt())
			events := s.run.Rest()
			var summaries []string
			for _, event := range events {
				if a, ok := event.(adapters.Activity); ok {
					summaries = append(summaries, a.Summary)
				}
			}
			want := []string{c.summary}
			if c.summary == "" {
				want = nil
			}
			check(t, summaries, want)
			check(t, countOf(events, "question"), 0)
			check(t, last(events), finishedWith("succeeded"))
		})
	}
}

func TestATurnThatEndsWithoutATurnEventFailsTheRunWithItsExit(t *testing.T) {
	steps := turn(prompt, []string{`{"type":"thread.started","thread_id":"019a0000-0000-7000-8000-000000000003"}`, `{"type":"turn.started"}`}, 3)
	events := launch(t, script(t, one(supported()), steps), codex.Options{}, withPrompt()).run.Rest()
	check(t, events[1:], []adapters.Event{
		adapters.AgentError{Message: "Codex exited (exit code 3) before it finished its turn. The run log has its output.", Retryable: true},
		finishedWith("failed"),
	})
}

func TestAFailedTurnReportsCodexsMessageAsARetryableError(t *testing.T) {
	steps := turn(prompt, []string{
		`{"type":"thread.started","thread_id":"019a0000-0000-7000-8000-000000000004"}`,
		`{"type":"turn.failed","error":{"message":"Selected model is at capacity. Please try a different model."}}`,
	}, 1)
	events := launch(t, script(t, one(supported()), steps), codex.Options{}, withPrompt()).run.Rest()
	check(t, events[1:], []adapters.Event{
		adapters.AgentError{Message: "Codex stopped: Selected model is at capacity. Please try a different model.", Retryable: true},
		finishedWith("failed"),
	})
}

func TestTheLastErrorExplainsATurnThatEndedWithoutAnEndEvent(t *testing.T) {
	steps := turn(prompt, []string{
		`{"type":"thread.started","thread_id":"019a0000-0000-7000-8000-000000000005"}`,
		`{"type":"error","message":"You’ve hit your usage limit. Try again later."}`,
	}, 1)
	events := launch(t, script(t, one(supported()), steps), codex.Options{}, withPrompt()).run.Rest()
	check(t, events[1:], []adapters.Event{adapters.RateLimited{}})
}

func TestTheMessageOfAFailedTurnIsRedactedBeforeItIsCut(t *testing.T) {
	message := strings.Repeat("x", 990) + secret() + " tail"
	data, err := json.Marshal(object{"type": "turn.failed", "error": object{"message": message}})
	if err != nil {
		t.Fatal(err)
	}
	steps := turn(prompt, []string{`{"type":"thread.started","thread_id":"019a0000-0000-7000-8000-000000000006"}`, string(data)}, 1)
	s := launch(t, script(t, one(supported()), steps), codex.Options{}, contract.StartOptions{Prompt: prompt, Secrets: []string{secret()}})
	var failure adapters.AgentError
	for _, event := range s.run.Rest() {
		if e, ok := event.(adapters.AgentError); ok {
			failure = e
		}
	}
	if failure.Message == "" {
		t.Fatal("no error")
	}
	for at := 0; at+10 <= len(secret()); at++ {
		if strings.Contains(failure.Message, secret()[at:at+10]) {
			t.Fatalf("the error has a fragment of the secret: %q", secret()[at:at+10])
		}
	}
}

func TestACLIThatCantBeStartedAfterItsVersionWasCheckedFailsTheStream(t *testing.T) {
	// The version probe works, then the executable is gone: the stream fails, as for any
	// unexpected error.
	cli := contract.NewFakeCLI(t, finishing(t))
	adapter := newAdapter(t, cli, codex.Options{})
	run := contract.StartRun(t, adapter, contract.StartOptions{
		Prompt: prompt,
		OnRegister: func(_ *process.Agent, index int) {
			if index != 0 {
				return
			}
			// Once the probe is running, the file it was started from is no longer needed.
			if _, err := cli.Until(func(r contract.Record) bool { return len(r.Starts) > 0 }, 10*time.Second); err != nil {
				t.Error(err)
			}
			if err := os.Remove(cli.Executable); err != nil {
				t.Error(err)
			}
		},
	})
	for {
		_, ok, err := run.Next(contract.DefaultTimeout)
		if err != nil {
			if !strings.Contains(err.Error(), "can’t find the Codex CLI") {
				t.Fatalf("got %v", err)
			}
			return
		}
		if !ok {
			t.Fatal("the stream ended without failing")
		}
	}
}
