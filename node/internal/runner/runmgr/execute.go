package runmgr

import (
	"errors"
	"fmt"
	"sync"
	"syscall"
	"time"

	"node/internal/adapters"
)

// consumed is what reading the adapter's stream found.
type consumed struct {
	pump        *pump
	finished    string
	hasFinished bool
	limited     bool
	nextPending bool
}

func (m *Manager) execute(run *active, stream adapters.Stream) {
	defer func() {
		if rec := recover(); rec != nil {
			m.log.Error("run could not be finalised", "code", "RUNNER_FAILED", "err", rec, "runId", run.spec.RunID)
			run.cancel()
			m.record(run, adapters.AgentError{Message: run.redactor.Text(fmt.Sprint(rec)), Retryable: true, Code: strPtr("RUNNER_FAILED")})
			m.recordList(run, m.terminate(run), false)
			m.record(run, adapters.Finished{Outcome: "failed"})
		}
		if err := run.box.Close(); err != nil {
			m.log.Error("run outbox could not be closed", "err", err, "runId", run.spec.RunID)
		}
		_ = run.log.end()
		m.forget(run.spec.RunID)
	}()
	var failures []failure
	read := m.consume(run, stream, &failures)
	m.finalise(run, read, &failures)
}

func (m *Manager) consume(run *active, stream adapters.Stream, failures *[]failure) consumed {
	guard := m.watchCaps(run)
	defer guard.dispose()
	pulled := startPump(stream)
	out := consumed{pump: pulled}
	for {
		if m.overCap(run) {
			guard.check()
			if guard.waitRoom(m, run) == "expired" {
				*failures = append(*failures, failure{code: "OUTBOX_FULL", message: outboxStopped, retryable: true})
				break
			}
		}
		if !m.takeEvent(run, guard, pulled, &out, failures) {
			break
		}
	}
	return out
}

func (m *Manager) takeEvent(run *active, guard *caps, pulled *pump, out *consumed, failures *[]failure) bool {
	out.nextPending = true
	item, expired, end := pulled.next(guard.expired)
	if expired {
		*failures = append(*failures, failure{code: "OUTBOX_FULL", message: outboxStopped, retryable: true})
		return false
	}
	out.nextPending = false
	if end {
		return false
	}
	if item.err != nil {
		*failures = append(*failures, failure{code: "ADAPTER_FAILED", message: run.redactor.Text(item.err.Error()), retryable: true})
		return false
	}
	if finished, ok := item.event.(adapters.Finished); ok {
		out.finished = finished.Outcome
		out.hasFinished = true
		return false
	}
	if _, ok := item.event.(adapters.RateLimited); ok {
		out.limited = true
	}
	m.record(run, item.event)
	guard.check()
	return true
}

func (m *Manager) finalise(run *active, read consumed, failures *[]failure) {
	full := hasCode(*failures, "OUTBOX_FULL")
	if full {
		run.cancel()
		go func() { _ = run.adapter.Stop(run.spec.RunID) }()
	}
	m.closeStream(run, read, failures, full)
	*failures = append(*failures, m.terminate(run)...)
	if err := run.log.failure(); err != nil {
		*failures = append(*failures, failure{code: "LOG_FAILED", message: logFailed(run, err), retryable: false})
	}
	pausing, reason := run.isPausing()
	paused := !read.hasFinished && len(*failures) == 0 && (pausing || read.limited)
	if !read.hasFinished && len(*failures) == 0 && !paused {
		*failures = append(*failures, failure{code: "NO_FINISH", message: noFinish, retryable: true})
	}
	m.checkpointBeforeFinish(run, read, failures, paused)
	m.recordList(run, *failures, false)
	m.emitTerminal(run, read, *failures, paused, reason)
}

func (m *Manager) checkpointBeforeFinish(run *active, read consumed, failures *[]failure, paused bool) {
	if read.finished == "cancelled" && len(*failures) == 0 {
		return
	}
	if paused {
		var notes []failure
		m.checkpointAndHandoff(run, read, &notes, true)
		m.recordList(run, notes, true)
		return
	}
	m.checkpointAndHandoff(run, read, failures, false)
}

