package supervisor

import (
	"context"
	"errors"
	"slices"
	"strconv"
	"sync"
	"testing"
	"time"
)

// The cases of apps/desktop/src/control-plane/supervisor.test.ts, carried by name.

const hang = "hang"

// fakeService is a service whose behaviour each test scripts.
type fakeService struct {
	name string
	log  *eventLog

	mu            sync.Mutex
	healthy       bool
	startFailures []any // error or hang
	starts        int
	afterStart    func()
	exit          func()
}

type eventLog struct {
	mu    sync.Mutex
	lines []string
}

func (l *eventLog) add(s string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.lines = append(l.lines, s)
}

func (l *eventLog) all() []string {
	l.mu.Lock()
	defer l.mu.Unlock()
	return slices.Clone(l.lines)
}

func newFake(name string, log *eventLog) *fakeService {
	return &fakeService{name: name, log: log, healthy: true}
}

func (f *fakeService) Name() string { return f.name }

func (f *fakeService) Start(ctx context.Context) error {
	f.mu.Lock()
	f.starts++
	var failure any
	if len(f.startFailures) > 0 {
		failure, f.startFailures = f.startFailures[0], f.startFailures[1:]
	}
	after := f.afterStart
	f.mu.Unlock()
	f.log.add("start " + f.name)
	if failure == hang {
		<-ctx.Done()
		return errors.New("aborted")
	}
	if err, ok := failure.(error); ok {
		return err
	}
	if after != nil {
		after()
	}
	return nil
}

func (f *fakeService) Stop(context.Context) error {
	f.log.add("stop " + f.name)
	return nil
}

func (f *fakeService) Check(context.Context) bool {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.healthy
}

func (f *fakeService) OnExit(fn func()) { f.exit = fn }

func (f *fakeService) crash() { f.exit() }

func (f *fakeService) set(fn func(*fakeService)) {
	f.mu.Lock()
	defer f.mu.Unlock()
	fn(f)
}

func (f *fakeService) startCount() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.starts
}

type fixture struct {
	log                        *eventLog
	postgres, temporal, server *fakeService
	sup                        *Supervisor
	statuses                   *[]Status
	statusMu                   *sync.Mutex
}

func setup(t *testing.T, change func(*Options)) fixture {
	t.Helper()
	log := &eventLog{}
	f := fixture{log: log, postgres: newFake("postgres", log), temporal: newFake("temporal", log), server: newFake("server", log),
		statuses: &[]Status{}, statusMu: &sync.Mutex{}}
	opts := Options{
		Services:       []Service{f.postgres, f.temporal, f.server},
		HealthInterval: 10 * time.Millisecond,
		UnhealthyAfter: 2,
		Backoff:        Backoff{Initial: 5 * time.Millisecond, Max: 40 * time.Millisecond},
		CrashLoop:      CrashLoop{MaxRestarts: 3, Window: time.Minute},
	}
	if change != nil {
		change(&opts)
	}
	f.sup = New(opts)
	f.sup.Subscribe(func(s Status) {
		f.statusMu.Lock()
		defer f.statusMu.Unlock()
		*f.statuses = append(*f.statuses, s)
	})
	t.Cleanup(f.sup.Stop)
	return f
}

func until(t *testing.T, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for !cond() {
		if time.Now().After(deadline) {
			t.Fatal("timed out")
		}
		time.Sleep(5 * time.Millisecond)
	}
}

func stateOf(s *Supervisor, name string) ServiceStatus {
	for _, each := range s.Status().Services {
		if each.Name == name {
			return each
		}
	}
	return ServiceStatus{}
}

func TestStartsInOrderAndStopsInReverseOrder(t *testing.T) {
	f := setup(t, nil)
	if got := f.sup.Start().Phase; got != PhaseReady {
		t.Fatalf("phase %s", got)
	}
	f.sup.Stop()
	want := []string{"start postgres", "start temporal", "start server", "stop server", "stop temporal", "stop postgres"}
	if !slices.Equal(f.log.all(), want) {
		t.Fatalf("log %v", f.log.all())
	}
	if f.sup.Status().Phase != PhaseStopped {
		t.Fatal("not stopped")
	}
}

func TestRunsPrepareBeforeTheFirstComponentAndReleaseAfterTheLast(t *testing.T) {
	var order []string
	var f fixture
	f = setup(t, func(o *Options) {
		o.Prepare = func(context.Context) error { order = append(order, "prepare"); return nil }
		o.Release = func(context.Context) error {
			order = append(order, "release after "+strconv.Itoa(len(f.log.all())))
			return nil
		}
	})
	f.sup.Start()
	order = append(order, "started "+strconv.Itoa(len(f.log.all())))
	f.sup.Stop()
	if want := []string{"prepare", "started 3", "release after 6"}; !slices.Equal(order, want) {
		t.Fatalf("order %v", order)
	}
}

