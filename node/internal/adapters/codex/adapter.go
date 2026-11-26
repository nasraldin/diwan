// Package codex is the codex adapter (docs/06 §3): the Codex CLI in `codex exec --json` mode, one
// process per turn. The prompt goes in through stdin, never argv. Answers and redirects resume the
// same Codex thread (`codex exec … resume <thread> -`), because `codex exec` has no way to ask
// anyone mid-turn: a question comes back as the turn's final message, which must match a JSON
// schema (`--output-schema`), and the owner's answer is the next turn's input.
package codex

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"node/internal/adapters"
	// The run-log joiner of the claude-code adapter: the same rule holds for every adapter.
	"node/internal/adapters/claudecode"
	"node/internal/adapters/process"
)

// ID is this adapter's id.
const ID = "codex"

// AdapterVersion is this adapter's own version, with the one Codex CLI version it supports.
const AdapterVersion = "1.0.0+codex-cli." + SupportedVersion

// Sandbox is how Codex may touch the machine. `danger-full-access` is never used.
type Sandbox string

// The sandboxes on offer.
const (
	ReadOnly       Sandbox = "read-only"
	WorkspaceWrite Sandbox = "workspace-write"
)

// Options are what a caller may change about the adapter; the zero value is the default.
type Options struct {
	// Executable is the Codex executable: a name looked up on the agent's PATH, or a path;
	// `codex` by default.
	Executable string
	// Sandbox is workspace-write by default: the worktree (and temp) are writable, nothing else.
	Sandbox Sandbox
	// NetworkAccess is for commands Codex runs in a workspace-write sandbox; off by default.
	NetworkAccess bool
	// Model is `--model`; Codex's own default when empty.
	Model string
	// InterruptGrace is how long a paused turn may take to stop after SIGINT before it is
	// terminated; ten seconds by default.
	InterruptGrace time.Duration
	// TerminateGrace is how long a stopped Codex gets after SIGTERM before SIGKILL; five seconds
	// by default.
	TerminateGrace time.Duration
	// ProbeTimeout is how long `codex --version` and Detect's probes may take; ten seconds by
	// default.
	ProbeTimeout time.Duration
	// Now is the clock used to read reset times in limit messages.
	Now func() time.Time
}

// envAllowlist is what Codex reads beyond the base allow-list: it keeps its sign-in and threads
// in CODEX_HOME (`~/.codex` when unset).
var envAllowlist = []string{"CODEX_HOME"}

const (
	probeOutputMax = 64 * 1024
	// versionOutputMax is how much of `codex --version` is read.
	versionOutputMax = 4096
	defaultInterrupt = 10 * time.Second
	defaultTerminate = 5 * time.Second
	defaultProbe     = 10 * time.Second
	isoTime          = "2006-01-02T15:04:05.000Z"
)

// FinalMessageSchema is what the final message of every turn must look like (`--output-schema`).
const FinalMessageSchema = `{"type":"object","properties":{"status":{"type":"string","enum":["done","question"],"description":"done: the task is finished. question: you need the owner's decision before you can go on."},"message":{"type":"string","description":"done: a short summary of what you did. question: your question for the owner."}},"required":["status","message"],"additionalProperties":false}`

// Note is appended to the task prompt. `codex exec` has no way to ask anyone mid-turn (it refuses
// every approval and user-input request), so questions come back as the turn's final message.
const Note = `

---
Moca Studio runs you without a terminal: nobody can answer you while you work, and approvals are off. Your final message must match the JSON schema you were given. Set "status" to "done" with a short summary when the task is finished, or to "question" with your question when you need the owner's decision before you can go on; the owner's answer arrives as your next message. Git metadata is read-only in your sandbox: Moca Studio commits your work in this worktree when the run ends.`

const notSignedIn = "Codex isn’t signed in on this machine, or its sign-in has expired. Run `codex login` on this machine, then retry the run."