func (m *Manager) emitTerminal(run *active, read consumed, failures []failure, paused bool, reason string) {
	switch {
	case len(failures) > 0:
		m.record(run, adapters.Finished{Outcome: "failed"})
	case paused:
		if read.limited {
			reason = "rate_limited"
		}
		if reason == "" {
			reason = "requested"
		}
		m.record(run, adapters.Paused{Reason: reason})
	default:
		m.record(run, adapters.Finished{Outcome: read.finished})
	}
}

func (m *Manager) closeStream(run *active, read consumed, failures *[]failure, full bool) {
	if read.pump == nil {
		return
	}
	read.pump.halt()
	timedOut := read.nextPending
	if !read.nextPending {
		timer := time.NewTimer(m.closeWait)
		select {
		case <-read.pump.done:
			timedOut = false
		case <-timer.C:
			timedOut = true
		}
		timer.Stop()
	}
	if !timedOut {
		return
	}
	run.cancel()
	if read.nextPending && full {
		return
	}
	*failures = append(*failures, failure{code: "CLEANUP_TIMEOUT", message: cleanupTimeout, retryable: true})
}

func (m *Manager) terminate(run *active) []failure {
	done := map[adapters.Stoppable]bool{}
	var failures []failure
	for {
		run.procMu.Lock()
		var round []adapters.Stoppable
		for _, proc := range run.procs {
			if !done[proc] {
				done[proc] = true
				round = append(round, proc)
			}
		}
		run.procMu.Unlock()
		if len(round) == 0 {
			return failures
		}
		var mu sync.Mutex
		var wg sync.WaitGroup
		for _, proc := range round {
			wg.Add(1)
			go func(proc adapters.Stoppable) {
				defer wg.Done()
				if _, err := proc.Terminate(agentStopGrace); err != nil {
					mu.Lock()
					failures = append(failures, failure{code: "PROCESS_GROUP", message: run.redactor.Text(err.Error()), retryable: false})
					mu.Unlock()
				}
			}(proc)
		}
		wg.Wait()
	}
}

func (m *Manager) record(run *active, event adapters.Event) {
	if err := m.emit(run.box, run.redactor, run, event); err != nil {
		m.log.Error("run event could not be stored", "err", err, "type", event.EventType(), "runId", run.spec.RunID)
	}
}

func (m *Manager) recordList(run *active, items []failure, warn bool) {
	for _, item := range items {
		retryable := item.retryable
		if warn {
			m.log.Warn("paused run needs attention", "code", item.code, "reason", item.message, "runId", run.spec.RunID)
			retryable = true
		} else {
			m.log.Error("run failed", "code", item.code, "reason", item.message, "runId", run.spec.RunID)
		}
		m.record(run, adapters.AgentError{Message: item.message, Retryable: retryable, Code: strPtr(item.code)})
	}
}

func logFailed(run *active, err error) string {
	return fmt.Sprintf("Moca Studio can’t write this run's log at %s (%s). Free up space or fix the folder's permissions, then retry the run.", run.log.path, errCode(err))
}

func errCode(err error) string {
	switch {
	case errors.Is(err, syscall.EISDIR):
		return "EISDIR"
	case errors.Is(err, syscall.EACCES), errors.Is(err, syscall.EPERM):
		return "EACCES"
	default:
		return err.Error()
	}
}

func hasCode(items []failure, code string) bool {
	for _, item := range items {
		if item.code == code {
			return true
		}
	}
	return false
}

type pumpItem struct {
	event adapters.Event
	err   error
}

type pump struct {
	events chan pumpItem
	stop   chan struct{}
	done   chan struct{}
	once   sync.Once
}

func startPump(stream adapters.Stream) *pump {
	p := &pump{events: make(chan pumpItem), stop: make(chan struct{}), done: make(chan struct{})}
	go func() {
		defer close(p.events)
		defer close(p.done)
		if stream == nil {
			return
		}
		stream(func(event adapters.Event, err error) bool {
			select {
			case p.events <- pumpItem{event: event, err: err}:
				return err == nil
			case <-p.stop:
				return false
			}
		})
	}()
	return p
}

