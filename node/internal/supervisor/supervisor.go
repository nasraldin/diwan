package supervisor

import (
	"context"
	"errors"
	"log/slog"
	"runtime"
	"sync"
	"time"
)

// Service is one managed service (PostgreSQL; later the knowledge graph).
type Service interface {
	Name() string
	// Start starts it, or adopts a copy still running from before, and returns once it is ready
	// (the readiness gate). It returns a *Failure when it cannot start; any other error counts as
	// start_failed. ctx ends when the supervisor gives up waiting or stops.
	Start(ctx context.Context) error
	// Stop stops it, cleanly if it can. Safe at any time, also while starting.
	Stop(ctx context.Context) error
	// Check is one health check: true when healthy.
	Check(ctx context.Context) bool
	// OnExit registers a function called when it stops on its own after it started.
	OnExit(func())
}

// Backoff is the wait before restart n: Initial × 2^(n−1), at most Max.
type Backoff struct{ Initial, Max time.Duration }

// CrashLoop is more restarts of one service than MaxRestarts within Window.
type CrashLoop struct {
	MaxRestarts int
	Window      time.Duration
}

// Options configure a Supervisor. Zero durations take the defaults of the desktop's control
// plane: health every 5 s, unhealthy after 3 failures, checks of 3 s, starts of 120 s, backoff
// 1–30 s, a crash loop at 5 restarts in 5 minutes.
type Options struct {
	// Services, in start order; each needs every one before it.
	Services []Service
	Logger   *slog.Logger
	// Prepare runs before the first service starts (the data folder, its lock); Release after the
	// last one stopped.
	Prepare, Release func(context.Context) error
	HealthInterval   time.Duration
	UnhealthyAfter   int
	CheckTimeout     time.Duration
	StartTimeout     time.Duration
	Backoff          Backoff
	CrashLoop        CrashLoop
}

func (o *Options) defaults() {
	if o.Logger == nil {
		o.Logger = slog.New(slog.DiscardHandler)
	}
	setDuration(&o.HealthInterval, 5*time.Second)
	setDuration(&o.CheckTimeout, 3*time.Second)
	setDuration(&o.StartTimeout, 120*time.Second)
	setDuration(&o.Backoff.Initial, time.Second)
	setDuration(&o.Backoff.Max, 30*time.Second)
	setDuration(&o.CrashLoop.Window, 5*time.Minute)
	if o.UnhealthyAfter == 0 {
		o.UnhealthyAfter = 3
	}
	if o.CrashLoop.MaxRestarts == 0 {
		o.CrashLoop.MaxRestarts = 5
	}
}

func setDuration(d *time.Duration, def time.Duration) {
	if *d == 0 {
		*d = def
	}
}

type entry struct {
	svc          Service
	state        State
	restarts     int
	lastError    *Error
	failures     int
	restartTimes []time.Time
	restarting   chan struct{} // closed when the running restart loop ends; nil when none
	// exitedWhileRestarting: it exited again after its restart loop made it ready but before the
	// loop ended; the loop restarts it once more as it ends, so no exit is lost.
	exitedWhileRestarting bool
}

// Supervisor starts the services in order, waits for each to be ready, checks their health,
// restarts a service that exits or stays unhealthy (with exponential backoff), and stops
// everything in reverse order. A service that keeps failing is a crash loop: everything stops
// and the status is failed with crash_loop until Retry. Stopping the supervisor stops the
// services; a client going away does not (the node outlives its clients).
type Supervisor struct {
	opts      Options
	mu        sync.Mutex
	entries   []*entry
	listeners map[int]func(Status)
	nextID    int
	phase     Phase
	err       *Error
	running   chan Status // the start in progress or done; nil when none
	stopping  chan struct{}
	halt      context.Context
	cancel    context.CancelFunc
	health    chan struct{} // closed when the health loop ends
	prepared  bool
}