var (
	loggedIn    = regexp.MustCompile(`(?i)logged in`)
	notLoggedIn = regexp.MustCompile(`(?i)not logged in`)
)

var (
	failed    = adapters.Finished{Outcome: "failed"}
	cancelled = adapters.Finished{Outcome: "cancelled"}
	succeeded = adapters.Finished{Outcome: "succeeded"}
)

// Adapter is the codex adapter. It is safe for concurrent use: Send, Pause and Stop come from
// other goroutines than the one reading a run's stream.
type Adapter struct {
	executable     string
	sandbox        Sandbox
	networkAccess  bool
	model          string
	interruptGrace time.Duration
	terminateGrace time.Duration
	probeTimeout   time.Duration
	now            func() time.Time

	mu   sync.Mutex
	runs map[string]*codexRun
}

var _ adapters.Adapter = (*Adapter)(nil)

// New is an adapter with these options.
func New(opts Options) *Adapter {
	a := &Adapter{
		executable:     orDefault(opts.Executable, "codex"),
		sandbox:        orDefault(opts.Sandbox, WorkspaceWrite),
		networkAccess:  opts.NetworkAccess,
		model:          opts.Model,
		interruptGrace: positive(opts.InterruptGrace, defaultInterrupt),
		terminateGrace: positive(opts.TerminateGrace, defaultTerminate),
		probeTimeout:   positive(opts.ProbeTimeout, defaultProbe),
		now:            opts.Now,
		runs:           map[string]*codexRun{},
	}
	if a.now == nil {
		a.now = time.Now
	}
	return a
}

// orDefault is value, or fallback when value is empty.
func orDefault[T ~string](value, fallback T) T {
	if value == "" {
		return fallback
	}
	return value
}

func positive(value, fallback time.Duration) time.Duration {
	if value <= 0 {
		return fallback
	}
	return value
}

// ID implements adapters.Adapter.
func (*Adapter) ID() string { return ID }

// Version implements adapters.Adapter.
func (*Adapter) Version() string { return AdapterVersion }

// EnvAllowlist implements adapters.Adapter.
func (*Adapter) EnvAllowlist() []string { return slices.Clone(envAllowlist) }

// intent is what the owner asked for last; a stop wins over a pause.
type intent int

const (
	intentRun intent = iota
	intentPause
	intentStop
)

// codexRun is one run's state, which Send, Pause and Stop change while its stream is running.
type codexRun struct {
	ctx  context.Context
	spec adapters.RunSpec
	rc   adapters.RunContext
	// wake has a token when a message arrives or the intent changes.
	wake chan struct{}
	// started is set when `started` was reported. Only the stream's goroutine reads it.
	started bool

	mu     sync.Mutex
	intent intent
	// agent is the current turn's process, while one runs.
	agent *process.Agent
	// probe is `codex --version`, while it runs.
	probe *process.Agent
	// inbox are the messages from Send not yet delivered to Codex.
	inbox []string
	// redirected is set when the current turn was interrupted to deliver a message.
	redirected bool
}

func (r *codexRun) current() intent {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.intent
}

func (r *codexRun) setIntent(next intent) {
	r.mu.Lock()
	r.intent = next
	r.mu.Unlock()
	r.notify()
}

func (r *codexRun) notify() {
	select {
	case r.wake <- struct{}{}:
	default:
	}
}

func (r *codexRun) isRedirected() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.redirected
}

func (r *codexRun) setRedirected(value bool) {
	r.mu.Lock()
	r.redirected = value
	r.mu.Unlock()
}

// processes are the probe and the agent, whichever are running.
func (r *codexRun) processes() []*process.Agent {
	r.mu.Lock()
	defer r.mu.Unlock()
	var running []*process.Agent
	for _, agent := range []*process.Agent{r.probe, r.agent} {
		if agent != nil {
			running = append(running, agent)
		}
	}
	return running
}