func (p *pump) halt() { p.once.Do(func() { close(p.stop) }) }

// next prefers an event already waiting over the cap deadline.
func (p *pump) next(expired <-chan struct{}) (item pumpItem, deadline, end bool) {
	select {
	case item, ok := <-p.events:
		if !ok {
			return pumpItem{}, false, true
		}
		return item, false, false
	default:
	}
	select {
	case item, ok := <-p.events:
		if !ok {
			return pumpItem{}, false, true
		}
		return item, false, false
	case <-expired:
		return pumpItem{}, true, false
	}
}

// caps watches one run against the outbox caps. One goroutine, disposed when the run stops
// reading, so a long run does not accumulate a watcher per event.
type caps struct {
	expired  chan struct{}
	stop     chan struct{}
	kick     chan struct{}
	fireOnce sync.Once
	stopOnce sync.Once
	mu       sync.Mutex
	deadline time.Time
}

func (m *Manager) watchCaps(run *active) *caps {
	c := &caps{expired: make(chan struct{}), stop: make(chan struct{}), kick: make(chan struct{}, 1)}
	go c.loop(m, run)
	return c
}

func (c *caps) loop(m *Manager, run *active) {
	interval := m.pauseGrace
	if interval > 250*time.Millisecond {
		interval = 250 * time.Millisecond
	}
	if interval <= 0 {
		interval = time.Millisecond
	}
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-c.stop:
			return
		case <-ticker.C:
			c.evaluate(m, run)
		case <-c.kick:
			c.evaluate(m, run)
		}
	}
}

func (c *caps) check() {
	select {
	case c.kick <- struct{}{}:
	default:
	}
}

func (c *caps) evaluate(m *Manager, run *active) {
	if !m.overCap(run) {
		c.mu.Lock()
		c.deadline = time.Time{}
		c.mu.Unlock()
		return
	}
	c.mu.Lock()
	if c.deadline.IsZero() {
		c.deadline = time.Now().Add(m.pauseGrace)
		c.mu.Unlock()
		m.pauseForCap(run)
		return
	}
	due := !time.Now().Before(c.deadline)
	c.mu.Unlock()
	if due && m.overCap(run) {
		c.fire()
	}
}

func (c *caps) fire() { c.fireOnce.Do(func() { close(c.expired) }) }

func (c *caps) dispose() { c.stopOnce.Do(func() { close(c.stop) }) }

func (c *caps) waitRoom(m *Manager, run *active) string {
	select {
	case <-c.expired:
		return "expired"
	default:
	}
	timer := time.NewTimer(m.pauseGrace)
	defer timer.Stop()
	tick := time.NewTicker(10 * time.Millisecond)
	defer tick.Stop()
	for {
		if !m.overCap(run) {
			return "room"
		}
		select {
		case <-c.expired:
			return "expired"
		case <-timer.C:
			return "expired"
		case <-tick.C:
		}
	}
}

func (m *Manager) overCap(run *active) bool {
	if run.box.UnackedBytes() > m.runMax {
		return true
	}
	var total int64
	for _, item := range m.outbox.List() {
		total += item.UnackedBytes()
	}
	return total > m.totalMax
}

func (m *Manager) pauseForCap(run *active) {
	if !run.beginPause("outbox_full") {
		return
	}
	m.log.Warn("outbox full; pausing the run", "runId", run.spec.RunID, "unackedBytes", run.box.UnackedBytes())
	m.record(run, adapters.AgentError{Message: outboxFull, Retryable: true, Code: strPtr("OUTBOX_FULL_PAUSED")})
	if err := run.adapter.Pause(run.spec.RunID); err != nil {
		run.cancel()
	}
}

func (run *active) beginPause(reason string) bool {
	run.procMu.Lock()
	defer run.procMu.Unlock()
	if run.pausing {
		return false
	}
	run.pausing = true
	if run.pauseReason == "" {
		run.pauseReason = reason
	}
	return true
}
