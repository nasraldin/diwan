// Package contract is the suite every agent adapter passes (docs/13 §6, docs/16 §3: "every
// adapter implements Adapter and passes the shared contract suite"). It runs the adapter against
// a scripted fake CLI that replays transcripts of the real CLI, so it is fast, free and runs in
// CI. It is test code: only _test.go files import it.
//
// The suite is adapter-agnostic: it knows only adapters.Adapter, the run events and the fake CLI.
// Each adapter brings transcripts of its own CLI as fake-CLI scripts (real captures where
// possible) and says what they must produce.
package contract

import (
	"context"
	"encoding/json"
	"fmt"
	"reflect"
	"regexp"
	"slices"
	"strings"
	"testing"
	"time"

	"node/internal/adapters"
	"node/internal/adapters/process"
)

// Subject is one adapter under the shared contract.
type Subject struct {
	// Name is shown in the test names.
	Name string
	// MakeAdapter is the adapter under test, running executable instead of its real CLI. Keep
	// its grace periods short (a second or less) so the cancel and pause cases run fast.
	MakeAdapter func(executable string) adapters.Adapter
	Scenarios   Scenarios
}

// Want is a partial event: what an expected event must satisfy.
type Want struct {
	Describe string
	Match    func(adapters.Event) bool
}

// Exactly wants an event equal to event.
func Exactly(event adapters.Event) Want {
	return Want{
		Describe: fmt.Sprintf("%T%+v", event, event),
		Match:    func(got adapters.Event) bool { return reflect.DeepEqual(got, event) },
	}
}

// ActivityStartingWith wants an activity whose summary starts with prefix.
func ActivityStartingWith(prefix string) Want {
	return Want{
		Describe: fmt.Sprintf("an activity starting with %q", prefix),
		Match: func(got adapters.Event) bool {
			activity, ok := got.(adapters.Activity)
			return ok && strings.HasPrefix(activity.Summary, prefix)
		},
	}
}

// Scenarios are the transcripts, as fake-CLI script paths, and what each must produce.
type Scenarios struct {
	// Finish is a run that does a little and finishes successfully. The prompt (Prompt) must
	// reach the CLI (argv or stdin), and the script should check that it was sent.
	Finish string
	// Activity is agent activity; Expect lists events that must appear in this order (partial
	// match).
	Activity struct {
		Script string
		Expect []Want
	}
	// Question is the agent asking the owner a question, waiting for Answer (the script should
	// check that it arrived), then finishing successfully. Nil only for a CLI with no way to
	// ask the owner while it runs; the cases that need it are then skipped, visibly.
	Question *struct {
		Script string
		Answer string
		// Text must be part of the question's text.
		Text string
	}
	// Usage must make exactly these usage events, in order: each is the usage since the
	// previous one. The script must report usage at least twice (two turns, or cumulative totals
	// that grow), so the delta rule is really exercised.
	Usage struct {
		Script string
		Expect []adapters.Usage
		// Answer is, for a CLI that reports usage once per turn and can only start another turn
		// when the owner answers (Codex), the answer the suite sends when the script asks a
		// question.
		Answer string
	}
	// RateLimited is the provider's usage limit: rate_limited, then the stream ends without
	// finished. ResetAt is the reset time, or nil.
	RateLimited struct {
		Script  string
		ResetAt *string
	}
	// AgentError is the agent reporting a failure (signed out, say): an error, then finished
	// with outcome failed.
	AgentError struct {
		Script    string
		Retryable bool
	}
	// Crash is the CLI exiting with an error code and no final result.
	Crash string
	// MalformedLine is a successful run whose output has a line that is not protocol (not JSON).
	MalformedLine string
	// LongLine is a successful run with one stdout line longer than the process package's line
	// limit (1 MiB), so it arrives in cut pieces; Expect is the event that line makes.
	LongLine struct {
		Script string
		Expect Want
	}
	// Cancel is a run that keeps going until it is stopped (Stop, or the run's context).
	Cancel string
	// CancelUnresponsive is a CLI that ignores every polite request to stop (hang): stop must
	// still end it.
	CancelUnresponsive string
	// Pause is a run that keeps going until it is paused.
	Pause string
	// UnsupportedVersion is the CLI reporting a version the adapter does not support; empty when
	// it pins none.
	UnsupportedVersion string
}