// takeInbox is every message waiting, joined, and empties the inbox.
func (r *codexRun) takeInbox() (string, bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if len(r.inbox) == 0 {
		return "", false
	}
	messages := strings.Join(r.inbox, "\n\n")
	r.inbox = nil
	return messages, true
}

func (r *codexRun) hasMessages() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return len(r.inbox) > 0
}

// emitter hands events to the stream's reader, and knows when the reader has gone.
type emitter struct {
	yield func(adapters.Event, error) bool
	live  bool
}

// emit yields the events in order; it is false when the reader stopped.
func (e *emitter) emit(events ...adapters.Event) bool {
	for _, event := range events {
		if !e.live || !e.yield(event, nil) {
			e.live = false
			return false
		}
	}
	return true
}

// fail ends the stream with err, when the reader is still there.
func (e *emitter) fail(err error) bool {
	if e.live {
		e.live = false
		e.yield(nil, err)
	}
	return false
}

// Detect implements adapters.Adapter.
func (a *Adapter) Detect(ctx context.Context) adapters.Info {
	env := environ(adapters.AgentEnvironment(os.Environ(), envAllowlist, nil))
	version, ok := a.probe(ctx, []string{"--version"}, env)
	if !ok {
		return adapters.Info{ID: ID}
	}
	found, _ := ParseVersion(version.stdout)
	// Only a yes or no: the account it names is never read or logged.
	signedIn := false
	if status, ok := a.probe(ctx, []string{"login", "status"}, env); ok {
		said := status.stdout + status.stderr
		signedIn = status.code == 0 && loggedIn.MatchString(said) && !notLoggedIn.MatchString(said)
	}
	return adapters.Info{ID: ID, Installed: true, Version: found, SignedIn: signedIn}
}

// probed is what a short Codex command printed, and how it ended.
type probed struct {
	code           int
	stdout, stderr string
}

// probe runs `codex <args>` outside a run (Detect); it is false when Codex can't be started.
func (a *Adapter) probe(ctx context.Context, args, env []string) (probed, bool) {
	agent, err := process.Start(a.executable, args, process.Options{Env: env})
	if err != nil {
		return probed{}, false
	}
	defer a.terminate(agent)
	end := func() { _, _ = agent.Terminate(0) }
	timer := time.AfterFunc(a.probeTimeout, end)
	defer timer.Stop()
	stop := context.AfterFunc(ctx, end)
	defer stop()
	agent.EndInput()
	var stdout, stderr strings.Builder
	for line := range agent.Output() {
		target := &stdout
		if line.Stream == process.Stderr {
			target = &stderr
		}
		if target.Len() < probeOutputMax {
			target.WriteString(line.Text + "\n")
		}
	}
	return probed{code: agent.Wait().Code, stdout: stdout.String(), stderr: stderr.String()}, true
}

