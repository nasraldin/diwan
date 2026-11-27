// Package runmgr is the run lifecycle on a machine (docs/03 §2.4, docs/06 §5): it prepares the
// sandbox, fills secrets from the keychain, starts the adapter, stamps every event with the
// run's next seq and makes it durable before it is sent, writes the run log, and on the way out
// makes the checkpoint commit and checks the handoff note.
package runmgr

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"sync"
	"time"

	"node/internal/adapters"
	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/runner"
	"node/internal/runner/channel"
	"node/internal/runner/git"
	"node/internal/runner/home"
	"node/internal/runner/keystore"
	"node/internal/runner/outbox"
	"node/internal/runner/redact"
)

const (
	outboxRunMax     = 64 * 1024 * 1024
	outboxTotalMax   = 256 * 1024 * 1024
	runLogMax        = 256 * 1024 * 1024
	iteratorClose    = 10 * time.Second
	agentStopGrace   = 5 * time.Second
	shutdownGrace    = 30 * time.Second
	outboxPauseGrace = 30 * time.Second
	textMax          = 16384

	cleanupTimeout = "The agent's adapter didn't finish cleaning up in time. Check the adapter, then retry the run."
	outboxFull     = "Moca Studio paused this run: the server hasn’t received its events for a while, and this machine stopped storing more. It continues from its checkpoint once the server is back."
	outboxStopped  = "Moca Studio stopped this run: the server didn’t receive its events for too long, and this machine had no room to store more. Retry it from its checkpoint once the server is back."
	handoffMissing = "HANDOFF.md was not updated in this run, or it is missing or empty. Every run must leave an updated handoff note (docs/06 §5)."
	restarted      = "The runner stopped while this run was going. Continue it from its last checkpoint."
	noFinish       = "The agent stopped without reporting that it finished."
	stoppedEarly   = "The run was stopped before its agent started."
	usageRejected  = "The agent reported usage Moca Studio can’t count; it is not included in the run’s usage."

	stamp = "2006-01-02T15:04:05.000Z"
)

// Config is how a manager is built. Zero durations and caps take the defaults above.
type Config struct {
	Env            runner.RunsEnv
	Adapters       []adapters.Adapter
	Now            func() time.Time
	ShutdownGrace  time.Duration
	OutboxRunMax   int64
	OutboxTotalMax int64
	PauseGrace     time.Duration
	IteratorClose  time.Duration
	LogMax         int64
	Environ        func() []string
	SecretRegistry *redact.SecretRegistry
}

// Manager implements runner.Runs.
type Manager struct {
	home       *home.Folder
	outbox     *outbox.Outbox
	secrets    keystore.Store
	log        *slog.Logger
	machine    string
	max        int
	now        func() time.Time
	grace      time.Duration
	runMax     int64
	totalMax   int64
	pauseGrace time.Duration
	closeWait  time.Duration
	logMax     int64
	environ    func() []string
	registry   *redact.SecretRegistry

	adapters map[string]adapters.Adapter
	order    []adapters.Adapter

	mu   sync.Mutex
	runs map[string]*reservation
	ids  []string
}

