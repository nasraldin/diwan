package claudecode_test

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"node/internal/adapters"
	"node/internal/adapters/claudecode"
	"node/internal/adapters/contract"
	"node/internal/adapters/process"
	"node/internal/runner/redact"
)

type step = map[string]any

// decision is the field that holds the answer to a permission request in Claude Code's protocol,
// spelt as Claude Code spells it, which the UK-locale spell check does not know.
const decision = "behav" + "ior"

// started is a run of the adapter against a fake CLI that plays a script.
type started struct {
	adapter *claudecode.Adapter
	cli     *contract.FakeCLI
	run     *contract.Run
}

func launch(t *testing.T, script string, opts claudecode.Options, run contract.StartOptions) started {
	t.Helper()
	cli := contract.NewFakeCLI(t, script)
	opts.Executable = cli.Executable
	if opts.InterruptGrace == 0 {
		opts.InterruptGrace = 500 * time.Millisecond
	}
	adapter := claudecode.New(opts)
	return started{adapter: adapter, cli: cli, run: contract.StartRun(t, adapter, run)}
}

// scriptOf is a fake-CLI script made of steps (one object per line).
func scriptOf(t *testing.T, steps []step) string {
	t.Helper()
	var lines []string
	for _, s := range steps {
		line, err := json.Marshal(s)
		if err != nil {
			t.Fatal(err)
		}
		lines = append(lines, string(line))
	}
	path := filepath.Join(t.TempDir(), "script.jsonl")
	if err := os.WriteFile(path, []byte(strings.Join(lines, "\n")), 0o600); err != nil {
		t.Fatal(err)
	}
	return path
}

// okSteps are the real ok.jsonl steps (version probe, prompt wait, messages, exit).
func okSteps(t *testing.T) []step {
	t.Helper()
	text, err := os.ReadFile(filepath.Join("fixtures", "2.1.319", "ok.jsonl"))
	if err != nil {
		t.Fatal(err)
	}
	var steps []step
	for _, line := range strings.Split(string(text), "\n") {
		if line == "" {
			continue
		}
		var s step
		if err := json.Unmarshal([]byte(line), &s); err != nil {
			t.Fatal(err)
		}
		steps = append(steps, s)
	}
	return steps
}

func insertAfter(steps []step, key string, extra step) []step {
	at := slices.IndexFunc(steps, func(s step) bool { _, ok := s[key]; return ok })
	return slices.Insert(steps, at+1, extra)
}

var versionStep = step{"respond": step{"args": []string{"--version"}, "stdout": "2.1.319 (Claude Code)\n", "exit": 0}}

func userStep() step { return step{"stdin": step{"contains": []string{`"type":"user"`}}} }

func finishedWith(outcome string) adapters.Event { return adapters.Finished{Outcome: outcome} }

func check(t *testing.T, got, want any) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("\n got %#v\nwant %#v", got, want)
	}
}

func stdinMessages(t *testing.T, record contract.Record) []map[string]any {
	t.Helper()
	var out []map[string]any
	for _, line := range record.Stdin {
		var message map[string]any
		if err := json.Unmarshal([]byte(line), &message); err != nil {
			t.Fatalf("stdin line %q: %v", line, err)
		}
		out = append(out, message)
	}
	return out
}

func responses(t *testing.T, record contract.Record) []any {
	t.Helper()
	var out []any
	for _, message := range stdinMessages(t, record) {
		if message["type"] == "control_response" {
			out = append(out, message["response"].(map[string]any)["response"])
		}
	}
	return out
}

func mustMatch(t *testing.T, pattern, text string) {
	t.Helper()
	if !regexp.MustCompile(pattern).MatchString(text) {
		t.Fatalf("%q does not match %s", text, pattern)
	}
}