// New returns a stopped supervisor for opts.
func New(opts Options) *Supervisor {
	opts.defaults()
	s := &Supervisor{opts: opts, phase: PhaseStopped, listeners: map[int]func(Status){}}
	s.halt, s.cancel = context.WithCancel(context.Background())
	s.cancel()
	for _, svc := range opts.Services {
		e := &entry{svc: svc, state: StateStopped}
		s.entries = append(s.entries, e)
		svc.OnExit(func() { s.handleExit(e) })
	}
	return s
}

// Status is the current status.
func (s *Supervisor) Status() Status {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.statusLocked()
}

func (s *Supervisor) statusLocked() Status {
	st := Status{Phase: s.phase, Error: s.err}
	for _, e := range s.entries {
		st.Services = append(st.Services, ServiceStatus{Name: e.svc.Name(), State: e.state, Restarts: e.restarts, LastError: e.lastError})
	}
	return st
}

// Subscribe calls listener with every new status; the returned function unsubscribes.
func (s *Supervisor) Subscribe(listener func(Status)) func() {
	s.mu.Lock()
	defer s.mu.Unlock()
	id := s.nextID
	s.nextID++
	s.listeners[id] = listener
	return func() {
		s.mu.Lock()
		defer s.mu.Unlock()
		delete(s.listeners, id)
	}
}

func (s *Supervisor) notify() {
	s.mu.Lock()
	st := s.statusLocked()
	listeners := make([]func(Status), 0, len(s.listeners))
	for _, l := range s.listeners {
		listeners = append(listeners, l)
	}
	s.mu.Unlock()
	for _, l := range listeners {
		l(st)
	}
}

func (s *Supervisor) setPhase(p Phase) {
	s.mu.Lock()
	changed := s.phase != p
	s.phase = p
	code := ""
	if s.err != nil {
		code = string(s.err.Code)
	}
	s.mu.Unlock()
	if changed {
		s.opts.Logger.Info("supervisor phase", "phase", p, "error", code)
		s.notify()
	}
}

func (s *Supervisor) setState(e *entry, st State) {
	s.mu.Lock()
	if e.state == st {
		s.mu.Unlock()
		return
	}
	e.state = st
	if s.phase == PhaseReady || s.phase == PhaseDegraded {
		s.phase = PhaseReady
		for _, each := range s.entries {
			if each.state != StateReady {
				s.phase = PhaseDegraded
			}
		}
	}
	restarts := e.restarts
	s.mu.Unlock()
	s.opts.Logger.Info("service state", "service", e.svc.Name(), "state", st, "restarts", restarts)
	s.notify()
}

func (s *Supervisor) stateOf(e *entry) State {
	s.mu.Lock()
	defer s.mu.Unlock()
	return e.state
}

// Start starts everything and returns the status once it is ready or failed. A second call
// while a start runs or after it returns the same result.
func (s *Supervisor) Start() Status {
	s.mu.Lock()
	if s.running == nil {
		s.running = make(chan Status, 1)
		s.halt, s.cancel = context.WithCancel(context.Background())
		s.err = nil
		running, halt := s.running, s.halt
		s.mu.Unlock()
		go func() { running <- s.run(halt) }()
	} else {
		s.mu.Unlock()
	}
	s.mu.Lock()
	running := s.running
	s.mu.Unlock()
	st := <-running
	running <- st // later callers read the same result
	return st
}

// Retry, after failed, stops what is left and starts again with the restart counts cleared.
func (s *Supervisor) Retry() Status {
	if s.Status().Phase != PhaseFailed {
		return s.Status()
	}
	s.Stop()
	s.mu.Lock()
	for _, e := range s.entries {
		e.restarts, e.restartTimes, e.lastError = 0, nil, nil
	}
	s.err = nil
	s.mu.Unlock()
	return s.Start()
}

// Stop stops every service in reverse order and runs Release. Concurrent calls wait for the
// same stop.
func (s *Supervisor) Stop() {
	s.mu.Lock()
	if s.stopping != nil {
		ch := s.stopping
		s.mu.Unlock()
		<-ch
		return
	}
	s.stopping = make(chan struct{})
	ch := s.stopping
	s.mu.Unlock()
	s.shutdown()
	s.mu.Lock()
	s.stopping = nil
	s.mu.Unlock()
	close(ch)
}