// New builds a manager. A nil logger discards; a nil registry is a new one. The logger is
// wrapped so every line is scrubbed of injected secrets.
func New(cfg Config) (*Manager, error) {
	if cfg.Env.Logger == nil {
		cfg.Env.Logger = slog.New(slog.DiscardHandler)
	}
	if cfg.SecretRegistry == nil {
		cfg.SecretRegistry = &redact.SecretRegistry{}
	}
	if cfg.Now == nil {
		cfg.Now = time.Now
	}
	if cfg.Environ == nil {
		cfg.Environ = os.Environ
	}
	if cfg.ShutdownGrace <= 0 {
		cfg.ShutdownGrace = shutdownGrace
	}
	if cfg.OutboxRunMax <= 0 {
		cfg.OutboxRunMax = outboxRunMax
	}
	if cfg.OutboxTotalMax <= 0 {
		cfg.OutboxTotalMax = outboxTotalMax
	}
	if cfg.PauseGrace <= 0 {
		cfg.PauseGrace = outboxPauseGrace
	}
	if cfg.IteratorClose <= 0 {
		cfg.IteratorClose = iteratorClose
	}
	if cfg.LogMax <= 0 {
		cfg.LogMax = runLogMax
	}
	byID := make(map[string]adapters.Adapter, len(cfg.Adapters))
	for _, adapter := range cfg.Adapters {
		byID[adapter.ID()] = adapter
	}
	return &Manager{
		home: cfg.Env.Home, outbox: cfg.Env.Outbox, secrets: cfg.Env.Secrets,
		log: redact.Logger(cfg.Env.Logger, cfg.SecretRegistry.Text), machine: cfg.Env.MachineName,
		max: cfg.Env.MaxConcurrency, now: cfg.Now, grace: cfg.ShutdownGrace,
		runMax: cfg.OutboxRunMax, totalMax: cfg.OutboxTotalMax, pauseGrace: cfg.PauseGrace,
		closeWait: cfg.IteratorClose, logMax: cfg.LogMax, environ: cfg.Environ,
		registry: cfg.SecretRegistry, adapters: byID, order: cfg.Adapters,
		runs: map[string]*reservation{},
	}, nil
}

type reservation struct {
	spec    *channel.RunSpec
	cancel  context.CancelFunc
	ctx     context.Context
	run     *active
	started chan struct{}
	result  *channel.RunnerCommandError
}

type active struct {
	spec        *channel.RunSpec
	adapter     adapters.Adapter
	box         *outbox.Run
	workdir     string
	git         *git.HardenedGit
	baseline    string
	redactor    *redact.Redactor
	cancel      context.CancelFunc
	ctx         context.Context
	log         *runLog
	procs       []adapters.Stoppable
	pausing     bool
	pauseReason string
	done        chan struct{}
	emitMu      sync.Mutex
	procMu      sync.Mutex
}

type failure struct {
	code, message string
	retryable     bool
}

// Recover closes the runs a previous process left open.
func (m *Manager) Recover(ctx context.Context) error {
	for _, run := range m.outbox.List() {
		if run.Closed() || m.has(run.ID()) {
			continue
		}
		if err := m.recoverOne(run); err != nil {
			return err
		}
	}
	return nil
}

func (m *Manager) recoverOne(run *outbox.Run) error {
	if last, ok := run.Last(); ok && (last.Type == "finished" || last.Type == "paused") {
		return run.Close()
	}
	m.log.Warn("closing a run the previous runner left open", "runId", run.ID())
	empty := redact.NewRedactor(nil)
	holder := &active{box: run}
	if err := m.emit(run, empty, holder, adapters.AgentError{Message: restarted, Retryable: true, Code: strPtr("RUNNER_RESTARTED")}); err != nil {
		return err
	}
	if err := m.emit(run, empty, holder, adapters.Finished{Outcome: "failed"}); err != nil {
		return err
	}
	return run.Close()
}

// Adapters are the agent adapters this runner has, in registration order.
func (m *Manager) Adapters() []*domainv1.RunnerAdapter {
	out := make([]*domainv1.RunnerAdapter, len(m.order))
	for i, adapter := range m.order {
		out[i] = &domainv1.RunnerAdapter{Id: adapter.ID(), Version: adapter.Version()}
	}
	return out
}

// ActiveRuns are the ids of the runs going on, in the order they were accepted.
func (m *Manager) ActiveRuns() []string {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := make([]string, 0, len(m.ids))
	for _, id := range m.ids {
		if m.runs[id] != nil {
			out = append(out, id)
		}
	}
	return out
}

// Redact removes injected secret values from text.
func (m *Manager) Redact(text string) string { return m.registry.Text(text) }