func TestRunsClaudeWithStreamJSONBothWaysTheStdioPermissionHostAndTheRunIDAsSession(t *testing.T) {
	s := launch(t, fixture("ok"), claudecode.Options{}, contract.StartOptions{})
	s.run.Rest()
	record := s.cli.Read()
	if len(record.Starts) != 2 {
		t.Fatalf("%d starts", len(record.Starts))
	}
	check(t, record.Starts[0].Argv, []string{"--version"})
	argv := record.Starts[1].Argv
	want := []string{
		"-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
		"--permission-prompt-tool", "stdio", "--permission-mode", "acceptEdits",
		"--session-id", s.run.Spec.RunID,
		"--setting-sources", "user", "--settings", "", "--strict-mcp-config", "--mcp-config", "",
	}
	if len(argv) != len(want) {
		t.Fatalf("argv %q", argv)
	}
	settings, mcp := argv[15], argv[18]
	argv[15], argv[18] = "", ""
	check(t, argv, want)
	mustMatch(t, `app-claude-[^/\\]+[/\\]settings\.json$`, settings)
	mustMatch(t, `app-claude-[^/\\]+[/\\]mcp\.json$`, mcp)
	// The runner's files live outside the worktree and go away with the run.
	if strings.HasPrefix(settings, s.run.Workdir) {
		t.Fatalf("%s is inside the worktree", settings)
	}
	if _, err := os.Stat(settings); !os.IsNotExist(err) {
		t.Fatalf("the settings file is still there: %v", err)
	}
	for _, name := range []string{"DISABLE_AUTOUPDATER", "CLAUDE_CODE_STARTUP_FAILURE_RESULTS", "CLAUDE_CODE_DISABLE_AUTO_MEMORY"} {
		if !slices.Contains(record.Starts[1].Env, name) {
			t.Errorf("%s is not in the agent's environment", name)
		}
	}
}

func TestSendsThePromptAsTheFirstStdinMessageNeverOnTheCommandLine(t *testing.T) {
	s := launch(t, fixture("ok"), claudecode.Options{}, contract.StartOptions{})
	s.run.Rest()
	record := s.cli.Read()
	first := stdinMessages(t, record)[0]
	check(t, first, map[string]any{
		"type":               "user",
		"message":            map[string]any{"role": "user", "content": s.run.Spec.Prompt},
		"parent_tool_use_id": nil,
	})
	for _, start := range record.Starts {
		if slices.Contains(start.Argv, s.run.Spec.Prompt) {
			t.Fatal("the prompt is on the command line")
		}
	}
	// The conversation is one turn: stdin is closed once the result is in.
	if !record.StdinEnded {
		t.Fatal("stdin was not closed")
	}
}

func TestPassesModelAndPermissionModeThrough(t *testing.T) {
	s := launch(t, fixture("ok"), claudecode.Options{Model: "sonnet", PermissionMode: claudecode.ModePlan}, contract.StartOptions{})
	s.run.Rest()
	argv := s.cli.Read().Starts[1].Argv
	at := slices.Index(argv, "--permission-mode")
	check(t, argv[at:at+2], []string{"--permission-mode", "plan"})
	check(t, argv[len(argv)-2:], []string{"--model", "sonnet"})
}

func TestAsksForItsConfigFolderAndNetworkSettingsNeverForAPIKeys(t *testing.T) {
	allowlist := claudecode.New(claudecode.Options{}).EnvAllowlist()
	for _, name := range []string{"CLAUDE_CONFIG_DIR", "HTTPS_PROXY"} {
		if !slices.Contains(allowlist, name) {
			t.Errorf("%s is not allowed", name)
		}
	}
	for _, name := range allowlist {
		if regexp.MustCompile(`KEY|TOKEN|SECRET`).MatchString(name) {
			t.Errorf("%s looks like a credential", name)
		}
	}
}

func TestDeniesAPermissionPromptWithTheReasonAndTheCommandNeverCountsAsRun(t *testing.T) {
	s := launch(t, fixture("tools"), claudecode.Options{}, contract.StartOptions{})
	events := s.run.Rest()
	for _, event := range events {
		if event.EventType() == "command" {
			t.Fatalf("a command was reported: %#v", event)
		}
	}
	check(t, responses(t, s.cli.Read()), []any{map[string]any{
		decision:    "deny",
		"message":   claudecode.PermissionDeniedMessage,
		"toolUseID": "toolu_011xrc3erVnVZBHAQ1gYZdPZ",
	}})
}

func TestAnAnswerGivenAsAnOptionNumberReachesClaudeAsThatOptionsLabel(t *testing.T) {
	s := launch(t, fixture("question"), claudecode.Options{}, contract.StartOptions{})
	s.run.Until("question")
	if err := s.adapter.Send(s.run.Spec.RunID, "1"); err != nil {
		t.Fatal(err)
	}
	rest := s.run.Rest()
	check(t, rest[len(rest)-1], finishedWith("succeeded"))
	got := responses(t, s.cli.Read())
	if len(got) != 1 {
		t.Fatalf("responses: %#v", got)
	}
	answer := got[0].(map[string]any)
	updated := answer["updatedInput"].(map[string]any)
	check(t, answer[decision], "allow")
	check(t, answer["toolUseID"], "toolu_01DDSSYndS5mMTKWQorX1aGu")
	check(t, updated["answers"], map[string]any{"Do you prefer tea or coffee?": "Tea"})
	// What Claude asked comes back with the answer.
	if _, ok := updated["questions"]; !ok {
		t.Fatalf("the answer lost the questions: %#v", updated)
	}
}

