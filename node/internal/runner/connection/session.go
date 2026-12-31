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
	inFlight map[string]int64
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
	s.inFlight[runID] = -1
	return true
}

func (s *session) expectAck(runID string, seq int64) {
	s.mu.Lock()
	s.inFlight[runID] = seq
	s.mu.Unlock()
}

func (s *session) expects(runID string, seq int64) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	end, sent := s.inFlight[runID]
	return sent && end == seq
}

func (s *session) release(runID string) {
	s.mu.Lock()
	delete(s.inFlight, runID)
	s.mu.Unlock()
}
