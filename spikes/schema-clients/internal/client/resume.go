// Package client is the Go client of the event stream: it reads from a sequence number,
// reconnects after any failure from the last sequence number it received, and treats a
// stream that stays silent longer than the watchdog as dead.
package client

import (
	"context"
	"errors"
	"fmt"
	"sync/atomic"
	"time"

	"connectrpc.com/connect"

	eventsv1 "spikes/schema-clients/gen/go/spike/events/v1"
	"spikes/schema-clients/gen/go/spike/events/v1/eventsv1connect"
)

// Stats counts what happened while following the stream.
type Stats struct {
	Connections int // streams opened
	CaughtUps   int // caught_up messages received
	Heartbeats  int
	Silences    int // streams abandoned because the watchdog fired
	// MaxGap is the longest time between two events, outages and quiet periods included.
	MaxGap time.Duration
}

// Follow reads events after `after` and calls onEvent for each, in order, until onEvent
// returns false or ctx ends. watchdog is the longest silence accepted on a stream; backoff is
// the first wait before reconnecting, doubled up to two seconds.
func Follow(
	ctx context.Context,
	events eventsv1connect.EventServiceClient,
	after uint64,
	watchdog, backoff time.Duration,
	onEvent func(*eventsv1.Event) bool,
) (Stats, error) {
	var stats Stats
	wait := backoff
	var lastEvent time.Time
	onEvent = withGap(onEvent, &lastEvent, &stats)
	for {
		stats.Connections++
		last, done, err := followOnce(ctx, events, after, watchdog, &stats, onEvent)
		if last > after {
			after = last
			wait = backoff // the connection worked; start the backoff again
		}
		if done {
			return stats, err
		}
		if ctx.Err() != nil {
			return stats, ctx.Err()
		}
		var connectErr *connect.Error
		if errors.As(err, &connectErr) && connectErr.Code() == connect.CodeOutOfRange {
			return stats, fmt.Errorf("the server's log is behind this client: %w", err)
		}
		select {
		case <-ctx.Done():
			return stats, ctx.Err()
		case <-time.After(wait):
		}
		wait = min(wait*2, 2*time.Second)
	}
}

// followOnce reads one stream. It returns the last sequence number delivered, whether onEvent
// asked to stop, and why the stream ended.
func followOnce(
	ctx context.Context,
	events eventsv1connect.EventServiceClient,
	after uint64,
	watchdog time.Duration,
	stats *Stats,
	onEvent func(*eventsv1.Event) bool,
) (uint64, bool, error) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	var fired atomic.Bool
	silent := time.AfterFunc(watchdog, func() {
		fired.Store(true)
		cancel()
	})
	defer func() {
		silent.Stop()
		if fired.Load() {
			stats.Silences++
		}
	}()
	stream, err := events.StreamEvents(ctx, connect.NewRequest(&eventsv1.StreamEventsRequest{AfterSequence: after}))
	if err != nil {
		return after, false, err
	}
	defer func() { _ = stream.Close() }()
	for stream.Receive() {
		silent.Reset(watchdog)
		msg := stream.Msg()
		switch item := msg.GetItem().(type) {
		case *eventsv1.StreamEventsResponse_Event:
			sequence := item.Event.GetSequence()
			if sequence != after+1 {
				// The server's contract is broken; reconnecting from `after` would hide it.
				return after, true, fmt.Errorf("received sequence %d after %d", sequence, after)
			}
			after = sequence
			if !onEvent(item.Event) {
				return after, true, nil
			}
		case *eventsv1.StreamEventsResponse_CaughtUp:
			stats.CaughtUps++
		case *eventsv1.StreamEventsResponse_Heartbeat:
			stats.Heartbeats++
		}
	}
	return after, false, stream.Err()
}

// withGap wraps onEvent to record the longest time between two events.
func withGap(onEvent func(*eventsv1.Event) bool, last *time.Time, stats *Stats) func(*eventsv1.Event) bool {
	return func(e *eventsv1.Event) bool {
		now := time.Now()
		if !last.IsZero() {
			stats.MaxGap = max(stats.MaxGap, now.Sub(*last))
		}
		*last = now
		return onEvent(e)
	}
}