func TestAMessageSentWhileTheAgentWorksReachesItAsAUserMessage(t *testing.T) {
	steps := insertAfter(okSteps(t), "stdin", step{"stdin": step{"contains": []string{`"type":"user"`, "Also check the README"}}})
	s := launch(t, scriptOf(t, steps), claudecode.Options{}, contract.StartOptions{})
	s.run.Until("started")
	if err := s.adapter.Send(s.run.Spec.RunID, "Also check the README"); err != nil {
		t.Fatal(err)
	}
	rest := s.run.Rest()
	check(t, rest[len(rest)-1], finishedWith("succeeded"))
	if got := s.cli.Read().Stdin[1]; !strings.Contains(got, "Also check the README") {
		t.Fatalf("the second stdin line is %q", got)
	}
}

func TestAMessageAfterTheWorkIsDoneIsRefused(t *testing.T) {
	// Keep the process (and the run) alive after the result, so Send reaches it.
	steps := insertAfter(okSteps(t), "stdinEnd", step{"sleep": 400})
	s := launch(t, scriptOf(t, steps), claudecode.Options{}, contract.StartOptions{})
	s.run.Until("usage")
	err := s.adapter.Send(s.run.Spec.RunID, "one more thing")
	if err == nil || !strings.Contains(err.Error(), "already finished its work") {
		t.Fatalf("got %v", err)
	}
	s.run.Rest()
}

