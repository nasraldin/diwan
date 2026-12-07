package contract

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"google.golang.org/protobuf/types/known/structpb"

	"node/internal/adapters"
	"node/internal/adapters/process"
	"node/internal/runner/outbox"
	"node/internal/runner/redact"
)

// In the run's environment: the agent must see it.
const RunEnvMarker = "APP_CONTRACT_RUN_VALUE"

// Only in the runner's own environment: the agent must never see it (docs/14 §2).
const RunnerEnvMarker = "APP_CONTRACT_RUNNER_ONLY"

// Prompt is the task every contract run gets; it must reach the CLI (argv or stdin).
const Prompt = "Contract prompt 7f3c: reply with OK"

// TextMax is the longest text of a run event field; the runner shortens longer text before it
// stores the event.
const TextMax = 16_384

// pollEvery is how often the barrier looks at the fake CLI's record again.
const pollEvery = 20 * time.Millisecond

// Record is what the fake CLI recorded about its runs.
type Record struct {
	// Starts has one entry per time the fake was started: its arguments, folder and env names.
	Starts []Start
	// Stdin is every stdin line any start read, in order.
	Stdin      []string
	StdinEnded bool
}

// Start is one start of the fake CLI.
type Start struct {
	Argv []string `json:"argv"`
	Cwd  string   `json:"cwd"`
	Env  []string `json:"env"`
	PID  int      `json:"pid"`
}

// Sent is everything the CLI was given: its arguments and its input.
func (r Record) Sent() string {
	var parts []string
	for _, start := range r.Starts {
		parts = append(parts, start.Argv...)
	}
	return strings.Join(append(parts, r.Stdin...), "\n")
}

// FakeCLI is a temporary folder with an executable that plays a script with the fake CLI.
type FakeCLI struct {
	Executable string
	record     string
}

// NewFakeCLI makes an executable that plays script (see RunAsFakeCLI), removed when the test
// ends. The executable runs the test program again, so the package's TestMain must call
// RunAsFakeCLI. It is a shell script: tests that use it skip on Windows.
func NewFakeCLI(t testing.TB, script string) *FakeCLI {
	t.Helper()
	skipOnWindows(t)
	program, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	folder := realPath(t, t.TempDir())
	root, err := os.OpenRoot(folder)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	executable := filepath.Join(folder, "agent")
	record := filepath.Join(folder, "record.jsonl")
	// Keep runtime diagnostics and coverage data separate from the fake CLI output.
	coverDir := os.Getenv("APP_TEST_SUBPROCESS_COVERDIR")
	if coverDir == "" {
		coverDir = t.TempDir()
	}
	text := fmt.Sprintf("#!/bin/sh\nexport GORACE=atexit_sleep_ms=0\nexport GOCOVERDIR=%s\nexec %s %s %s %s \"$@\"\n",
		shellQuote(coverDir), shellQuote(program), Sentinel, shellQuote(script), shellQuote(record))
	if err := root.WriteFile("agent", []byte(text), 0o700); err != nil {
		t.Fatal(err)
	}
	return &FakeCLI{Executable: executable, record: record}
}

func skipOnWindows(t testing.TB) {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("the fake CLI is a shell script")
	}
}

func shellQuote(value string) string {
	return "'" + strings.ReplaceAll(value, "'", `'\''`) + "'"
}

// realPath resolves links, so a folder compares equal to what a program reports as its own.
func realPath(t testing.TB, path string) string {
	t.Helper()
	resolvedPath, err := filepath.EvalSymlinks(path)
	if err != nil {
		t.Fatal(err)
	}
	return resolvedPath
}

// Read is what the fake CLI recorded so far.
func (c *FakeCLI) Read() Record {
	text, err := readFile(c.record)
	if err != nil {
		return Record{}
	}
	var result Record
	// The last line may still be being written: it has no newline yet, and counts when it has.
	for _, line := range bytes.Split(bytes.TrimSuffix(text, []byte("\n")), []byte("\n")) {
		if len(line) == 0 {
			continue
		}
		var entry struct {
			Start
			Stdin    *string `json:"stdin"`
			StdinEnd bool    `json:"stdinEnd"`
		}
		if json.Unmarshal(line, &entry) != nil {
			continue
		}
		switch {
		case entry.Argv != nil:
			result.Starts = append(result.Starts, entry.Start)
		case entry.Stdin != nil:
			result.Stdin = append(result.Stdin, *entry.Stdin)
		case entry.StdinEnd:
			result.StdinEnded = true
		}
	}
	return result
}

