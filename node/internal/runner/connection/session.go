package connection

import (
	"context"
	"sync"
	"sync/atomic"
	"time"

	"node/internal/runner/wsclient"
)

// session is one connection to the server, from upgrade to close.
type session struct {
	conn   *wsclient.Conn
	ctx    context.Context
	cancel context.CancelFunc

	lastHeard atomic.Int64 // unix nanoseconds

	mu    sync.Mutex
	ready bool
	// inFlight are the runs with a batch on the wire, waiting for its ack.
	inFlight map[string]struct{}
}

func (s *session) heard() { s.lastHeard.Store(time.Now().UnixNano()) }

func (s *session) silentFor() time.Duration {
	return time.Since(time.Unix(0, s.lastHeard.Load()))
}

func (s *session) welcomed() bool { return s.isReady() }

func (s *session) isReady() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.ready
}

func (s *session) setReady() {
	s.mu.Lock()
	s.ready = true
	s.mu.Unlock()
}

// claim marks a run as having a batch in flight; it reports false if it already had one.
func (s *session) claim(runID string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, busy := s.inFlight[runID]; busy {
		return false
	}
	s.inFlight[runID] = struct{}{}
	return true
}

func (s *session) release(runID string) {
	s.mu.Lock()
	delete(s.inFlight, runID)
	s.mu.Unlock()
}