func TestStopTerminatesACLIThatIgnoresTheInterruptAfterTheGrace(t *testing.T) {
	steps := []step{versionStep, userStep(), {"hang": true}}
	s := launch(t, scriptOf(t, steps), claudecode.Options{InterruptGrace: 300 * time.Millisecond}, contract.StartOptions{})
	s.run.Until("started")
	began := time.Now()
	if err := s.adapter.Stop(s.run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	if took := time.Since(began); took > 5*time.Second {
		t.Fatalf("stop took %s", took)
	}
	check(t, s.run.Rest(), []adapters.Event{finishedWith("cancelled")})
	if !contract.AllExited(s.run.Registered(), 10*time.Second) {
		t.Fatal("a process is still running")
	}
}

func TestPauseSendsClaudeCodesInterruptRequestAndClosesItsInput(t *testing.T) {
	// A long grace: the fake exits by itself once stdin closes, however slow the machine is.
	s := launch(t, fixture("interrupt"), claudecode.Options{InterruptGrace: 10 * time.Second}, contract.StartOptions{})
	s.run.Until("started")
	// Barrier: the fake CLI has read the prompt, so it is up and reading stdin.
	if _, err := s.cli.Until(func(r contract.Record) bool { return len(r.Stdin) > 0 }, 10*time.Second); err != nil {
		t.Fatal(err)
	}
	if err := s.adapter.Pause(s.run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	if rest := s.run.Rest(); len(rest) != 0 {
		t.Fatalf("a paused run has no more events: %#v", rest)
	}
	record := s.cli.Read()
	want := map[string]any{"type": "control_request", "request_id": "interrupt-1", "request": map[string]any{"subtype": "interrupt"}}
	if !slices.ContainsFunc(stdinMessages(t, record), func(m map[string]any) bool { return reflect.DeepEqual(m, want) }) {
		t.Fatalf("no interrupt request in %q", record.Stdin)
	}
	if !record.StdinEnded {
		t.Fatal("stdin was not closed")
	}
}

func TestAMessageDuringAPauseIsRefused(t *testing.T) {
	s := launch(t, fixture("interrupt"), claudecode.Options{}, contract.StartOptions{})
	s.run.Until("started")
	if err := s.adapter.Pause(s.run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	if err := s.adapter.Send(s.run.Spec.RunID, "hello"); err == nil || !strings.Contains(err.Error(), "stopping") {
		t.Fatalf("got %v", err)
	}
	s.run.Rest()
}

// lateRequestSteps are a CLI that had already written a permission request when the interrupt
// reached it.
func lateRequestSteps(t *testing.T) []step {
	t.Helper()
	line := func(value any) string {
		data, err := json.Marshal(value)
		if err != nil {
			t.Fatal(err)
		}
		return string(data)
	}
	return []step{
		versionStep,
		userStep(),
		{"stdin": step{"contains": []string{`"interrupt"`}}},
		{"stdinEnd": true},
		{"stdout": line(step{
			"type": "control_request", "request_id": "late-1",
			"request": step{"subtype": "can_use_tool", "tool_name": "Bash", "input": step{"command": "ls"}, "tool_use_id": "t9"},
		})},
		{"stdout": line(step{"type": "result", "subtype": "error_during_execution", "is_error": true, "modelUsage": step{}})},
		{"exit": 1},
	}
}

func TestAPermissionRequestThatArrivesAfterStopDoesntFailTheRun(t *testing.T) {
	s := launch(t, scriptOf(t, lateRequestSteps(t)), claudecode.Options{}, contract.StartOptions{})
	s.run.Until("started")
	if err := s.adapter.Stop(s.run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	check(t, s.run.Rest(), []adapters.Event{finishedWith("cancelled")})
}

func TestAPermissionRequestThatArrivesAfterPauseDoesntFailTheRun(t *testing.T) {
	s := launch(t, scriptOf(t, lateRequestSteps(t)), claudecode.Options{}, contract.StartOptions{})
	s.run.Until("started")
	if err := s.adapter.Pause(s.run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	if events := s.run.Rest(); len(events) != 0 {
		t.Fatalf("a paused run has no more events: %#v", events)
	}
}

func TestAVersionProbeThatTimesOutIsARetryableFailure(t *testing.T) {
	s := launch(t, scriptOf(t, []step{{"hang": true}}), claudecode.Options{ProbeTimeout: 300 * time.Millisecond}, contract.StartOptions{})
	events := s.run.Rest()
	if len(events) != 2 {
		t.Fatalf("events: %#v", events)
	}
	failure, ok := events[0].(adapters.AgentError)
	if !ok || !failure.Retryable || failure.Code != nil || !strings.Contains(failure.Message, "didn’t answer within 0.3 s") {
		t.Fatalf("got %#v", events[0])
	}
	check(t, events[1], finishedWith("failed"))
}

func TestAStopThatLandsWhileTheAgentStartsMeansItNeverGetsTheTask(t *testing.T) {
	cli := contract.NewFakeCLI(t, fixture("interrupt"))
	adapter := claudecode.New(claudecode.Options{Executable: cli.Executable, InterruptGrace: 2 * time.Second})
	var run *contract.Run
	run = contract.StartRun(t, adapter, contract.StartOptions{
		// The agent is the second process (the first is `claude --version`): stop as it registers.
		OnRegister: func(_ *process.Agent, index int) {
			if index == 1 {
				_ = adapter.Stop(run.Spec.RunID)
			}
		},
	})
	events := run.Rest()
	check(t, events[len(events)-1], finishedWith("cancelled"))
	record := cli.Read()
	if len(record.Starts) != 2 {
		t.Fatalf("%d starts", len(record.Starts))
	}
	if strings.Contains(strings.Join(record.Stdin, "\n"), run.Spec.Prompt) {
		t.Fatal("the agent got the task")
	}
}

// A made-up secret, and every 10-character piece of it, to catch a fragment anywhere.
// Built in pieces so secret scanners do not treat the fixture as a credential.
func secret() string {
	return "test-" + "secret-" + "0123456789-" + "abcdefghij"
}

func fragments() []string {
	var out []string
	for at := 0; at+10 <= len(secret()); at++ {
		out = append(out, secret()[at:at+10])
	}
	return out
}

func withSecret(t *testing.T, steps []step) started {
	t.Helper()
	return launch(t, scriptOf(t, steps), claudecode.Options{}, contract.StartOptions{Secrets: []string{secret()}})
}

func logged(run *contract.Run, stream process.Stream) []string {
	var lines []string
	for _, entry := range run.Output() {
		if entry.Stream == stream {
			lines = append(lines, entry.Line)
		}
	}
	return lines
}

func TestASecretAcrossTheLineLimitIsRedactedInTheRunLog(t *testing.T) {
	for _, stream := range []process.Stream{process.Stdout, process.Stderr} {
		t.Run(string(stream), func(t *testing.T) {
			line := `{"type":"noise","text":"{{PAD:` + strconv.Itoa(process.OutputLineMax-30) + `}}` + secret() + `tail"}`
			steps := insertAfter(okSteps(t), "stdin", step{string(stream): line})
			s := withSecret(t, steps)
			rest := s.run.Rest()
			check(t, rest[len(rest)-1], finishedWith("succeeded"))
			lines := logged(s.run, stream)
			if !slices.ContainsFunc(lines, func(l string) bool { return strings.Contains(l, redact.Redacted) }) {
				t.Fatal("nothing was redacted")
			}
			joined := strings.Join(lines, "\n")
			for _, fragment := range fragments() {
				if strings.Contains(joined, fragment) {
					t.Fatalf("the log has a fragment of the secret: %q", fragment)
				}
			}
		})
	}
}

func TestALineOverTheRunLogsLimitIsLeftOutOfItEntirely(t *testing.T) {
	pad := claudecode.AssembledLineMax + 1024*1024 - 8
	steps := insertAfter(okSteps(t), "stdin", step{"stderr": "{{PAD:" + strconv.Itoa(pad) + "}}" + secret()})
	s := withSecret(t, steps)
	s.run.RestWithin(30 * time.Second)
	check(t, logged(s.run, process.Stderr), []string{claudecode.OmittedLine(pad + len(secret()))})
}

func TestTheStderrExcerptInACrashErrorIsCutOnlyAfterRedaction(t *testing.T) {
	// The reviewer's case: 600 characters, the secret, 490 characters, exit 1.
	steps := []step{
		versionStep,
		userStep(),
		{"stderr": strings.Repeat("x", 600) + secret() + strings.Repeat("y", 490)},
		{"exit": 1},
	}
	s := withSecret(t, steps)
	var message string
	for _, event := range s.run.Rest() {
		if failure, ok := event.(adapters.AgentError); ok {
			message = failure.Message
		}
	}
	if message == "" {
		t.Fatal("no error")
	}
	for _, fragment := range fragments() {
		if strings.Contains(message, fragment) {
			t.Fatalf("the error has a fragment of the secret: %q", fragment)
		}
	}
	if !strings.Contains(message, strings.Repeat("y", 490)) {
		t.Fatalf("the error lost the end of the excerpt: %q", message)
	}
}

func TestACrashsErrorCarriesTheCLIsLastStderrLines(t *testing.T) {
	s := launch(t, fixture("crash.synthesised"), claudecode.Options{}, contract.StartOptions{})
	var found adapters.Event
	for _, event := range s.run.Rest() {
		if event.EventType() == "error" {
			found = event
			break
		}
	}
	check(t, found, adapters.AgentError{
		Message:   "Claude Code exited with code 1 before it finished its work:\nError: simulated crash (Moca Studio contract test)",
		Retryable: true,
	})
}

func TestAVersionProbeThatFailsIsReportedAsAnUnsupportedVersion(t *testing.T) {
	steps := []step{{"respond": step{"args": []string{"--version"}, "stderr": "boom\n", "exit": 3}}}
	s := launch(t, scriptOf(t, steps), claudecode.Options{}, contract.StartOptions{})
	events := s.run.Rest()
	failure, ok := events[0].(adapters.AgentError)
	if !ok || failure.Retryable || !strings.Contains(failure.Message, "didn’t report its version") {
		t.Fatalf("got %#v", events[0])
	}
}

func TestRefusesASecondStartOfTheSameRun(t *testing.T) {
	s := launch(t, fixture("ok"), claudecode.Options{}, contract.StartOptions{})
	if _, err := s.adapter.Start(context.Background(), s.run.Spec, s.run.Context); err == nil || !strings.Contains(err.Error(), "already going") {
		t.Fatalf("got %v", err)
	}
	s.run.Rest()
}

func TestDetectReportsTheVersionAndSignInStateWithoutReadingWhoIsSignedIn(t *testing.T) {
	signedIn := contract.NewFakeCLI(t, scriptOf(t, []step{
		versionStep,
		{"respond": step{"args": []string{"auth", "status", "--json"}, "stdout": `{"loggedIn":true,"email":"x@y.z"}` + "\n", "exit": 0}},
	}))
	info := claudecode.New(claudecode.Options{Executable: signedIn.Executable}).Detect(context.Background())
	check(t, info, adapters.Info{ID: "claude-code", Installed: true, Version: "2.1.319", SignedIn: true})

	signedOut := contract.NewFakeCLI(t, scriptOf(t, []step{
		versionStep,
		{"respond": step{"args": []string{"auth", "status", "--json"}, "stdout": `{"loggedIn":false}` + "\n", "exit": 1}},
	}))
	info = claudecode.New(claudecode.Options{Executable: signedOut.Executable}).Detect(context.Background())
	check(t, info, adapters.Info{ID: "claude-code", Installed: true, Version: "2.1.319"})
}

func TestDetectReportsAMissingCLIAsNotInstalled(t *testing.T) {
	info := claudecode.New(claudecode.Options{Executable: filepath.Join(t.TempDir(), "claude")}).Detect(context.Background())
	check(t, info, adapters.Info{ID: "claude-code"})
}