const missingCLI = "/nonexistent/contract/agent-cli"

var uuidPattern = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)

var (
	succeeded = adapters.Finished{Outcome: "succeeded"}
	failed    = adapters.Finished{Outcome: "failed"}
	cancelled = adapters.Finished{Outcome: "cancelled"}
)

// Suite runs the contract against one adapter. Call it from that adapter's test file, whose
// TestMain calls RunAsFakeCLI first. claudecode's contract_test.go is a complete example.
func Suite(t *testing.T, subject Subject) {
	t.Helper()
	s := suite{subject: subject, scenarios: subject.Scenarios}
	for _, c := range []struct {
		name string
		run  func(*testing.T)
	}{
		{"start: reports `started` first and runs the CLI in the worktree with the run's environment only", s.start},
		{"start: every process it started is registered and gone when the stream ends", s.registeredAndGone},
		{"start: writes the CLI's raw output to the run log", s.writesTheRunLog},
		{"activity: translates the agent's work into activity events, in order", s.activity},
		{"question: asks the owner, takes the answer through Send(), and carries on", s.question},
		{"question: a stop while a question is open cancels the run", s.stopDuringQuestion},
		{"usage: reports token counts and cost as usage events (deltas that sum to the run's total)", s.usage},
		{"rate_limited: reports the limit with its reset time and ends without finished", s.rateLimited},
		{"finish: ends with finished { succeeded } and nothing after it", s.finish},
		{"finish: an error the agent reports ends the run failed, with the reason", s.agentError},
		{"failure: a CLI that isn't installed fails the run with an actionable, non-retryable error", s.missingCLI},
		{"failure: an unsupported CLI version fails the run before the agent gets the task", s.unsupportedVersion},
		{"failure: a CLI that crashes without finishing fails the run", s.crash},
		{"failure: a line that isn't protocol is logged and skipped, not fatal", s.malformedLine},
		{"failure: a line longer than the line limit (cut pieces) is put back together", s.longLine},
		{"cancel: Stop() ends the agent and the stream with finished { cancelled }", s.stop},
		{"cancel: Stop() ends a CLI that ignores it, after the adapter's grace period", s.stopUnresponsive},
		{"cancel: cancelling the run's context ends it the same way", s.abort},
		{"cancel: a stop before the stream is read means the agent never starts", s.stopBeforeReading},
		{"pause: Pause() ends the agent and the stream without finished", s.pause},
		{"send, pause and stop for a run the adapter doesn't know fail", s.unknownRun},
	} {
		t.Run(c.name, c.run)
	}
}

type suite struct {
	subject   Subject
	scenarios Scenarios
}

// begin starts a run of the adapter against the fake CLI playing script.
func (s suite) begin(t *testing.T, script string) (*Run, *FakeCLI, adapters.Adapter) {
	t.Helper()
	cli := NewFakeCLI(t, script)
	adapter := s.subject.MakeAdapter(cli.Executable)
	return StartRun(t, adapter, StartOptions{}), cli, adapter
}

func last(events []adapters.Event) adapters.Event {
	if len(events) == 0 {
		return nil
	}
	return events[len(events)-1]
}

func has(events []adapters.Event, eventType string) bool {
	return slices.ContainsFunc(events, func(e adapters.Event) bool { return e.EventType() == eventType })
}

func expectLast(t *testing.T, events []adapters.Event, want adapters.Event) {
	t.Helper()
	if got := last(events); !reflect.DeepEqual(got, want) {
		t.Fatalf("the last event is %+v, want %+v (events: %s)", got, want, types(events))
	}
}