func TestReportsATypedErrorAndStartsNothingWhenPrepareFails(t *testing.T) {
	f := setup(t, func(o *Options) {
		o.Prepare = func(context.Context) error { return &Failure{Code: CodeDataDirLocked, Detail: "busy"} }
	})
	st := f.sup.Start()
	if st.Phase != PhaseFailed || st.Error == nil ||
		*st.Error != (Error{Code: CodeDataDirLocked, MessageKey: "controlPlane.error.data_dir_locked"}) {
		t.Fatalf("status %+v", st)
	}
	if len(f.log.all()) != 0 {
		t.Fatalf("started %v", f.log.all())
	}
}

func TestStopsWhatStartedWhenALaterComponentFailsAndNamesTheComponent(t *testing.T) {
	f := setup(t, nil)
	f.temporal.set(func(s *fakeService) {
		s.startFailures = []any{&Failure{Code: CodeBinaryMissing, Service: "temporal", Detail: "gone"}}
	})
	st := f.sup.Start()
	if st.Phase != PhaseFailed || st.Error.Code != CodeBinaryMissing || st.Error.Service != "temporal" {
		t.Fatalf("status %+v", st)
	}
	if want := []string{"start postgres", "start temporal", "stop temporal", "stop postgres"}; !slices.Equal(f.log.all(), want) {
		t.Fatalf("log %v", f.log.all())
	}
}

func TestTurnsAnUntypedStartErrorIntoStartFailed(t *testing.T) {
	f := setup(t, nil)
	f.postgres.set(func(s *fakeService) { s.startFailures = []any{errors.New("boom")} })
	st := f.sup.Start()
	if st.Error == nil || st.Error.Code != CodeStartFailed || st.Error.Service != "postgres" {
		t.Fatalf("status %+v", st)
	}
}

func TestGivesUpWaitingWithStartTimeout(t *testing.T) {
	f := setup(t, func(o *Options) { o.StartTimeout = 50 * time.Millisecond })
	f.server.set(func(s *fakeService) { s.startFailures = []any{hang} })
	st := f.sup.Start()
	if st.Error == nil || st.Error.Code != CodeStartTimeout || st.Error.Service != "server" {
		t.Fatalf("status %+v", st)
	}
}

func TestRestartsAComponentThatExitsWithGrowingBackoff(t *testing.T) {
	f := setup(t, func(o *Options) { o.Backoff = Backoff{Initial: 20 * time.Millisecond, Max: time.Second} })
	f.sup.Start()
	started := time.Now()
	f.temporal.crash()
	until(t, func() bool { return f.temporal.startCount() == 2 && stateOf(f.sup, "temporal").State == StateReady })
	first := time.Since(started)
	f.temporal.crash()
	until(t, func() bool { return f.temporal.startCount() == 3 && stateOf(f.sup, "temporal").State == StateReady })
	second := time.Since(started) - first
	if first < 18*time.Millisecond || second < 38*time.Millisecond {
		t.Fatalf("backoff %v then %v", first, second)
	}
	if stateOf(f.sup, "temporal").Restarts != 2 {
		t.Fatal("restarts not counted")
	}
	f.statusMu.Lock()
	degraded := slices.ContainsFunc(*f.statuses, func(s Status) bool { return s.Phase == PhaseDegraded })
	f.statusMu.Unlock()
	if !degraded || f.sup.Status().Phase != PhaseReady {
		t.Fatalf("degraded %t, phase %s", degraded, f.sup.Status().Phase)
	}
}

func TestRestartsAComponentAfterRepeatedFailedHealthChecks(t *testing.T) {
	f := setup(t, nil)
	f.sup.Start()
	f.server.set(func(s *fakeService) {
		s.afterStart = func() { f.server.set(func(s *fakeService) { s.healthy = true }) }
		s.healthy = false
	})
	until(t, func() bool { return f.sup.Status().Phase == PhaseReady && stateOf(f.sup, "server").Restarts == 1 })
	f.statusMu.Lock()
	defer f.statusMu.Unlock()
	if !slices.ContainsFunc(*f.statuses, func(status Status) bool {
		return slices.ContainsFunc(status.Services, func(service ServiceStatus) bool {
			return service.Name == "server" && service.State == StateUnhealthy
		})
	}) {
		t.Fatal("the supervisor did not report that the server was unhealthy")
	}
}

func TestDoesNotJudgeAComponentWhileOneItNeedsIsDown(t *testing.T) {
	f := setup(t, func(o *Options) { o.Backoff = Backoff{Initial: 200 * time.Millisecond, Max: 200 * time.Millisecond} })
	f.sup.Start()
	f.server.set(func(s *fakeService) { s.healthy = false })
	f.postgres.crash()
	until(t, func() bool { return stateOf(f.sup, "postgres").State == StateRestarting })
	time.Sleep(100 * time.Millisecond)
	if f.server.startCount() != 1 {
		t.Fatal("the server was restarted while postgres was down")
	}
	f.server.set(func(s *fakeService) { s.healthy = true })
	until(t, func() bool { return f.sup.Status().Phase == PhaseReady })
}