// Until waits until the record satisfies ready (say, the fake has read the prompt), so a test
// acts only when the fake CLI is really there: a barrier on what it recorded, not a sleep. It
// fails after timeout with what it saw.
func (c *FakeCLI) Until(ready func(Record) bool, timeout time.Duration) (Record, error) {
	deadline := time.Now().Add(timeout)
	for {
		record := c.Read()
		if ready(record) {
			return record, nil
		}
		if time.Now().After(deadline) {
			seen, _ := json.Marshal(record)
			return record, fmt.Errorf("the fake CLI's record didn't get there within %s: %.500s", timeout, seen)
		}
		time.Sleep(pollEvery)
	}
}

// OutputEntry is one write to the run log.
type OutputEntry struct {
	Stream process.Stream
	Line   string
}

// StartOptions are what a test changes about a run.
type StartOptions struct {
	// Prompt is the task; the contract Prompt when empty.
	Prompt string
	// Secrets are the run's secret values: RunContext.Redact and the recorded run log redact
	// them as the runner does, so a test can check that no fragment of a secret survives.
	Secrets []string
	// OnRegister is called as each process is registered (the n-th, from 0), before the adapter
	// goes on.
	OnRegister func(agent *process.Agent, index int)
}

// Run is one run of an adapter outside the runner, with everything the runner would give it.
type Run struct {
	Spec    adapters.RunSpec
	Context adapters.RunContext
	// Workdir is the run's folder, which the agent must be started in.
	Workdir string

	t       testing.TB
	adapter adapters.Adapter
	abort   context.CancelFunc
	stream  adapters.Stream

	mu         sync.Mutex
	output     []OutputEntry
	registered []*process.Agent

	events   []adapters.Event
	started  bool
	disposed sync.Once
	items    chan item
	quit     chan struct{}
	stopped  chan struct{}
}

type item struct {
	event adapters.Event
	err   error
}

// StartRun gives adapter what the runner would, built the way the run manager builds it: an
// allow-list of the runner's environment plus the run's own values, with a runner-only variable
// present that must not reach the agent. Nothing happens until the stream is read. The run is
// disposed of when the test ends.
func StartRun(t testing.TB, adapter adapters.Adapter, opts StartOptions) *Run {
	t.Helper()
	prompt := opts.Prompt
	if prompt == "" {
		prompt = Prompt
	}
	workdir := realPath(t, t.TempDir())
	ctx, abort := context.WithCancel(context.Background())
	redactor := redact.NewRedactor(opts.Secrets)
	r := &Run{
		Spec:    adapters.RunSpec{RunID: uuid.NewString(), Prompt: prompt},
		Workdir: workdir,
		t:       t,
		adapter: adapter,
		abort:   abort,
		items:   make(chan item),
		quit:    make(chan struct{}),
		stopped: make(chan struct{}),
	}
	source := append(os.Environ(), RunnerEnvMarker+"=runner")
	r.Context = adapters.RunContext{
		Workdir: workdir,
		Env:     adapters.AgentEnvironment(source, adapter.EnvAllowlist(), map[string]string{RunEnvMarker: "run"}),
		// As the runner's run log stores it: each write redacted on its own.
		Output: func(stream process.Stream, line string) error {
			r.mu.Lock()
			defer r.mu.Unlock()
			r.output = append(r.output, OutputEntry{Stream: stream, Line: redactor.Text(line)})
			return nil
		},
		Redact: redactor.Text,
		Register: func(agent adapters.Stoppable) {
			proc, ok := agent.(*process.Agent)
			if !ok {
				return
			}
			r.mu.Lock()
			r.registered = append(r.registered, proc)
			index := len(r.registered) - 1
			r.mu.Unlock()
			if opts.OnRegister != nil {
				opts.OnRegister(proc, index)
			}
		},
	}
	stream, err := adapter.Start(ctx, r.Spec, r.Context)
	if err != nil {
		abort()
		t.Fatal(err)
	}
	r.stream = stream
	t.Cleanup(r.Dispose)
	return r
}

// Abort ends the run the way the runner does on a stop or a shutdown: its context is cancelled.
func (r *Run) Abort() { r.abort() }

// Registered is the processes the adapter registered so far.
func (r *Run) Registered() []*process.Agent {
	r.mu.Lock()
	defer r.mu.Unlock()
	return slices.Clone(r.registered)
}

// Output is what the adapter wrote to the run log so far.
func (r *Run) Output() []OutputEntry {
	r.mu.Lock()
	defer r.mu.Unlock()
	return slices.Clone(r.output)
}

// Events is the events read so far.
func (r *Run) Events() []adapters.Event { return slices.Clone(r.events) }

