package events

import (
	"context"
	"time"

	domainv1 "node/internal/gen/app/domain/v1"
)

// StreamPage is how many events a stream reads from the log at a time while it catches up.
const StreamPage = 500

// DefaultHeartbeat is the stream session check and idle heartbeat interval. A client that
// hears nothing for twice this long treats the stream as dead and reconnects with its cursor
// (DIW-950: over HTTP/2 a client cannot otherwise tell a dead connection from a quiet one).
const DefaultHeartbeat = 15 * time.Second

// Frame is one message of a stream: an event, the caught-up marker, or a heartbeat.
type Frame struct {
	Event *domainv1.DomainEvent
	// CaughtUp: every event up to LastSeq has been sent; what follows is live.
	CaughtUp bool
	// Heartbeat: the log is quiet; LastSeq is the last seq this stream sent.
	Heartbeat bool
	LastSeq   int64
}

// Follow replays the log after `after`, sends the caught-up marker, then follows the log live
// until ctx ends or send or check fails. Each read starts at the client's last sent cursor.
// The required check runs every heartbeat interval, including during continuous delivery or
// a long replay. Heartbeat 0 is DefaultHeartbeat.
func Follow(ctx context.Context, log *Log, n *Notifier, after int64, heartbeat time.Duration, check func(context.Context) error, send func(Frame) error) error {
	if heartbeat <= 0 {
		heartbeat = DefaultHeartbeat
	}
	ticks := time.NewTicker(heartbeat)
	defer ticks.Stop()
	f := &follower{log: log, check: check, send: send, cursor: after, ticks: ticks.C}
	for {
		version := n.Version()
		more, err := f.sendPage(ctx)
		if err != nil {
			return err
		}
		if more {
			continue
		}
		if err := f.markCaughtUp(ctx); err != nil {
			return err
		}
		if err := f.wait(ctx, n.Changed(version)); err != nil {
			return err
		}
	}
}

// follower is one stream's position and what it sends through.
type follower struct {
	log      *Log
	check    func(context.Context) error
	send     func(Frame) error
	cursor   int64
	caughtUp bool
	ticks    <-chan time.Time
}

// sendPage sends the next page of events after the cursor; more is whether another follows.
func (f *follower) sendPage(ctx context.Context) (more bool, err error) {
	page, err := f.log.List(ctx, f.cursor, StreamPage)
	if err != nil {
		return false, err
	}
	for _, e := range page.Events {
		if err := f.deliver(ctx, Frame{Event: e}); err != nil {
			return false, err
		}
		f.cursor = int64(e.GetSeq())
	}
	return page.HasMore, nil
}

// markCaughtUp sends the caught-up marker the first time the stream reaches the log's end.
func (f *follower) markCaughtUp(ctx context.Context) error {
	if f.caughtUp {
		return nil
	}
	f.caughtUp = true
	return f.deliver(ctx, Frame{CaughtUp: true, LastSeq: f.cursor})
}

// A slow client or a large replay can keep a stream in sendPage for many
// intervals. Check a pending tick before releasing the next frame.
func (f *follower) deliver(ctx context.Context, frame Frame) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	select {
	case <-f.ticks:
		if err := f.check(ctx); err != nil {
			return err
		}
	default:
	}
	return f.send(frame)
}

// wait checks the session on the same cadence, sending a heartbeat while idle.
func (f *follower) wait(ctx context.Context, changed <-chan struct{}) error {
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-changed:
			return nil
		case <-f.ticks:
			if err := f.check(ctx); err != nil {
				return err
			}
			if err := f.send(Frame{Heartbeat: true, LastSeq: f.cursor}); err != nil {
				return err
			}
		}
	}
}