func (s *Supervisor) run(halt context.Context) Status {
	s.setPhase(PhaseStarting)
	s.mu.Lock()
	prepared := s.prepared
	s.mu.Unlock()
	if !prepared && s.opts.Prepare != nil {
		if err := s.opts.Prepare(halt); err != nil {
			return s.startFailed(halt, err)
		}
	}
	s.mu.Lock()
	s.prepared = true
	s.mu.Unlock()
	for _, e := range s.entries {
		if halt.Err() != nil {
			break
		}
		if err := s.startService(halt, e); err != nil {
			return s.startFailed(halt, err)
		}
	}
	if halt.Err() != nil {
		return s.Status()
	}
	s.setPhase(PhaseReady)
	health := make(chan struct{})
	s.mu.Lock()
	s.health = health
	s.mu.Unlock()
	go func() {
		defer close(health)
		s.checkHealth(halt)
	}()
	return s.Status()
}

func (s *Supervisor) startFailed(halt context.Context, err error) Status {
	if halt.Err() == nil {
		f := asFailure(err, "")
		s.opts.Logger.Error("services failed to start", "error", f)
		e := NewError(f.Code, f.Service, runtime.GOOS)
		s.fail(&e, nil)
	}
	return s.Status()
}

func asFailure(err error, service string) *Failure {
	var f *Failure
	if errors.As(err, &f) {
		return f
	}
	return &Failure{Code: CodeStartFailed, Service: service, Detail: "unexpected error", Err: err}
}

// startService starts one service under the start timeout. A start cut off by the timeout may
// still bring its program up: it is given time to settle (it sees the cancelled context), then
// whatever it left running is stopped.
func (s *Supervisor) startService(halt context.Context, e *entry) error {
	name := e.svc.Name()
	s.setState(e, StateStarting)
	ctx, cancel := context.WithCancel(halt)
	defer cancel()
	done := make(chan error, 1)
	go func() { done <- e.svc.Start(ctx) }()
	timer := time.NewTimer(s.opts.StartTimeout)
	defer timer.Stop()
	var err error
	select {
	case err = <-done:
	case <-timer.C:
		err = &Failure{Code: CodeStartTimeout, Service: name, Detail: "not ready after " + s.opts.StartTimeout.String()}
		cancel()
		select {
		case late := <-done:
			s.opts.Logger.Debug("a cut-off start settled", "service", name, "error", late)
		case <-time.After(30 * time.Second):
		}
	}
	if err == nil {
		s.mu.Lock()
		e.failures = 0
		s.mu.Unlock()
		s.setState(e, StateReady)
		return nil
	}
	f := asFailure(err, name)
	if f.Service == "" {
		f.Service = name
	}
	se := NewError(f.Code, f.Service, runtime.GOOS)
	s.mu.Lock()
	e.lastError = &se
	s.mu.Unlock()
	cancel()
	stopCtx, stopCancel := context.WithTimeout(context.Background(), time.Minute)
	if stopErr := e.svc.Stop(stopCtx); stopErr != nil {
		s.opts.Logger.Warn("stop after failure", "service", name, "error", stopErr)
	}
	stopCancel()
	s.setState(e, StateStopped)
	return f
}

func (s *Supervisor) handleExit(e *entry) {
	s.mu.Lock()
	live := (s.phase == PhaseReady || s.phase == PhaseDegraded) && (e.state == StateReady || e.state == StateUnhealthy)
	s.mu.Unlock()
	if !live {
		return
	}
	s.opts.Logger.Warn("service exited", "service", e.svc.Name())
	s.scheduleRestart(e)
}

