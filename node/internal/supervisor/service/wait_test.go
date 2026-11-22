//go:build darwin || windows

package service

import (
	"context"
	"sync"
	"testing"
)

// states answers each state in turn, then the last one for ever.
type states struct {
	mu   sync.Mutex
	seq  []State
	seen int
	manager
}

func (s *states) state(context.Context) (State, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	st := s.seq[min(s.seen, len(s.seq)-1)]
	s.seen++
	return st, nil
}

// A stop that is still pending (Windows' STOP_PENDING) is not stopped: replacing the program or
// starting the service then would race the old process (DIW-970, the Windows upgrade case).
func TestAWaitForStoppedDoesNotEndWhileTheServiceIsChanging(t *testing.T) {
	m := &states{seq: []State{StateChanging, StateChanging, StateChanging, StateStopped}}
	if err := waitState(context.Background(), m, StateStopped); err != nil {
		t.Fatal(err)
	}
	if m.seen != 4 {
		t.Fatalf("the wait ended after %d answers; want it to wait through every pending one (4)", m.seen)
	}
}
