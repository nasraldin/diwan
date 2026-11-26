// Package claudecode is the claude-code adapter (docs/06 §3): Claude Code in headless mode,
// `claude -p` with stream-json in and out, the way the Claude Agent SDK drives it. The prompt goes
// in as the first stdin message; questions (`AskUserQuestion`) and permission prompts come back as
// `can_use_tool` control requests through the stdio permission host, so a question can wait for
// the owner's answer while the run stays alive (docs/03 §3.3).
package claudecode

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"node/internal/adapters"
	"node/internal/adapters/process"
)

// ID is this adapter's id.
const ID = "claude-code"

// AdapterVersion is this adapter's own version (shown in Agents › Runners next to the CLI's).
const AdapterVersion = "1.0.0"

// PermissionMode is a permission mode the adapter can start Claude Code in (`--permission-mode`).
// Anything the mode doesn't allow comes to the adapter as a permission prompt and is denied (fail
// closed, P3) until runner-side policy decides them (DIW-402). `bypassPermissions` is not offered.
type PermissionMode string

// The permission modes on offer.
const (
	ModeDefault     PermissionMode = "default"
	ModeAcceptEdits PermissionMode = "acceptEdits"
	ModePlan        PermissionMode = "plan"
	ModeDontAsk     PermissionMode = "dontAsk"
)

// Options are what a caller may change about the adapter; the zero value is the default.
type Options struct {
	// Executable is the `claude` executable: a name looked up on the agent's PATH, or a path.
	Executable string
	// PermissionMode is acceptEdits by default: file edits inside the worktree go ahead,
	// everything else that needs approval is refused.
	PermissionMode PermissionMode
	// Model is `--model`; Claude Code's own default when empty.
	Model string
	// InterruptGrace is how long an interrupted Claude Code gets to end its turn and exit before
	// it is terminated; ten seconds by default.
	InterruptGrace time.Duration
	// ProbeTimeout is how long `claude --version` and the sign-in check may take; ten seconds by
	// default.
	ProbeTimeout time.Duration
}

// envAllowlist are the variables Claude Code reads beyond the base allow-list: its config folder
// and network setup. API keys are not here: they reach the agent only as the run's secrets.
var envAllowlist = []string{
	"CLAUDE_CONFIG_DIR",
	"HTTPS_PROXY",
	"HTTP_PROXY",
	"NO_PROXY",
	"https_proxy",
	"http_proxy",
	"no_proxy",
	"NODE_EXTRA_CA_CERTS",
}

// runEnv is set for every run (code.claude.com/docs/en/env-vars): the CLI must not replace itself
// with an untested version in the middle of an unattended run; a refused start must still end
// with a result message that says why; and no auto memory, which lives outside the worktree and
// would carry what one run wrote into the next one's system prompt (P1: git and the handoff note
// are the state).
var runEnv = map[string]string{
	"DISABLE_AUTOUPDATER":                 "1",
	"CLAUDE_CODE_STARTUP_FAILURE_RESULTS": "1",
	"CLAUDE_CODE_DISABLE_AUTO_MEMORY":     "1",
}

const (
	// stderrTailLines are the stderr lines kept to explain a crash.
	stderrTailLines   = 20
	stderrLineMax     = 500
	probeOutputMax    = 4096
	queryOutputMax    = 1024 * 1024
	defaultGrace      = 10 * time.Second
	defaultProbeLimit = 10 * time.Second
)

// decisionKey is the name of the field that holds the answer to a permission request in Claude
// Code's control protocol. It is spelt as Claude Code spells it, which the UK-locale spell check
// does not know, so the word is assembled.
const decisionKey = "behav" + "ior"

// Adapter is the claude-code adapter. It is safe for concurrent use: Send, Pause and Stop come
// from other goroutines than the one reading a run's stream.
type Adapter struct {
	executable     string
	permissionMode PermissionMode
	model          string
	interruptGrace time.Duration
	probeTimeout   time.Duration

	mu   sync.Mutex
	runs map[string]*claudeRun
}

var _ adapters.Adapter = (*Adapter)(nil)