func expectExited(t *testing.T, run *Run) {
	t.Helper()
	if !AllExited(run.Registered(), 5*time.Second) {
		t.Fatal("a process the adapter started is still running")
	}
}

func (s suite) start(t *testing.T) {
	run, cli, adapter := s.begin(t, s.scenarios.Finish)
	first, ok, err := run.Next(DefaultTimeout)
	if err != nil || !ok {
		t.Fatalf("no first event: %v", err)
	}
	started, isStarted := first.(adapters.Started)
	if !isStarted || started.Adapter != adapter.ID() || !strings.Contains(started.AdapterVersion, adapter.Version()) {
		t.Fatalf("the first event is %+v, want started for %s %s", first, adapter.ID(), adapter.Version())
	}
	run.Rest()
	record := cli.Read()
	if len(record.Starts) == 0 {
		t.Fatal("the CLI was never started")
	}
	for _, start := range record.Starts {
		if start.Cwd != run.Workdir {
			t.Fatalf("the CLI ran in %s, want the worktree %s", start.Cwd, run.Workdir)
		}
		if !slices.Contains(start.Env, RunEnvMarker) || slices.Contains(start.Env, RunnerEnvMarker) {
			t.Fatalf("the CLI's environment is %v: it must have %s and not %s", start.Env, RunEnvMarker, RunnerEnvMarker)
		}
	}
	if !strings.Contains(record.Sent(), Prompt) {
		t.Fatal("the prompt never reached the CLI")
	}
	// Every process the CLI was started as was registered, and nothing else was.
	var registered, started2 []int
	for _, agent := range run.Registered() {
		registered = append(registered, agent.PID)
	}
	for _, start := range record.Starts {
		started2 = append(started2, start.PID)
	}
	slices.Sort(registered)
	slices.Sort(started2)
	if !slices.Equal(registered, started2) {
		t.Fatalf("registered processes %v, but the CLI was started as %v", registered, started2)
	}
}

func (s suite) registeredAndGone(t *testing.T) {
	run, _, _ := s.begin(t, s.scenarios.Finish)
	run.Rest()
	expectExited(t, run)
}

func (s suite) writesTheRunLog(t *testing.T) {
	run, _, _ := s.begin(t, s.scenarios.Finish)
	run.Rest()
	if !slices.ContainsFunc(run.Output(), func(e OutputEntry) bool { return e.Stream == process.Stdout }) {
		t.Fatal("nothing from stdout reached the run log")
	}
}

func (s suite) activity(t *testing.T) {
	run, _, _ := s.begin(t, s.scenarios.Activity.Script)
	events := run.Rest()
	from := 0
	for _, want := range s.scenarios.Activity.Expect {
		index := slices.IndexFunc(events[from:], want.Match)
		if index < 0 {
			t.Fatalf("expected %s after event %d in %+v", want.Describe, from, events)
		}
		from += index + 1
	}
	expectLast(t, events, succeeded)
}

func (s suite) question(t *testing.T) {
	question := s.scenarios.Question
	if question == nil {
		t.Skip("the CLI has no way to ask the owner while it runs")
	}
	run, cli, adapter := s.begin(t, question.Script)
	asked, isQuestion := run.Until("question").(adapters.Question)
	if !isQuestion || !uuidPattern.MatchString(asked.QuestionID) {
		t.Fatalf("the question is %+v: its id must be a UUID", asked)
	}
	if !strings.Contains(asked.Text, question.Text) {
		t.Fatalf("the question reads %q, want it to contain %q", asked.Text, question.Text)
	}
	if err := adapter.Send(run.Spec.RunID, question.Answer); err != nil {
		t.Fatal(err)
	}
	expectLast(t, run.Rest(), succeeded)
	if !strings.Contains(strings.Join(cli.Read().Stdin, "\n"), question.Answer) {
		t.Fatalf("the answer %q never reached the CLI", question.Answer)
	}
}