// scheduleRestart begins a restart at once, as the desktop's does before its first wait: the
// crash-loop check and the move to restarting happen before it returns, so the status never
// says ready for a service that has exited. The backoff and the new start run in the background.
func (s *Supervisor) scheduleRestart(e *entry) {
	s.mu.Lock()
	if e.restarting != nil && e.state == StateReady {
		e.exitedWhileRestarting = true
	}
	if e.restarting != nil || s.halt.Err() != nil {
		s.mu.Unlock()
		return
	}
	done := make(chan struct{})
	e.restarting = done
	halt := s.halt
	s.mu.Unlock()
	n, ok := s.beginRestart(e)
	go func() {
		defer func() {
			s.mu.Lock()
			e.restarting = nil
			again := e.exitedWhileRestarting && e.state == StateReady
			e.exitedWhileRestarting = false
			s.mu.Unlock()
			close(done)
			if again {
				s.handleExit(e)
			}
		}()
		if !ok {
			se := NewError(CodeCrashLoop, e.svc.Name(), runtime.GOOS)
			s.fail(&se, e)
			return
		}
		s.restartLoop(halt, e, n)
	}()
}

// beginRestart counts one restart and marks the service restarting; false when it would be one
// restart too many in the crash-loop window.
func (s *Supervisor) beginRestart(e *entry) (int, bool) {
	now := time.Now()
	s.mu.Lock()
	kept := e.restartTimes[:0]
	for _, at := range e.restartTimes {
		if at.After(now.Add(-s.opts.CrashLoop.Window)) {
			kept = append(kept, at)
		}
	}
	e.restartTimes = kept
	if len(e.restartTimes) >= s.opts.CrashLoop.MaxRestarts {
		se := NewError(CodeCrashLoop, e.svc.Name(), runtime.GOOS)
		e.lastError = &se
		n := len(e.restartTimes)
		s.mu.Unlock()
		s.opts.Logger.Error("crash loop: giving up", "service", e.svc.Name(), "restarts", n)
		return n, false
	}
	e.restartTimes = append(e.restartTimes, now)
	e.restarts++
	n := len(e.restartTimes)
	s.mu.Unlock()
	s.setState(e, StateRestarting)
	return n, true
}

// restartLoop stops the service, waits out the backoff for restart n, then starts it once its
// dependencies are ready; a failed start counts as one more restart.
func (s *Supervisor) restartLoop(halt context.Context, e *entry, n int) {
	name := e.svc.Name()
	for halt.Err() == nil {
		stopCtx, cancel := context.WithTimeout(context.Background(), time.Minute)
		if err := e.svc.Stop(stopCtx); err != nil {
			s.opts.Logger.Warn("stop before restart", "service", name, "error", err)
		}
		cancel()
		delay := s.opts.Backoff.Initial << (n - 1)
		if delay > s.opts.Backoff.Max || delay <= 0 {
			delay = s.opts.Backoff.Max
		}
		s.opts.Logger.Info("restarting", "service", name, "delay", delay)
		if !sleep(halt, delay) || !s.dependenciesReady(halt, e) {
			return
		}
		err := s.startService(halt, e)
		if err == nil || halt.Err() != nil {
			return
		}
		s.opts.Logger.Warn("restart failed", "service", name, "error", err)
		var ok bool
		if n, ok = s.beginRestart(e); !ok {
			se := NewError(CodeCrashLoop, name, runtime.GOOS)
			s.fail(&se, e)
			return
		}
	}
}

func sleep(ctx context.Context, d time.Duration) bool {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-t.C:
		return true
	}
}

// dependenciesReady waits until every service before e is ready; false when halted.
func (s *Supervisor) dependenciesReady(halt context.Context, e *entry) bool {
	for {
		s.mu.Lock()
		ok := true
		for _, each := range s.entries {
			if each == e {
				break
			}
			ok = ok && each.state == StateReady
		}
		s.mu.Unlock()
		if ok {
			return true
		}
		if !sleep(halt, 100*time.Millisecond) {
			return false
		}
	}
}

func (s *Supervisor) checkHealth(halt context.Context) {
	for sleep(halt, s.opts.HealthInterval) {
		s.checkRound(halt)
	}
}