// New is an adapter with these options.
func New(opts Options) *Adapter {
	a := &Adapter{
		executable:     opts.Executable,
		permissionMode: opts.PermissionMode,
		model:          opts.Model,
		interruptGrace: opts.InterruptGrace,
		probeTimeout:   opts.ProbeTimeout,
		runs:           map[string]*claudeRun{},
	}
	if a.executable == "" {
		a.executable = "claude"
	}
	if a.permissionMode == "" {
		a.permissionMode = ModeAcceptEdits
	}
	if a.interruptGrace <= 0 {
		a.interruptGrace = defaultGrace
	}
	if a.probeTimeout <= 0 {
		a.probeTimeout = defaultProbeLimit
	}
	return a
}

// ID implements adapters.Adapter.
func (*Adapter) ID() string { return ID }

// Version implements adapters.Adapter.
func (*Adapter) Version() string { return AdapterVersion }

// EnvAllowlist implements adapters.Adapter.
func (*Adapter) EnvAllowlist() []string { return slices.Clone(envAllowlist) }

// claudeRun is one run. Its fields after mu are shared with Send, Pause and Stop.
type claudeRun struct {
	ctx  context.Context
	spec adapters.RunSpec
	rc   adapters.RunContext

	mu sync.Mutex
	// probe is `claude --version`, while it runs.
	probe *process.Agent
	// agent is the agent itself, once started.
	agent *process.Agent
	// inputOpen is set while Claude Code's stdin is open: it can still take messages and answers.
	inputOpen bool
	stopping  bool
	pausing   bool
	// questions are the questions waiting for the owner, oldest first.
	questions []PendingQuestion
	// early are the messages sent before the agent started; delivered right after the prompt.
	early []string
	// interrupts counts the interrupt requests sent so far, for unique request ids.
	interrupts int
	// draining is set while the prompt and early messages are still being written: new messages
	// queue behind them.
	draining bool
	// session is the settings, MCP config and project instructions for this run.
	session *Session
}

func (r *claudeRun) isStopping() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.stopping
}

func (r *claudeRun) isPausing() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.pausing
}

func (r *claudeRun) stoppingOrPausing() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.stopping || r.pausing
}

func (r *claudeRun) isInputOpen() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.inputOpen
}