// Start reserves the run and prepares it. A run this machine already has is left as it is.
func (m *Manager) Start(ctx context.Context, spec *channel.RunSpec) (*channel.RunnerCommandError, error) {
	if spec == nil {
		return refusal("invalid_run", "a run needs a spec"), nil
	}
	m.mu.Lock()
	if m.runs[spec.RunID] != nil || m.outbox.Get(spec.RunID) != nil {
		m.mu.Unlock()
		return nil, nil
	}
	adapter := m.adapters[spec.Adapter]
	if adapter == nil {
		m.mu.Unlock()
		return refusal("unknown_adapter", fmt.Sprintf("This machine has no %s adapter", spec.Adapter)), nil
	}
	if len(m.ids) >= m.max {
		m.mu.Unlock()
		return refusal("at_capacity", fmt.Sprintf("This machine runs at most %d at once", m.max)), nil
	}
	runCtx, cancel := context.WithCancel(context.Background())
	res := &reservation{spec: spec, cancel: cancel, ctx: runCtx, started: make(chan struct{})}
	m.runs[spec.RunID] = res
	m.ids = append(m.ids, spec.RunID)
	m.mu.Unlock()
	go m.launch(res, adapter)
	select {
	case <-res.started:
		return res.result, nil
	default:
	}
	select {
	case <-res.started:
		return res.result, nil
	case <-ctx.Done():
		m.mu.Lock()
		begun := res.run != nil
		m.mu.Unlock()
		if begun {
			return nil, nil
		}
		cancel()
		<-res.started
		return res.result, nil
	}
}

func (m *Manager) launch(res *reservation, adapter adapters.Adapter) {
	defer func() {
		if rec := recover(); rec != nil {
			res.result = refusal("runner_failed", m.registry.Text(fmt.Sprint(rec)))
			m.log.Error("run could not start", "runId", res.spec.RunID, "err", rec)
		}
		if res.result != nil {
			m.forget(res.spec.RunID)
		}
		close(res.started)
	}()
	result, err := m.prepare(res, adapter)
	if err != nil {
		m.log.Error("run could not start", "runId", res.spec.RunID, "err", err)
		res.result = classify(err, m.registry.Text(err.Error()))
		return
	}
	res.result = result
}

// Send delivers a message to a run that is already going.
func (m *Manager) Send(_ context.Context, runID, message string) (*channel.RunnerCommandError, error) {
	return m.forward(runID, "send", func(run *active) error { return run.adapter.Send(runID, message) }), nil
}

// Pause asks the agent to stop at a safe point. A run still starting is stopped before its agent runs.
func (m *Manager) Pause(_ context.Context, runID string) (*channel.RunnerCommandError, error) {
	return m.forward(runID, "pause", func(run *active) error {
		markPausing(run, "requested")
		return run.adapter.Pause(runID)
	}), nil
}

// Stop cancels the run. A run still starting never starts its agent.
func (m *Manager) Stop(_ context.Context, runID string) (*channel.RunnerCommandError, error) {
	return m.forward(runID, "stop", func(run *active) error {
		run.cancel()
		return run.adapter.Stop(runID)
	}), nil
}

// Discard stops a run the server will never take events for.
func (m *Manager) Discard(_ context.Context, runID string) error {
	res := m.get(runID)
	if res == nil {
		return nil
	}
	res.cancel()
	<-res.started
	run := m.runOf(res)
	if run == nil {
		return nil
	}
	_ = run.adapter.Stop(runID)
	<-run.done
	return nil
}

// Shutdown pauses running runs so they checkpoint, and stops any still going after the grace period.
func (m *Manager) Shutdown(ctx context.Context) error {
	pending := m.reservations()
	for _, res := range pending {
		<-res.started
	}
	going := m.pauseForShutdown(pending)
	grace, stop := context.WithTimeout(ctx, m.grace)
	defer stop()
	if !waitRuns(grace, going) {
		for _, run := range going {
			run.cancel()
		}
		waitRuns(ctx, going)
	}
	return nil
}