// checkRound checks each live service in order, while everything before it is ready: a service
// is only judged while everything it needs is up.
func (s *Supervisor) checkRound(halt context.Context) {
	for i, e := range s.entries {
		if halt.Err() != nil {
			return
		}
		s.mu.Lock()
		blocked := false
		for _, before := range s.entries[:i] {
			blocked = blocked || before.state != StateReady
		}
		live := e.state == StateReady || e.state == StateUnhealthy
		s.mu.Unlock()
		if blocked {
			return
		}
		if live {
			s.checkService(halt, e)
		}
	}
}

func (s *Supervisor) checkService(halt context.Context, e *entry) {
	ctx, cancel := context.WithTimeout(halt, s.opts.CheckTimeout)
	result := make(chan bool, 1)
	go func() { result <- e.svc.Check(ctx) }()
	var healthy bool
	select {
	case healthy = <-result:
	case <-ctx.Done():
	}
	cancel()
	s.mu.Lock()
	live := e.state == StateReady || e.state == StateUnhealthy
	s.mu.Unlock()
	if halt.Err() != nil || !live {
		return
	}
	if healthy {
		s.mu.Lock()
		e.failures = 0
		s.mu.Unlock()
		s.setState(e, StateReady)
		return
	}
	s.mu.Lock()
	e.failures++
	failures := e.failures
	s.mu.Unlock()
	s.opts.Logger.Warn("health check failed", "service", e.svc.Name(), "failures", failures)
	s.setState(e, StateUnhealthy)
	if failures >= s.opts.UnhealthyAfter {
		s.scheduleRestart(e)
	}
}

// fail stops everything and reports failed with err; the first of two failures reports.
func (s *Supervisor) fail(err *Error, culprit *entry) {
	s.mu.Lock()
	if s.err != nil {
		s.mu.Unlock()
		return
	}
	s.err = err
	s.cancel()
	s.mu.Unlock()
	s.stopServices(culprit)
	if culprit != nil {
		s.setState(culprit, StateFailed)
	}
	s.setPhase(PhaseFailed)
}

func (s *Supervisor) stopServices(skipWaitFor *entry) {
	for i := len(s.entries) - 1; i >= 0; i-- {
		e := s.entries[i]
		if s.stateOf(e) == StateStopped {
			continue
		}
		s.setState(e, StateStopping)
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
		if err := e.svc.Stop(ctx); err != nil {
			s.opts.Logger.Warn("stop failed", "service", e.svc.Name(), "error", err)
		}
		cancel()
		s.setState(e, StateStopped)
	}
	s.mu.Lock()
	var loops []chan struct{}
	for _, e := range s.entries {
		if e != skipWaitFor && e.restarting != nil {
			loops = append(loops, e.restarting)
		}
	}
	health := s.health
	s.health = nil
	s.mu.Unlock()
	for _, l := range loops {
		<-l
	}
	if health != nil {
		<-health
	}
}

func (s *Supervisor) shutdown() {
	s.mu.Lock()
	if s.phase == PhaseStopped && s.running == nil {
		s.mu.Unlock()
		return
	}
	s.cancel()
	running := s.running
	s.mu.Unlock()
	s.setPhase(PhaseStopping)
	// A start in progress sees the cancel; stopping the starting service unblocks it at once.
	var wg sync.WaitGroup
	for _, e := range s.entries {
		if s.stateOf(e) == StateStarting {
			wg.Go(func() {
				ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
				defer cancel()
				_ = e.svc.Stop(ctx)
			})
		}
	}
	wg.Wait()
	if running != nil {
		st := <-running
		running <- st
	}
	s.stopServices(nil)
	s.mu.Lock()
	s.running = nil
	prepared := s.prepared
	s.prepared = false
	s.mu.Unlock()
	if prepared && s.opts.Release != nil {
		ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
		if err := s.opts.Release(ctx); err != nil {
			s.opts.Logger.Warn("release failed", "error", err)
		}
		cancel()
	}
	s.mu.Lock()
	s.err = nil
	s.mu.Unlock()
	s.setPhase(PhaseStopped)
}