// pump reads the adapter's stream on a goroutine of its own, handing each event over as it is
// asked for, so a read can give up after a timeout while the stream goes on.
func (r *Run) pump() {
	defer close(r.stopped)
	defer close(r.items)
	for event, err := range r.stream {
		select {
		case r.items <- item{event, err}:
		case <-r.quit:
			return
		}
		if err != nil {
			return
		}
	}
}

// Next reads the next event, and is false when the stream ended. It fails after timeout, and
// when the event is not one the server would accept.
func (r *Run) Next(timeout time.Duration) (adapters.Event, bool, error) {
	if !r.started {
		r.started = true
		go r.pump()
	}
	timer := time.NewTimer(timeout)
	defer timer.Stop()
	select {
	case next, open := <-r.items:
		if !open {
			return nil, false, nil
		}
		if next.err != nil {
			return nil, false, fmt.Errorf("the stream failed: %w", next.err)
		}
		if err := CheckEvent(next.event); err != nil {
			return nil, false, err
		}
		r.events = append(r.events, next.event)
		return next.event, true, nil
	case <-timer.C:
		return nil, false, fmt.Errorf("no event within %s (so far: %s)", timeout, types(r.events))
	}
}

// DefaultTimeout is how long a read of the stream waits for its next event.
const DefaultTimeout = 15 * time.Second

// Until reads events until one has the type, and returns it. It fails the test when the stream
// ends first or a read fails.
func (r *Run) Until(eventType string) adapters.Event {
	r.t.Helper()
	for {
		event, ok, err := r.Next(DefaultTimeout)
		if err != nil {
			r.t.Fatal(err)
		}
		if !ok {
			r.t.Fatalf("the stream ended before a %s event (events: %s)", eventType, types(r.events))
		}
		if event.EventType() == eventType {
			return event
		}
	}
}

// Rest reads to the end of the stream and returns the events it read. It fails the test when a
// read fails.
func (r *Run) Rest() []adapters.Event {
	r.t.Helper()
	return r.RestWithin(DefaultTimeout)
}

// RestWithin is Rest with a longer wait for each event.
func (r *Run) RestWithin(timeout time.Duration) []adapters.Event {
	r.t.Helper()
	start := len(r.events)
	for {
		_, ok, err := r.Next(timeout)
		if err != nil {
			r.t.Fatal(err)
		}
		if !ok {
			return slices.Clone(r.events[start:])
		}
	}
}

// Dispose ends the run in the runner's order: the processes first, so a read still pending after
// a timeout can finish; then the stream is closed, bounded, since closing it queues behind that
// read.
func (r *Run) Dispose() {
	r.disposed.Do(func() {
		r.abort()
		r.terminateAll()
		close(r.quit)
		if r.started {
			select {
			case <-r.stopped:
			case <-time.After(2 * time.Second):
			}
		}
		r.terminateAll()
	})
}

func (r *Run) terminateAll() {
	var wg sync.WaitGroup
	for _, agent := range r.Registered() {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, _ = agent.Terminate(time.Second)
		}()
	}
	wg.Wait()
}

// AllExited is whether every process has exited (and its output was read) within timeout.
func AllExited(agents []*process.Agent, timeout time.Duration) bool {
	deadline := time.After(timeout)
	for _, agent := range agents {
		select {
		case <-agent.Done():
		case <-deadline:
			return false
		}
	}
	return true
}

func types(events []adapters.Event) string {
	names := make([]string, len(events))
	for i, event := range events {
		names[i] = event.EventType()
	}
	return strings.Join(names, ", ")
}

// CheckEvent fails unless the event is a valid RunEvent once the runner adds the envelope (and
// shortens long text), so the server accepts it.
func CheckEvent(event adapters.Event) error {
	payload, err := adapters.Payload(event)
	if err != nil {
		return err
	}
	shorten(payload)
	runEvent, err := adapters.RunEvent(event, uuid.NewString(), 0, time.Now())
	if err != nil {
		return err
	}
	runEvent.Payload = payload
	if _, err := outbox.Encode(runEvent); err != nil {
		return fmt.Errorf("invalid %s event %.500s: %w", event.EventType(), fmt.Sprintf("%+v", event), err)
	}
	return nil
}

// shorten cuts every text longer than TextMax characters, as the runner does before it stores
// an event.
func shorten(payload *structpb.Struct) {
	for key, value := range payload.Fields {
		if text, ok := value.GetKind().(*structpb.Value_StringValue); ok && utf8.RuneCountInString(text.StringValue) > TextMax {
			payload.Fields[key] = structpb.NewStringValue(string([]rune(text.StringValue)[:TextMax]))
		}
	}
}