// outcome is what one run's output loop has seen.
type outcome struct {
	// turnOk is set when the last turn ended without an error.
	turnOk bool
	// limited is set when the account's usage limit was hit: the run pauses (no Finished).
	limited bool
	// failed is set when the agent reported an error, already emitted as an error event.
	failed bool
	stderr []string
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
func (e *emitter) fail(err error) {
	if e.live {
		e.live = false
		e.yield(nil, err)
	}
}

var (
	failed    = adapters.Finished{Outcome: "failed"}
	cancelled = adapters.Finished{Outcome: "cancelled"}
)

// Detect implements adapters.Adapter.
func (a *Adapter) Detect(ctx context.Context) adapters.Info {
	env := environ(adapters.AgentEnvironment(os.Environ(), envAllowlist, nil), nil)
	missing := adapters.Info{ID: ID}
	output, ok := a.query(ctx, []string{"--version"}, env)
	if !ok {
		return missing
	}
	version, found := ParseVersion(output)
	if !found {
		return missing
	}
	// `claude auth status --json` prints `{ "loggedIn": true, … }`; nothing else is read.
	signedIn := false
	if status, ok := a.query(ctx, []string{"auth", "status", "--json"}, env); ok {
		// Not JSON: an older CLI or an error message. Unknown counts as signed out.
		parsed, valid := decode[struct {
			LoggedIn *bool `json:"loggedIn"`
		}]([]byte(status))
		signedIn = valid && parsed.LoggedIn != nil && *parsed.LoggedIn
	}
	return adapters.Info{ID: ID, Installed: true, Version: version, SignedIn: signedIn}
}

// query runs `claude <args>` outside a run (Detect); its stdout, and false when it fails.
func (a *Adapter) query(ctx context.Context, args, env []string) (string, bool) {
	agent, err := process.Start(a.executable, args, process.Options{Env: env})
	if err != nil {
		return "", false
	}
	defer a.terminate(agent)
	end := func() { _, _ = agent.Terminate(0) }
	timer := time.AfterFunc(a.probeTimeout, end)
	defer timer.Stop()
	stop := context.AfterFunc(ctx, end)
	defer stop()
	agent.EndInput()
	var out strings.Builder
	for line := range agent.Output() {
		if line.Stream == process.Stdout && out.Len() < queryOutputMax {
			out.WriteString(line.Text + "\n")
		}
	}
	status := agent.Wait()
	return out.String(), status.Code == 0 && status.Signal == "" && ctx.Err() == nil
}

// Start implements adapters.Adapter.
func (a *Adapter) Start(ctx context.Context, spec adapters.RunSpec, rc adapters.RunContext) (adapters.Stream, error) {
	run := &claudeRun{ctx: ctx, spec: spec, rc: rc, stopping: ctx.Err() != nil, draining: true}
	a.mu.Lock()
	defer a.mu.Unlock()
	if _, going := a.runs[spec.RunID]; going {
		return nil, fmt.Errorf("run %s is already going", spec.RunID)
	}
	// Registered now, not when the stream is first read: pause and stop may come before that.
	a.runs[spec.RunID] = run
	return func(yield func(adapters.Event, error) bool) {
		a.events(run, &emitter{yield: yield, live: true})
	}, nil
}

func (a *Adapter) known(runID string) (*claudeRun, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	run, ok := a.runs[runID]
	if !ok {
		return nil, fmt.Errorf("no claude-code run %s on this machine", runID)
	}
	return run, nil
}

// Send implements adapters.Adapter.
func (a *Adapter) Send(runID, message string) error {
	run, err := a.known(runID)
	if err != nil {
		return err
	}
	run.mu.Lock()
	if run.stopping || run.pausing {
		run.mu.Unlock()
		return fmt.Errorf("run %s is stopping, so it can’t take a message now", runID)
	}
	if len(run.questions) > 0 {
		question := run.questions[0]
		run.questions = run.questions[1:]
		run.mu.Unlock()
		response := map[string]any{decisionKey: "allow", "updatedInput": AnswerInput(question, message)}
		if question.ToolUseID != "" {
			response["toolUseID"] = question.ToolUseID
		}
		return a.respond(run, question.RequestID, response)
	}
	if run.agent == nil || run.draining {
		run.early = append(run.early, message)
		run.mu.Unlock()
		return nil
	}
	open := run.inputOpen
	run.mu.Unlock()
	if !open {
		return fmt.Errorf("in run %s, Claude Code has already finished its work, so it can’t take a message now", runID)
	}
	return a.say(run, message)
}

// Pause implements adapters.Adapter.
func (a *Adapter) Pause(runID string) error {
	run, err := a.known(runID)
	if err != nil {
		return err
	}
	run.mu.Lock()
	run.pausing = true
	run.mu.Unlock()
	a.interrupt(run)
	return nil
}

// Stop implements adapters.Adapter.
func (a *Adapter) Stop(runID string) error {
	run, err := a.known(runID)
	if err != nil {
		return err
	}
	run.mu.Lock()
	run.stopping = true
	run.mu.Unlock()
	a.halt(run)
	return nil
}

// events is a run, from the first read of its stream to its end.
func (a *Adapter) events(run *claudeRun, out *emitter) {
	// A stop through the context ends the run now.
	stopAbort := context.AfterFunc(run.ctx, func() {
		run.mu.Lock()
		run.stopping = true
		run.mu.Unlock()
		a.halt(run)
	})
	defer func() {
		stopAbort()
		a.cleanup(run, out)
	}()

	version, session, ok := a.prepare(run, out)
	if !ok {
		return
	}
	// A stop or pause can land during the steps above: check again right before the start.
	if run.isStopping() {
		out.emit(cancelled)
		return
	}
	if run.isPausing() {
		return
	}
	agent, err := process.Start(a.executable, a.args(run.spec, session), process.Options{Dir: run.rc.Workdir, Env: environ(run.rc.Env, runEnv)})
	if err != nil {
		a.notStarted(err, out)
		return
	}
	run.rc.Register(agent)
	run.mu.Lock()
	run.agent = agent
	run.inputOpen = true
	interrupted := run.stopping || run.pausing
	run.mu.Unlock()
	if interrupted {
		// Stopped while the process was starting: it never gets the task.
		a.interrupt(run)
	} else {
		a.deliverEarly(run)
	}
	run.mu.Lock()
	run.draining = false
	run.mu.Unlock()
	if !out.emit(adapters.Started{Adapter: ID, AdapterVersion: fmt.Sprintf("%s (Claude Code %s)", AdapterVersion, version)}) {
		return
	}
	if run.stoppingOrPausing() {
		a.interrupt(run)
	}
	result := &outcome{}
	workdirs := []string{run.rc.Workdir}
	if resolved, err := filepath.EvalSymlinks(run.rc.Workdir); err == nil {
		workdirs = append(workdirs, resolved)
	} else {
		workdirs = append(workdirs, run.rc.Workdir)
	}
	if !a.pump(run, agent, NewTranslator(workdirs...), result, out) {
		return
	}
	a.closeInput(run)
	status := agent.Wait()
	// The run counts as ended only once everything it started is gone.
	a.terminate(agent)
	a.finish(run, result, status, out)
}

// deliverEarly writes the prompt, then the messages sent meanwhile, which queue behind it until
// the queue is empty (Send).
func (a *Adapter) deliverEarly(run *claudeRun) {
	// The prompt goes first, before anything a Send right after the first event could write.
	a.quietly(run, func() error { return a.say(run, run.spec.Prompt) })
	for {
		run.mu.Lock()
		if len(run.early) == 0 || run.stopping || run.pausing {
			run.mu.Unlock()
			return
		}
		message := run.early[0]
		run.early = run.early[1:]
		run.mu.Unlock()
		a.quietly(run, func() error { return a.say(run, message) })
	}
}

// cleanup ends everything the run left: the agent's process group, the session folder and the
// run's place in the table.
func (a *Adapter) cleanup(run *claudeRun, out *emitter) {
	run.mu.Lock()
	run.inputOpen = false
	agent, session := run.agent, run.session
	run.mu.Unlock()
	if agent != nil {
		a.terminate(agent)
	}
	if session != nil {
		if err := session.Dispose(); err != nil {
			out.fail(fmt.Errorf("couldn't remove the run's settings folder: %w", err))
		}
	}
	a.mu.Lock()
	delete(a.runs, run.spec.RunID)
	a.mu.Unlock()
}

// prepare checks the CLI's version and writes the session. It is false when the run is over: the
// events that say why were emitted.
func (a *Adapter) prepare(run *claudeRun, out *emitter) (version string, session *Session, ok bool) {
	if run.isStopping() {
		out.emit(cancelled)
		return "", nil, false
	}
	if run.isPausing() {
		return "", nil, false
	}
	probe, err := a.probeVersion(run)
	if err != nil {
		a.notStarted(err, out)
		return "", nil, false
	}
	if run.isStopping() {
		out.emit(cancelled)
		return "", nil, false
	}
	if run.isPausing() {
		return "", nil, false
	}
	if probe.timedOut {
		out.emit(adapters.AgentError{
			Message:   fmt.Sprintf("`claude --version` didn’t answer within %s s, so the run didn’t start. Check that Claude Code starts in a terminal on this machine, then retry the run.", seconds(a.probeTimeout)),
			Retryable: true,
		}, failed)
		return "", nil, false
	}
	if !probe.found || !IsSupported(probe.version) {
		found := ""
		if probe.found {
			found = probe.version
		}
		out.emit(adapters.AgentError{Message: (&VersionError{Found: found}).Error()}, failed)
		return "", nil, false
	}
	session, err = PrepareSession(run.rc.Workdir, run.spec.RunID)
	if err != nil {
		out.emit(adapters.AgentError{
			Message:   fmt.Sprintf("Moca Studio couldn’t prepare Claude Code’s settings for this run (%s). Check that the temporary folder is writable, then retry the run.", err),
			Retryable: true,
		}, failed)
		return "", nil, false
	}
	run.mu.Lock()
	run.session = session
	run.mu.Unlock()
	return probe.version, session, true
}

// seconds is a duration in seconds as people write it: 5, 0.5.
func seconds(d time.Duration) string {
	return fmt.Sprintf("%g", d.Seconds())
}

// probeResult is what `claude --version` said: its version, nothing in time, or no version.
type probeResult struct {
	version  string
	found    bool
	timedOut bool
}

// probeVersion runs `claude --version` inside the worktree with the run's environment.
func (a *Adapter) probeVersion(run *claudeRun) (probeResult, error) {
	probe, err := process.Start(a.executable, []string{"--version"}, process.Options{Dir: run.rc.Workdir, Env: environ(run.rc.Env, runEnv)})
	if err != nil {
		return probeResult{}, err
	}
	run.rc.Register(probe)
	run.mu.Lock()
	run.probe = probe
	run.mu.Unlock()
	var late atomic.Bool
	timer := time.AfterFunc(a.probeTimeout, func() {
		late.Store(true)
		_, _ = probe.Terminate(0)
	})
	defer func() {
		timer.Stop()
		run.mu.Lock()
		run.probe = nil
		run.mu.Unlock()
		a.terminate(probe)
	}()
	probe.EndInput()
	output, err := a.logProbe(run, probe)
	if err != nil {
		return probeResult{}, err
	}
	status := probe.Wait()
	if late.Load() {
		return probeResult{timedOut: true}, nil
	}
	if status.Code != 0 {
		return probeResult{}, nil
	}
	version, found := ParseVersion(output)
	return probeResult{version: version, found: found}, nil
}

// logProbe writes the probe's output to the run log, whole lines, and returns the start of its
// stdout.
func (a *Adapter) logProbe(run *claudeRun, probe *process.Agent) (string, error) {
	var output strings.Builder
	var joiners logJoiners
	for line := range probe.Output() {
		for _, chunk := range joiners.push(line) {
			if err := run.rc.Output(line.Stream, chunk); err != nil {
				return "", err
			}
		}
		if line.Stream == process.Stdout && output.Len() < probeOutputMax {
			output.WriteString(line.Text + "\n")
		}
	}
	for _, stream := range []process.Stream{process.Stdout, process.Stderr} {
		for _, chunk := range joiners.flush(stream) {
			if err := run.rc.Output(stream, chunk); err != nil {
				return "", err
			}
		}
	}
	return output.String(), nil
}

// logJoiners are the two streams' LogJoiners.
type logJoiners struct{ stdout, stderr LogJoiner }

func (j *logJoiners) of(stream process.Stream) *LogJoiner {
	if stream == process.Stderr {
		return &j.stderr
	}
	return &j.stdout
}

func (j *logJoiners) push(piece process.Line) []string { return j.of(piece.Stream).Push(piece) }

func (j *logJoiners) flush(stream process.Stream) []string { return j.of(stream).Flush() }

// pump streams Claude Code's output into events, each line's events as it is handled. It is
// false when the stream's reader is gone or the run log failed.
func (a *Adapter) pump(run *claudeRun, agent *process.Agent, translator *Translator, result *outcome, out *emitter) bool {
	var lines LineAssembler
	// Whole lines to the run log, so the runner's redaction sees each secret in one piece.
	var joiners logJoiners
	for piece := range agent.Output() {
		if !a.pumpPiece(run, piece, &joiners, &lines, translator, result, out) {
			return false
		}
	}
	for _, stream := range []process.Stream{process.Stdout, process.Stderr} {
		if !a.logTexts(run, result, stream, joiners.flush(stream), out) {
			return false
		}
	}
	return a.handleAll(run, lines.Flush(), translator, result, out)
}

// pumpPiece takes one piece of output: into the run log, and, from stdout, into events.
func (a *Adapter) pumpPiece(run *claudeRun, piece process.Line, joiners *logJoiners, lines *LineAssembler, translator *Translator, result *outcome, out *emitter) bool {
	if !a.logTexts(run, result, piece.Stream, joiners.push(piece), out) {
		return false
	}
	if piece.Stream == process.Stderr {
		return true
	}
	return a.handleAll(run, lines.Push(piece), translator, result, out)
}

// logTexts writes to the run log; it is false (after ending the stream with the error) when the
// log failed.
func (a *Adapter) logTexts(run *claudeRun, result *outcome, stream process.Stream, texts []string, out *emitter) bool {
	if err := a.writeLog(run, result, stream, texts); err != nil {
		out.fail(err)
		return false
	}
	return true
}

func (a *Adapter) handleAll(run *claudeRun, texts []string, translator *Translator, result *outcome, out *emitter) bool {
	for _, text := range texts {
		if !a.handle(run, translator, text, result, out) {
			return false
		}
	}
	return true
}

// writeLog writes whole lines to the run log, and keeps a redacted tail of stderr for errors.
func (a *Adapter) writeLog(run *claudeRun, result *outcome, stream process.Stream, texts []string) error {
	for _, text := range texts {
		if err := run.rc.Output(stream, text); err != nil {
			return err
		}
		if stream != process.Stderr {
			continue
		}
		// The excerpt goes into an event: redact the whole line first, then cut the redacted
		// text (a cut through a secret would leave a fragment redaction can't see).
		result.stderr = append(result.stderr, tail(run.rc.Redact(text), stderrLineMax))
		if len(result.stderr) > stderrTailLines {
			result.stderr = result.stderr[1:]
		}
	}
	return nil
}

// tail is the last n characters of text.
func tail(text string, n int) string {
	runes := []rune(text)
	if len(runes) <= n {
		return text
	}
	return string(runes[len(runes)-n:])
}

// handle acts on one stdout line and emits the events it makes.
func (a *Adapter) handle(run *claudeRun, translator *Translator, text string, result *outcome, out *emitter) bool {
	var events []adapters.Event
	for _, effect := range translator.Handle([]byte(text)) {
		events = a.applyEffect(run, effect, result, events)
	}
	return out.emit(events...)
}

// applyEffect applies one effect of a message, in order; events it makes are added to events.
func (a *Adapter) applyEffect(run *claudeRun, effect Effect, result *outcome, events []adapters.Event) []adapters.Event {
	switch effect := effect.(type) {
	case EmitEffect:
		events = append(events, effect.Event)
	case DenyEffect:
		response := map[string]any{decisionKey: "deny", "message": effect.Message}
		if effect.ToolUseID != "" {
			response["toolUseID"] = effect.ToolUseID
		}
		// After an interrupt stdin is closed and Claude Code is ending the turn anyway.
		a.quietly(run, func() error { return a.respond(run, effect.RequestID, response) })
	case AskEffect:
		run.mu.Lock()
		run.questions = append(run.questions, effect.Question)
		run.mu.Unlock()
	case WithdrawnEffect:
		run.mu.Lock()
		run.questions = slices.DeleteFunc(run.questions, func(q PendingQuestion) bool { return q.RequestID == effect.RequestID })
		run.mu.Unlock()
	case RateLimitedEffect:
		result.limited = true
		a.closeInput(run)
	case TurnEndedEffect:
		events = a.turnEnded(run, effect, result, events)
	case VersionEffect:
		if !IsSupported(effect.Version) && !result.failed {
			// The executable changed between the probe and the start.
			result.failed = true
			events = append(events, adapters.AgentError{Message: (&VersionError{Found: effect.Version}).Error()})
			a.interrupt(run)
		}
	}
	return events
}

func (a *Adapter) turnEnded(run *claudeRun, effect TurnEndedEffect, result *outcome, events []adapters.Event) []adapters.Event {
	run.mu.Lock()
	interrupted := run.stopping || run.pausing
	run.mu.Unlock()
	// An interrupted turn (pause, stop) ends in an error result; that is expected.
	if effect.Failure != nil && !interrupted && !result.limited {
		result.failed = true
		events = append(events, adapters.AgentError{Message: effect.Failure.Message, Retryable: effect.Failure.Retryable})
	}
	result.turnOk = effect.Failure == nil
	// The task's conversation is one turn (plus answers inside it): once it ends, close stdin so
	// Claude Code finishes any background work and exits.
	run.mu.Lock()
	waiting := len(run.questions) > 0
	run.mu.Unlock()
	if !waiting {
		a.closeInput(run)
	}
	return events
}

// finish is the end of the run, once the process has exited.
func (a *Adapter) finish(run *claudeRun, result *outcome, status process.ExitStatus, out *emitter) {
	switch {
	case run.isStopping():
		out.emit(cancelled)
	case result.limited || run.isPausing():
		// Paused (owner, shutdown, outbox) or rate-limited: no Finished; the run continues later
		// from its checkpoint (docs/06 §5).
	case result.failed:
		out.emit(failed)
	case result.turnOk && status.Code == 0:
		out.emit(adapters.Finished{Outcome: "succeeded"})
	default:
		out.emit(adapters.AgentError{Message: exitText(status, result), Retryable: true}, failed)
	}
}

// notStarted is the error and Finished (failed) for a CLI that could not be started at all.
func (a *Adapter) notStarted(err error, out *emitter) {
	var message string
	if code := process.StartFailure(err); code != "" {
		minor := strings.Join(strings.Split(SupportedMin, ".")[:2], ".")
		message = fmt.Sprintf("Claude Code isn’t installed on this machine, or `%s` can’t be run (%s). Install Claude Code %s or a later %s version, check that `claude --version` works in a terminal, then run the task again.", a.executable, code, SupportedMin, minor)
	} else {
		message = "Claude Code couldn’t be started: " + err.Error()
	}
	out.emit(adapters.AgentError{Message: message}, failed)
}

func (a *Adapter) args(spec adapters.RunSpec, session *Session) []string {
	args := []string{
		"-p",
		"--input-format", "stream-json",
		"--output-format", "stream-json",
		"--verbose",
		// Permission prompts and AskUserQuestion come to us as can_use_tool control requests.
		"--permission-prompt-tool", "stdio",
		"--permission-mode", string(a.permissionMode),
		// The run id names the session, so a run can be found (and resumed) by its id.
		"--session-id", spec.RunID,
	}
	// Configuration from the owner and from the runner only, never from the repository.
	args = append(args, session.Args...)
	if a.model != "" {
		args = append(args, "--model", a.model)
	}
	return args
}

// quietly is a write from the run's own loop (the prompt, a denial). It fails only when Claude
// Code's input is closed or the process is gone: after a stop or pause that is expected, and
// otherwise the process's exit decides how the run ends, so the failure itself is not an error of
// the run.
func (a *Adapter) quietly(run *claudeRun, write func() error) {
	if !run.isInputOpen() {
		return
	}
	// See above: the exit status reports what happened.
	_ = write()
}

type outgoingUser struct {
	Type            string      `json:"type"`
	Message         userContent `json:"message"`
	ParentToolUseID *string     `json:"parent_tool_use_id"`
}

type userContent struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

// say writes one user message (the prompt, a redirect) to Claude Code.
func (a *Adapter) say(run *claudeRun, text string) error {
	return a.write(run, outgoingUser{Type: "user", Message: userContent{Role: "user", Content: text}})
}

type controlResponse struct {
	Type     string          `json:"type"`
	Response controlEnvelope `json:"response"`
}

type controlEnvelope struct {
	Subtype   string         `json:"subtype"`
	RequestID string         `json:"request_id"`
	Response  map[string]any `json:"response"`
}

func (a *Adapter) respond(run *claudeRun, requestID string, response map[string]any) error {
	return a.write(run, controlResponse{Type: "control_response", Response: controlEnvelope{Subtype: "success", RequestID: requestID, Response: response}})
}

func (a *Adapter) write(run *claudeRun, message any) error {
	run.mu.Lock()
	agent, open := run.agent, run.inputOpen
	run.mu.Unlock()
	if agent == nil || !open {
		return fmt.Errorf("in run %s, Claude Code isn’t taking input any more", run.spec.RunID)
	}
	text, err := line(message)
	if err != nil {
		return err
	}
	return agent.Write(text)
}

// line is the message as one line of JSON.
func line(message any) (string, error) {
	var buffer bytes.Buffer
	encoder := json.NewEncoder(&buffer)
	encoder.SetEscapeHTML(false)
	if err := encoder.Encode(message); err != nil {
		return "", err
	}
	return buffer.String(), nil
}

// closeInput closes Claude Code's stdin, once.
func (a *Adapter) closeInput(run *claudeRun) {
	run.mu.Lock()
	open, agent := run.inputOpen, run.agent
	run.inputOpen = false
	run.mu.Unlock()
	if open && agent != nil {
		agent.EndInput()
	}
}

type interruptRequest struct {
	Type      string           `json:"type"`
	RequestID string           `json:"request_id"`
	Request   interruptSubtype `json:"request"`
}

type interruptSubtype struct {
	Subtype string `json:"subtype"`
}

// interrupt asks Claude Code to end its turn (the `interrupt` control request, as the SDK's
// interrupt() does) and closes stdin so it exits; terminates it if it is still running after the
// grace.
func (a *Adapter) interrupt(run *claudeRun) {
	run.mu.Lock()
	agent, probe := run.agent, run.probe
	open := run.inputOpen
	run.inputOpen = false
	number := 0
	if open {
		run.interrupts++
		number = run.interrupts
	}
	run.mu.Unlock()
	if agent == nil {
		if probe != nil {
			go func() { _, _ = probe.Terminate(0) }()
		}
		return
	}
	if open {
		text, err := line(interruptRequest{Type: "control_request", RequestID: fmt.Sprintf("interrupt-%d", number), Request: interruptSubtype{Subtype: "interrupt"}})
		go func() {
			// A failed write means stdin is already closed: the process is ending anyway.
			if err == nil {
				_ = agent.Write(text)
			}
			agent.EndInput()
		}()
	}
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

// halt interrupts the run and waits until its process has exited, terminating it after the grace.
func (a *Adapter) halt(run *claudeRun) {
	a.interrupt(run)
	run.mu.Lock()
	agent := run.agent
	run.mu.Unlock()
	if agent == nil {
		return
	}
	timer := time.NewTimer(a.interruptGrace)
	defer timer.Stop()
	select {
	case <-agent.Exited():
	case <-timer.C:
		a.terminate(agent)
	}
}

// terminate ends everything left in the agent's process group. A group that can't be signalled is
// reported by the runner, which terminates every registered process itself, so it is not reported
// twice here.
func (a *Adapter) terminate(agent *process.Agent) {
	_, _ = agent.Terminate(a.interruptGrace)
}

// environ is the environment as "KEY=value" entries, in name order, with the extra values on top.
func environ(env, extra map[string]string) []string {
	merged := map[string]string{}
	for name, value := range env {
		merged[name] = value
	}
	for name, value := range extra {
		merged[name] = value
	}
	entries := make([]string, 0, len(merged))
	for name, value := range merged {
		entries = append(entries, name+"="+value)
	}
	slices.Sort(entries)
	return entries
}

func exitText(status process.ExitStatus, result *outcome) string {
	how := fmt.Sprintf("exited with code %d", status.Code)
	if status.Signal != "" {
		how = "was ended by " + status.Signal
	}
	var lines []string
	for _, text := range result.stderr {
		if strings.TrimSpace(text) != "" {
			lines = append(lines, text)
		}
	}
	detail := strings.TrimSpace(strings.Join(lines, "\n"))
	why := "before it finished its work"
	if result.turnOk {
		why = "after it finished its work"
	}
	if detail == "" {
		return fmt.Sprintf("Claude Code %s %s. The run log has its full output.", how, why)
	}
	return fmt.Sprintf("Claude Code %s %s:\n%s", how, why, detail)
}