func TestStopsEverythingWithCrashLoopAfterTooManyRestartsUntilRetry(t *testing.T) {
	f := setup(t, nil)
	f.sup.Start()
	// Each exit belongs to a distinct running process. Ready can still describe the
	// previous start while its restart loop is handing off a queued exit.
	for starts := 1; starts <= 4; starts++ {
		until(t, func() bool {
			return f.postgres.startCount() == starts && stateOf(f.sup, "postgres").State == StateReady
		})
		f.postgres.crash()
	}
	until(t, func() bool { return f.sup.Status().Phase == PhaseFailed })
	failed := f.sup.Status()
	if *failed.Error != (Error{Code: CodeCrashLoop, Service: "postgres", MessageKey: "controlPlane.error.crash_loop"}) {
		t.Fatalf("error %+v", failed.Error)
	}
	states := []State{}
	for _, s := range failed.Services {
		states = append(states, s.State)
	}
	if !slices.Equal(states, []State{StateFailed, StateStopped, StateStopped}) {
		t.Fatalf("states %v", states)
	}
	if lines := f.log.all(); !slices.Equal(lines[len(lines)-2:], []string{"stop temporal", "stop postgres"}) {
		t.Fatalf("log %v", lines)
	}
	retried := f.sup.Retry()
	if retried.Phase != PhaseReady || retried.Error != nil {
		t.Fatalf("retried %+v", retried)
	}
	for _, s := range retried.Services {
		if s.Restarts != 0 {
			t.Fatal("restarts not cleared")
		}
	}
}

func TestKeepsRestartingWhileStartsFailThenCountsItAsACrashLoop(t *testing.T) {
	f := setup(t, nil)
	f.sup.Start()
	f.temporal.set(func(s *fakeService) {
		s.startFailures = []any{errors.New("1"), errors.New("2"), errors.New("3"), errors.New("4")}
	})
	f.temporal.crash()
	until(t, func() bool { return f.sup.Status().Phase == PhaseFailed })
	if f.sup.Status().Error.Code != CodeCrashLoop || f.temporal.startCount() != 4 {
		t.Fatalf("status %+v starts %d", f.sup.Status(), f.temporal.startCount())
	}
}

func TestStopDuringAStartLeavesNothingRunningAndNothingStartingAfterwards(t *testing.T) {
	f := setup(t, nil)
	f.temporal.set(func(s *fakeService) { s.startFailures = []any{hang} })
	done := make(chan Status, 1)
	go func() { done <- f.sup.Start() }()
	until(t, func() bool { return f.temporal.startCount() == 1 })
	f.sup.Stop()
	<-done
	if f.server.startCount() != 0 || f.sup.Status().Phase != PhaseStopped {
		t.Fatalf("server starts %d, phase %s", f.server.startCount(), f.sup.Status().Phase)
	}
}

func TestStartTwiceReturnsTheSameRun(t *testing.T) {
	f := setup(t, nil)
	results := make(chan Status, 2)
	for range 2 {
		go func() { results <- f.sup.Start() }()
	}
	first, second := <-results, <-results
	if first.Phase != second.Phase || f.postgres.startCount() != 1 {
		t.Fatalf("%+v %+v starts %d", first, second, f.postgres.startCount())
	}
}

// slowService ignores the deadline for a while, then "spawns" anyway.
type slowService struct {
	mu      sync.Mutex
	running bool
}

func (s *slowService) Name() string { return "temporal" }
func (s *slowService) Start(ctx context.Context) error {
	time.Sleep(100 * time.Millisecond)
	s.mu.Lock()
	s.running = true
	s.mu.Unlock()
	if ctx.Err() != nil {
		return errors.New("aborted after spawning")
	}
	return nil
}
func (s *slowService) Stop(context.Context) error {
	s.mu.Lock()
	s.running = false
	s.mu.Unlock()
	return nil
}
func (s *slowService) Check(context.Context) bool { return true }
func (s *slowService) OnExit(func())              {}

func TestWaitsForACutOffStartToSettleThenStopsWhatItLeftRunning(t *testing.T) {
	slow := &slowService{}
	sup := New(Options{Services: []Service{newFake("postgres", &eventLog{}), slow}, StartTimeout: 20 * time.Millisecond})
	t.Cleanup(sup.Stop)
	st := sup.Start()
	if st.Error == nil || st.Error.Code != CodeStartTimeout || st.Error.Service != "temporal" {
		t.Fatalf("status %+v", st)
	}
	time.Sleep(200 * time.Millisecond)
	slow.mu.Lock()
	defer slow.mu.Unlock()
	if slow.running {
		t.Fatal("the cut-off start was left running")
	}
}
