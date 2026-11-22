// Package eventlog is the spike's append-only event log: events numbered from 1 with no gaps,
// read from any sequence number, with a signal for each new write. It stands in for the
// PostgreSQL-backed log of apps/server, which has the same reading rules.
package eventlog

import (
	"sync"
	"time"

	eventsv1 "spikes/schema-clients/gen/go/spike/events/v1"
)

// Log holds the events in memory. It is safe for concurrent use.
type Log struct {
	mu      sync.Mutex
	events  []*eventsv1.Event
	written chan struct{} // closed and replaced on every Append
}

// New returns an empty log.
func New() *Log {
	return &Log{written: make(chan struct{})}
}

// Append writes one event and returns its sequence number.
func (l *Log) Append(eventType string, payload []byte, at time.Time) uint64 {
	l.mu.Lock()
	defer l.mu.Unlock()
	sequence := uint64(len(l.events)) + 1
	l.events = append(l.events, &eventsv1.Event{
		Sequence:         sequence,
		Type:             eventType,
		OccurredAtUnixMs: at.UnixMilli(),
		Payload:          payload,
	})
	close(l.written)
	l.written = make(chan struct{})
	return sequence
}

// Latest is the highest sequence number written, 0 when the log is empty.
func (l *Log) Latest() uint64 {
	l.mu.Lock()
	defer l.mu.Unlock()
	return uint64(len(l.events))
}

// After returns up to limit events with a sequence number greater than after, the latest
// sequence number, and a channel that is closed at the next Append.
func (l *Log) After(after, limit uint64) ([]*eventsv1.Event, uint64, <-chan struct{}) {
	l.mu.Lock()
	defer l.mu.Unlock()
	latest := uint64(len(l.events))
	if after >= latest {
		return nil, latest, l.written
	}
	end := min(after+limit, latest)
	// The events are never changed after Append, so the slice can be shared.
	return l.events[after:end], latest, l.written
}