// Start implements adapters.Adapter.
func (a *Adapter) Start(ctx context.Context, spec adapters.RunSpec, rc adapters.RunContext) (adapters.Stream, error) {
	run := &codexRun{ctx: ctx, spec: spec, rc: rc, wake: make(chan struct{}, 1)}
	if ctx.Err() != nil {
		run.intent = intentStop
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	if _, going := a.runs[spec.RunID]; going {
		return nil, fmt.Errorf("run %s is already going", spec.RunID)
	}
	// Registered now, not when the stream is first read: pause and stop may come before that.
	a.runs[spec.RunID] = run
	return func(yield func(adapters.Event, error) bool) {
		a.execute(run, &emitter{yield: yield, live: true})
	}, nil
}

func (a *Adapter) known(runID string) (*codexRun, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	run, ok := a.runs[runID]
	if !ok {
		return nil, fmt.Errorf("no codex run %s on this machine", runID)
	}
	return run, nil
}

// Send implements adapters.Adapter. A turn in progress is interrupted so the message lands now,
// not after the turn.
func (a *Adapter) Send(runID, message string) error {
	run, err := a.known(runID)
	if err != nil {
		return err
	}
	run.mu.Lock()
	if run.intent != intentRun {
		run.mu.Unlock()
		return fmt.Errorf("run %s is ending, so the message wasn’t delivered", runID)
	}
	run.inbox = append(run.inbox, message)
	agent := run.agent
	if agent != nil {
		run.redirected = true
	}
	run.mu.Unlock()
	if agent != nil {
		// Bounded like a pause: SIGINT, then the process group is ended after the grace
		// period, so a Codex that ignores SIGINT can't hold the message back.
		a.interruptThenTerminate(agent)
	}
	run.notify()
	return nil
}

// Pause implements adapters.Adapter.
func (a *Adapter) Pause(runID string) error {
	run, err := a.known(runID)
	if err != nil {
		return err
	}
	run.mu.Lock()
	if run.intent == intentRun {
		run.intent = intentPause
	}
	agent := run.agent
	run.mu.Unlock()
	if agent != nil {
		a.interruptThenTerminate(agent)
	}
	run.notify()
	return nil
}

// Stop implements adapters.Adapter. It returns once the processes it ended have exited, not once
// their output was read, so a stop does not wait on a reader that has gone.
func (a *Adapter) Stop(runID string) error {
	run, err := a.known(runID)
	if err != nil {
		return err
	}
	run.setIntent(intentStop)
	a.endAll(run, true)
	return nil
}

// endAll terminates the run's probe and agent, and waits for their exit when asked.
func (a *Adapter) endAll(run *codexRun, wait bool) {
	for _, agent := range run.processes() {
		go a.terminate(agent)
		if wait {
			<-agent.Exited()
		}
	}
}

// interruptThenTerminate: SIGINT ends Codex's turn cleanly (its thread stays resumable); it is
// terminated if it lingers.
func (a *Adapter) interruptThenTerminate(agent *process.Agent) {
	agent.Interrupt()
	go func() {
		timer := time.NewTimer(a.interruptGrace)
		defer timer.Stop()
		select {
		case <-agent.Exited():
		case <-timer.C:
			a.terminate(agent)
		}
	}()
}

// terminate ends everything left in the agent's process group. A group that can't be signalled
// is reported by the runner, which terminates every registered process itself, so it is not
// reported twice here.
func (a *Adapter) terminate(agent *process.Agent) {
	_, _ = agent.Terminate(a.terminateGrace)
}

// execute is a run, from the first read of its stream to its end.
func (a *Adapter) execute(run *codexRun, out *emitter) {
	// A stop through the context ends the run now.
	stopAbort := context.AfterFunc(run.ctx, func() {
		run.setIntent(intentStop)
		a.endAll(run, false)
	})
	schemaDir := ""
	defer func() {
		stopAbort()
		a.cleanup(run, schemaDir, out)
	}()
	if a.interrupted(run, out) {
		return
	}
	if err := a.checkVersion(run); err != nil {
		a.notStarted(err, out)
		return
	}
	if run.current() == intentStop {
		out.emit(cancelled)
		return
	}
	// Outside the worktree, so the checkpoint commit never picks it up.
	schemaDir, schemaFile, err := writeSchema()
	if err != nil {
		out.fail(fmt.Errorf("couldn’t write the schema of Codex’s final message: %w", err))
		return
	}
	a.runTurns(run, schemaFile, run.spec.Prompt+Note, out)
}

// interrupted is whether the run was stopped or paused before this point: a stop emits its end.
func (a *Adapter) interrupted(run *codexRun, out *emitter) bool {
	switch run.current() {
	case intentStop:
		out.emit(cancelled)
		return true
	case intentPause:
		return true
	}
	return false
}

// writeSchema puts the final-message schema in a private folder of its own.
func writeSchema() (dir, file string, err error) {
	dir, err = os.MkdirTemp("", "app-codex-")
	if err != nil {
		return "", "", err
	}
	file = filepath.Join(dir, "final-message.schema.json")
	return dir, file, os.WriteFile(file, []byte(FinalMessageSchema), 0o600)
}

// cleanup ends everything the run left: the agent's process group, the schema folder and the
// run's place in the table.
func (a *Adapter) cleanup(run *codexRun, schemaDir string, out *emitter) {
	run.mu.Lock()
	agent := run.agent
	run.agent = nil
	run.mu.Unlock()
	a.mu.Lock()
	delete(a.runs, run.spec.RunID)
	a.mu.Unlock()
	if schemaDir != "" {
		if err := os.RemoveAll(schemaDir); err != nil {
			out.fail(fmt.Errorf("couldn’t remove the run’s schema folder: %w", err))
		}
	}
	// Everything this turn started goes with it (docs/06 §3).
	if agent != nil {
		a.terminate(agent)
	}
}

// notStarted is the error and Finished (failed) for a CLI whose version could not be checked, or
// the stream's failure for any other error.
func (a *Adapter) notStarted(err error, out *emitter) {
	var missing NotInstalledError
	var version *VersionError
	if errors.As(err, &missing) || errors.As(err, &version) {
		out.emit(adapters.AgentError{Message: err.Error()}, failed)
		return
	}
	out.fail(err)
}

// spawn starts one Codex process in the worktree with the run's environment, and registers it.
func (a *Adapter) spawn(run *codexRun, args []string) (*process.Agent, error) {
	agent, err := process.Start(a.executable, args, process.Options{Dir: run.rc.Workdir, Env: environ(run.rc.Env)})
	if err != nil {
		if process.StartFailure(err) == "ENOENT" {
			return nil, NotInstalledError{}
		}
		return nil, err
	}
	run.rc.Register(agent)
	return agent, nil
}

// logJoiners are the two streams' LogJoiners: whole lines to the run log, so the runner's
// redaction sees each secret in one piece.
type logJoiners struct{ stdout, stderr claudecode.LogJoiner }

func (j *logJoiners) of(stream process.Stream) *claudecode.LogJoiner {
	if stream == process.Stderr {
		return &j.stderr
	}
	return &j.stdout
}

// write puts the whole lines a piece completes in the run log.
func (j *logJoiners) write(run *codexRun, piece process.Line) error {
	for _, text := range j.of(piece.Stream).Push(piece) {
		if err := run.rc.Output(piece.Stream, text); err != nil {
			return err
		}
	}
	return nil
}

// flush puts what is left of the cut lines in the run log, when the output ended.
func (j *logJoiners) flush(run *codexRun) error {
	for _, stream := range []process.Stream{process.Stdout, process.Stderr} {
		for _, text := range j.of(stream).Flush() {
			if err := run.rc.Output(stream, text); err != nil {
				return err
			}
		}
	}
	return nil
}

// checkVersion runs `codex --version` as an agent process of this run, so it is stopped with the
// run, and checks what it says.
func (a *Adapter) checkVersion(run *codexRun) error {
	// Codex itself, in the worktree like every Codex start; `--version` reads nothing there.
	probe, err := a.spawn(run, []string{"--version"})
	if err != nil {
		return err
	}
	run.mu.Lock()
	run.probe = probe
	run.mu.Unlock()
	timer := time.AfterFunc(a.probeTimeout, func() { a.terminate(probe) })
	defer func() {
		timer.Stop()
		run.mu.Lock()
		run.probe = nil
		run.mu.Unlock()
		a.terminate(probe)
	}()
	probe.EndInput()
	var output strings.Builder
	var joiners logJoiners
	for piece := range probe.Output() {
		if err := joiners.write(run, piece); err != nil {
			return err
		}
		if piece.Stream == process.Stdout && output.Len() < versionOutputMax {
			output.WriteString(piece.Text + "\n")
		}
	}
	if err := joiners.flush(run); err != nil {
		return err
	}
	probe.Wait()
	if run.current() == intentStop {
		return nil
	}
	return CheckVersion(output.String())
}

// finalMessage is what a turn's final message says: done, or a question for the owner.
type finalMessage struct {
	question bool
	message  string
}

// readFinalMessage is the turn's final message, if it follows the schema; anything else counts
// as done. It is nil for a turn with no final message, which has nothing to ask either.
func readFinalMessage(text *string) *finalMessage {
	if text == nil || strings.TrimSpace(*text) == "" {
		return nil
	}
	var wire struct {
		Status  *string `json:"status"`
		Message *string `json:"message"`
	}
	if json.Unmarshal([]byte(*text), &wire) != nil || wire.Message == nil || wire.Status == nil || (*wire.Status != "done" && *wire.Status != "question") {
		return &finalMessage{message: *text}
	}
	if *wire.Status == "question" && strings.TrimSpace(*wire.Message) == "" {
		return &finalMessage{}
	}
	return &finalMessage{question: *wire.Status == "question", message: *wire.Message}
}

// turnResult is one `codex exec` process, once it has exited.
type turnResult struct {
	mapper *TurnMapper
	exit   process.ExitStatus
}

// next is what the turn loop does after a turn.
type next struct {
	// input is the next turn's input, when there is one.
	input    string
	threadID string
	// then is how the loop goes on: continue with input, or end.
	then thenKind
}

type thenKind int

const (
	thenDone thenKind = iota
	thenPause
	thenTurn
)

// runTurns is the turns of a run, one `codex exec` process each, until the work is done.
func (a *Adapter) runTurns(run *codexRun, schemaFile, prompt string, out *emitter) {
	threadID := ""
	// What the thread had used before this turn: Codex reports the thread's running total.
	var used *Usage
	input := prompt
	for !a.interrupted(run, out) {
		run.setRedirected(false)
		result, ok := a.turn(run, schemaFile, threadID, input, out)
		if !ok {
			return
		}
		if result.mapper.ThreadID != "" {
			threadID = result.mapper.ThreadID
		}
		step, ok := a.afterTurn(run, result, threadID, used, out)
		if !ok || step.then != thenTurn {
			return
		}
		input, threadID = step.input, step.threadID
		if result.mapper.End != nil && !result.mapper.End.Failed && result.mapper.Usage != nil {
			used = result.mapper.Usage
		}
	}
}

// afterTurn is what the run does once a turn's process has exited: end, or go on with the next
// turn. It is false when the run is over.
func (a *Adapter) afterTurn(run *codexRun, result turnResult, threadID string, used *Usage, out *emitter) (next, bool) {
	mapper := result.mapper
	after := run.current()
	if after == intentStop {
		out.emit(cancelled)
		return next{}, false
	}
	if a.turnFailed(mapper.End, run, after) {
		a.reportTurnFailure(run, mapper, result.exit, out)
		return next{}, false
	}
	final, ok := a.usageAndFinal(mapper, used, out)
	if !ok {
		return next{}, false
	}
	return a.continueAfterTurn(run, mapper.End, final, threadID, out)
}

func (a *Adapter) turnFailed(end *TurnEnd, run *codexRun, after intent) bool {
	if end != nil && end.Failed {
		return true
	}
	return end == nil && !run.isRedirected() && after != intentPause
}

// reportTurnFailure is the end of a turn that failed, or that Codex left without ending.
func (a *Adapter) reportTurnFailure(run *codexRun, mapper *TurnMapper, exit process.ExitStatus, out *emitter) {
	var message *string
	switch {
	case mapper.End != nil && mapper.End.Failed:
		message = &mapper.End.Message
	default:
		message = mapper.LastError
	}
	failure := Failure{Kind: FailureOther}
	if message != nil {
		failure = ClassifyFailure(*message, a.now())
	}
	if failure.Kind == FailureRateLimited {
		var resetAt *string
		if failure.ResetAt != nil {
			text := failure.ResetAt.UTC().Format(isoTime)
			resetAt = &text
		}
		// Ends without `finished`: the runner pauses the run and Moca Studio falls back (docs/06 §6).
		out.emit(adapters.RateLimited{ResetAt: resetAt})
		return
	}
	switch {
	case failure.Kind == FailureAuth:
		out.emit(adapters.AgentError{Message: notSignedIn})
	case message == nil:
		out.emit(adapters.AgentError{Message: fmt.Sprintf("Codex exited (%s) before it finished its turn. The run log has its output.", exitText(exit)), Retryable: true})
	default:
		out.emit(adapters.AgentError{Message: "Codex stopped: " + Summarise(run.rc.Redact(*message), SummaryMax), Retryable: true})
	}
	out.emit(failed)
}

func exitText(exit process.ExitStatus) string {
	if exit.Signal != "" {
		return "signal " + exit.Signal
	}
	return fmt.Sprintf("exit code %d", exit.Code)
}

// usageAndFinal reports a completed turn's usage, and reads its final message. It is false when
// the reader has gone.
func (a *Adapter) usageAndFinal(mapper *TurnMapper, usedBefore *Usage, out *emitter) (*finalMessage, bool) {
	end := mapper.End
	if end == nil || end.Failed {
		return nil, true
	}
	if mapper.Usage != nil {
		if !out.emit(UsageEvent(UsageSince(*mapper.Usage, usedBefore))) {
			return nil, false
		}
	}
	return readFinalMessage(end.FinalMessage), true
}

// continueAfterTurn is what happens after a turn that did not fail. Every emit hands control to
// the reader, and Stop or Send may land during any of them, so they are read again only after
// the last one.
func (a *Adapter) continueAfterTurn(run *codexRun, end *TurnEnd, final *finalMessage, threadID string, out *emitter) (next, bool) {
	// Done: its summary first.
	if final != nil && !final.question {
		if summary := Summarise(run.rc.Redact(final.message), SummaryMax); summary != "" && !out.emit(adapters.Activity{Summary: summary}) {
			return next{}, false
		}
	}
	if run.current() == intentStop {
		return next{then: thenDone}, out.emit(cancelled)
	}
	// A message arrived during the turn or while its events were read (an answer or a redirect):
	// deliver it now instead of finishing.
	if input, ok := run.takeInbox(); ok {
		return a.resume(input, threadID, out)
	}
	// Interrupted for a pause: the stream ends without `finished` (docs/03 §2.5).
	if end == nil {
		return next{then: thenPause}, true
	}
	if final == nil || !final.question {
		// Done (a turn with no final message has nothing to ask either). A pause that came too
		// late to interrupt the turn does not hide that the work is finished.
		return next{then: thenDone}, out.emit(succeeded)
	}
	if !out.emit(adapters.Question{QuestionID: uuid.NewString(), Text: strings.TrimSpace(final.message)}) {
		return next{}, false
	}
	return a.awaitAnswer(run, threadID, out)
}

// resume is the next turn, which resumes the thread with input.
func (a *Adapter) resume(input, threadID string, out *emitter) (next, bool) {
	if threadID == "" {
		return next{}, out.fail(errors.New("the thread id is missing: Codex didn’t report it"))
	}
	return next{then: thenTurn, input: input, threadID: threadID}, true
}

// awaitAnswer waits for the answer to a question, or for the run to be paused or stopped.
func (a *Adapter) awaitAnswer(run *codexRun, threadID string, out *emitter) (next, bool) {
	for !run.hasMessages() && run.current() == intentRun {
		<-run.wake
	}
	switch run.current() {
	case intentStop:
		return next{then: thenDone}, out.emit(cancelled)
	case intentPause:
		return next{then: thenPause}, true
	}
	input, _ := run.takeInbox()
	return a.resume(input, threadID, out)
}

// turn is one `codex exec` process: a new thread, or the next turn of threadID. It is false when
// the run is over: the reader has gone, or the stream failed.
func (a *Adapter) turn(run *codexRun, schemaFile, threadID, input string, out *emitter) (turnResult, bool) {
	roots := []string{run.rc.Workdir}
	if resolved, err := filepath.EvalSymlinks(run.rc.Workdir); err == nil {
		roots = append(roots, resolved)
	}
	mapper := NewTurnMapper(roots, run.rc.Redact)
	agent, err := a.spawn(run, a.execArgs(run.rc.Workdir, schemaFile, threadID))
	if err != nil {
		return turnResult{}, out.fail(err)
	}
	run.mu.Lock()
	run.agent = agent
	run.mu.Unlock()
	defer func() {
		run.mu.Lock()
		run.agent = nil
		run.mu.Unlock()
		a.terminate(agent)
	}()
	// Checked after spawning: a stop or pause may have landed while it started.
	switch run.current() {
	case intentStop:
		go a.terminate(agent)
	case intentPause:
		a.interruptThenTerminate(agent)
	}
	// `started` once the first turn's Codex is running (and registered), so a stop that follows
	// it really has a process to end.
	if !run.started {
		run.started = true
		if !out.emit(adapters.Started{Adapter: ID, AdapterVersion: AdapterVersion}) {
			return turnResult{}, false
		}
	}
	// The prompt goes through stdin, never argv (visible to `ps`, and length-limited). A write
	// fails only when Codex has already exited; its exit and output say why.
	_ = agent.Write(input)
	agent.EndInput()
	if !a.streamOutput(run, agent, mapper, out) {
		return turnResult{}, false
	}
	return turnResult{mapper: mapper, exit: agent.Wait()}, true
}

// streamOutput turns Codex's output into events, each line's events as it is read, and writes
// it to the run log. It is false when the reader has gone or the run log failed.
func (a *Adapter) streamOutput(run *codexRun, agent *process.Agent, mapper *TurnMapper, out *emitter) bool {
	var lines LineAssembler
	var joiners logJoiners
	for piece := range agent.Output() {
		if err := joiners.write(run, piece); err != nil {
			return out.fail(err)
		}
		if piece.Stream != process.Stdout {
			continue
		}
		if !a.mapLines(mapper, lines.Push(piece), out) {
			return false
		}
	}
	if err := joiners.flush(run); err != nil {
		return out.fail(err)
	}
	return a.mapLines(mapper, lines.Flush(), out)
}

func (a *Adapter) mapLines(mapper *TurnMapper, lines []Line, out *emitter) bool {
	for _, line := range lines {
		if line.Skipped {
			continue
		}
		if event, ok := ParseLine(line.Text); ok && !out.emit(mapper.Map(event)...) {
			return false
		}
	}
	return true
}

func (a *Adapter) execArgs(workdir, schemaFile, threadID string) []string {
	args := []string{
		"exec",
		"--json",
		// The owner's `config.toml` (MCP servers, plugin switches, notify, model, features) is not
		// read: policy decides what the agent may use. Sign-in still comes from CODEX_HOME, and
		// so do the owner's hooks.json and plugin skills there, which still load (docs/14 §2).
		"--ignore-user-config",
		"--sandbox", string(a.sandbox),
		"--cd", workdir,
		"--output-schema", schemaFile,
		"--config", `approval_policy="never"`,
		"--config", fmt.Sprintf("sandbox_workspace_write.network_access=%t", a.networkAccess),
	}
	if a.model != "" {
		args = append(args, "--model", a.model)
	}
	if threadID != "" {
		args = append(args, "resume", threadID)
	}
	return append(args, "-")
}

// environ is the environment as "KEY=value" entries, in name order.
func environ(env map[string]string) []string {
	entries := make([]string, 0, len(env))
	for name, value := range env {
		entries = append(entries, name+"="+value)
	}
	slices.Sort(entries)
	return entries
}