func (m *Manager) reservations() []*reservation {
	m.mu.Lock()
	defer m.mu.Unlock()
	var pending []*reservation
	for _, id := range m.ids {
		if res := m.runs[id]; res != nil {
			pending = append(pending, res)
			if res.run == nil {
				res.cancel()
			}
		}
	}
	return pending
}

func (m *Manager) pauseForShutdown(pending []*reservation) []*active {
	var going []*active
	for _, res := range pending {
		run := m.runOf(res)
		if run == nil {
			continue
		}
		going = append(going, run)
		markPausing(run, "runner_stopping")
		if err := run.adapter.Pause(run.spec.RunID); err != nil {
			m.log.Warn("pause failed; stopping", "runId", run.spec.RunID, "err", err)
			run.cancel()
		}
	}
	return going
}

// Wait blocks until the run has ended, or ctx does.
func (m *Manager) Wait(ctx context.Context, runID string) error {
	res := m.get(runID)
	if res == nil {
		return nil
	}
	select {
	case <-res.started:
	case <-ctx.Done():
		return ctx.Err()
	}
	run := m.runOf(res)
	if run == nil {
		return nil
	}
	select {
	case <-run.done:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (m *Manager) forward(runID, kind string, action func(*active) error) *channel.RunnerCommandError {
	res := m.get(runID)
	if res == nil {
		return refusal("unknown_run", fmt.Sprintf("No run %s is going on this machine", runID))
	}
	run := m.runOf(res)
	if run == nil {
		if kind == "send" {
			return refusal("run_not_ready", fmt.Sprintf("Run %s is still starting; send the message again", runID))
		}
		res.cancel()
		return nil
	}
	if err := action(run); err != nil {
		return refusal("adapter_failed", m.registry.Text(err.Error()))
	}
	return nil
}

func (m *Manager) get(id string) *reservation {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.runs[id]
}

func (m *Manager) runOf(res *reservation) *active {
	m.mu.Lock()
	defer m.mu.Unlock()
	return res.run
}

func (m *Manager) has(id string) bool { return m.get(id) != nil }

func (m *Manager) forget(id string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	delete(m.runs, id)
	next := make([]string, 0, len(m.ids))
	for _, item := range m.ids {
		if item != id {
			next = append(next, item)
		}
	}
	m.ids = next
}

func markPausing(run *active, reason string) {
	run.procMu.Lock()
	defer run.procMu.Unlock()
	run.pausing = true
	if run.pauseReason == "" {
		run.pauseReason = reason
	}
}

func (run *active) isPausing() (bool, string) {
	run.procMu.Lock()
	defer run.procMu.Unlock()
	return run.pausing, run.pauseReason
}

func refusal(code, message string) *channel.RunnerCommandError {
	return &channel.RunnerCommandError{Code: code, Message: message}
}

func classify(err error, message string) *channel.RunnerCommandError {
	var missing *keystore.Error
	if errors.As(err, &missing) {
		return refusal("secret_missing", message)
	}
	var version *git.VersionError
	if errors.As(err, &version) {
		return refusal("git_unsupported", message)
	}
	var branch *home.BranchExistsError
	if errors.As(err, &branch) {
		return refusal("branch_exists", message)
	}
	var guard *home.PathGuardError
	var worktree *git.WorktreeError
	if errors.As(err, &guard) || errors.As(err, &worktree) {
		return refusal("worktree_failed", message)
	}
	return refusal("runner_failed", message)
}

func strPtr(value string) *string { return &value }

func waitRuns(ctx context.Context, runs []*active) bool {
	if len(runs) == 0 {
		return true
	}
	done := make(chan struct{})
	go func() {
		for _, run := range runs {
			<-run.done
		}
		close(done)
	}()
	select {
	case <-done:
		return true
	case <-ctx.Done():
		return false
	}
}