func (s suite) stopDuringQuestion(t *testing.T) {
	question := s.scenarios.Question
	if question == nil {
		t.Skip("the CLI has no way to ask the owner while it runs")
	}
	run, _, adapter := s.begin(t, question.Script)
	run.Until("question")
	if err := adapter.Stop(run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	expectLast(t, run.Rest(), cancelled)
	expectExited(t, run)
}

func (s suite) usage(t *testing.T) {
	run, _, adapter := s.begin(t, s.scenarios.Usage.Script)
	if answer := s.scenarios.Usage.Answer; answer != "" {
		run.Until("question")
		if err := adapter.Send(run.Spec.RunID, answer); err != nil {
			t.Fatal(err)
		}
	}
	run.Rest()
	var got []adapters.Usage
	for _, event := range run.Events() {
		if usage, ok := event.(adapters.Usage); ok {
			got = append(got, usage)
		}
	}
	if len(s.scenarios.Usage.Expect) < 2 {
		t.Fatal("the scenario must report usage at least twice")
	}
	if !reflect.DeepEqual(got, s.scenarios.Usage.Expect) {
		t.Fatalf("usage events\n got %s\nwant %s", describeUsage(got), describeUsage(s.scenarios.Usage.Expect))
	}
}

func describeUsage(usage []adapters.Usage) string {
	text, _ := json.Marshal(usage)
	return string(text)
}

func (s suite) rateLimited(t *testing.T) {
	run, _, _ := s.begin(t, s.scenarios.RateLimited.Script)
	events := run.Rest()
	if !slices.ContainsFunc(events, Exactly(adapters.RateLimited{ResetAt: s.scenarios.RateLimited.ResetAt}).Match) {
		t.Fatalf("no rate_limited event with that reset time in %+v", events)
	}
	if has(events, "finished") || has(events, "error") {
		t.Fatalf("a rate limit ends the stream without finished or error: %+v", events)
	}
	expectExited(t, run)
}

func (s suite) finish(t *testing.T) {
	run, _, _ := s.begin(t, s.scenarios.Finish)
	events := run.Rest()
	if count := countOf(events, "finished"); count != 1 {
		t.Fatalf("%d finished events in %+v", count, events)
	}
	expectLast(t, events, succeeded)
	if has(events, "error") {
		t.Fatalf("an error in a run that succeeded: %+v", events)
	}
}

func countOf(events []adapters.Event, eventType string) int {
	n := 0
	for _, event := range events {
		if event.EventType() == eventType {
			n++
		}
	}
	return n
}

func (s suite) agentError(t *testing.T) {
	run, _, _ := s.begin(t, s.scenarios.AgentError.Script)
	events := run.Rest()
	index := slices.IndexFunc(events, func(e adapters.Event) bool { return e.EventType() == "error" })
	if index < 0 {
		t.Fatalf("no error event in %+v", events)
	}
	if got := events[index].(adapters.AgentError); got.Retryable != s.scenarios.AgentError.Retryable {
		t.Fatalf("the error is retryable: %t, want %t", got.Retryable, s.scenarios.AgentError.Retryable)
	}
	expectLast(t, events, failed)
}

func (s suite) missingCLI(t *testing.T) {
	adapter := s.subject.MakeAdapter(missingCLI)
	run := StartRun(t, adapter, StartOptions{})
	events := run.Rest()
	if len(events) != 2 {
		t.Fatalf("events %+v, want an error and finished", events)
	}
	failure, isError := events[0].(adapters.AgentError)
	if !isError || failure.Message == "" || failure.Retryable || failure.Code != nil {
		t.Fatalf("the first event is %+v, want a non-retryable error with a message and no code", events[0])
	}
	expectLast(t, events, failed)
	if info := adapter.Detect(context.Background()); info != (adapters.Info{ID: adapter.ID()}) {
		t.Fatalf("detect says %+v, want %s not installed", info, adapter.ID())
	}
}

func (s suite) unsupportedVersion(t *testing.T) {
	if s.scenarios.UnsupportedVersion == "" {
		t.Skip("the adapter pins no CLI version")
	}
	run, cli, _ := s.begin(t, s.scenarios.UnsupportedVersion)
	events := run.Rest()
	expectLast(t, events, failed)
	index := slices.IndexFunc(events, func(e adapters.Event) bool { return e.EventType() == "error" })
	if index < 0 || events[index].(adapters.AgentError).Retryable {
		t.Fatalf("want a non-retryable error in %+v", events)
	}
	if strings.Contains(cli.Read().Sent(), Prompt) {
		t.Fatal("the agent got the prompt")
	}
}

func (s suite) crash(t *testing.T) {
	run, _, _ := s.begin(t, s.scenarios.Crash)
	events := run.Rest()
	if !has(events, "error") {
		t.Fatalf("no error event in %+v", events)
	}
	expectLast(t, events, failed)
	expectExited(t, run)
}

func (s suite) malformedLine(t *testing.T) {
	run, _, _ := s.begin(t, s.scenarios.MalformedLine)
	expectLast(t, run.Rest(), succeeded)
	if !slices.ContainsFunc(run.Output(), func(e OutputEntry) bool { return e.Stream == process.Stdout && !json.Valid([]byte(e.Line)) }) {
		t.Fatal("the line that is not protocol never reached the run log")
	}
}

func (s suite) longLine(t *testing.T) {
	run, _, _ := s.begin(t, s.scenarios.LongLine.Script)
	events := run.RestWithin(20 * time.Second)
	if !slices.ContainsFunc(events, s.scenarios.LongLine.Expect.Match) {
		t.Fatalf("expected %s: the long line was not put back together", s.scenarios.LongLine.Expect.Describe)
	}
	expectLast(t, events, succeeded)
}

func (s suite) stop(t *testing.T) {
	run, _, adapter := s.begin(t, s.scenarios.Cancel)
	run.Until("started")
	if err := adapter.Stop(run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	expectLast(t, run.Rest(), cancelled)
	expectExited(t, run)
}

func (s suite) stopUnresponsive(t *testing.T) {
	run, _, adapter := s.begin(t, s.scenarios.CancelUnresponsive)
	run.Until("started")
	if err := adapter.Stop(run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	expectLast(t, run.Rest(), cancelled)
	expectExited(t, run)
}

func (s suite) abort(t *testing.T) {
	run, _, _ := s.begin(t, s.scenarios.Cancel)
	run.Until("started")
	run.Abort()
	expectLast(t, run.Rest(), cancelled)
	expectExited(t, run)
}

func (s suite) stopBeforeReading(t *testing.T) {
	run, cli, adapter := s.begin(t, s.scenarios.Cancel)
	if err := adapter.Stop(run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	if events := run.Rest(); !reflect.DeepEqual(events, []adapters.Event{cancelled}) {
		t.Fatalf("events %+v, want only finished cancelled", events)
	}
	if starts := cli.Read().Starts; len(starts) != 0 {
		t.Fatalf("the CLI was started %d times", len(starts))
	}
}

func (s suite) pause(t *testing.T) {
	run, _, adapter := s.begin(t, s.scenarios.Pause)
	run.Until("started")
	if err := adapter.Pause(run.Spec.RunID); err != nil {
		t.Fatal(err)
	}
	events := run.Rest()
	if has(events, "finished") || has(events, "error") {
		t.Fatalf("a pause ends the stream without finished or error: %+v", events)
	}
	expectExited(t, run)
}

func (s suite) unknownRun(t *testing.T) {
	adapter := s.subject.MakeAdapter(missingCLI)
	const unknown = "00000000-0000-4000-8000-000000000000"
	if adapter.Send(unknown, "hello") == nil || adapter.Pause(unknown) == nil || adapter.Stop(unknown) == nil {
		t.Fatal("send, pause or stop for an unknown run did not fail")
	}
}
