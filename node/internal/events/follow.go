package events

import (
	"context"
	"time"

	domainv1 "node/internal/gen/app/domain/v1"
)

// StreamPage is how many events a stream reads from the log at a time while it catches up.
const StreamPage = 500

// DefaultHeartbeat is how long a stream stays silent before it sends a heartbeat. A client that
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
// until ctx ends or send or check fails (apps/server/src/routes/events.ts stream). It pulls from
// the log at the client's pace: nothing is buffered per client (send returns once the frame is
// taken), and events are never skipped or reordered, because each read starts from the last seq
// this client was sent. check runs at every heartbeat (the session's state); its error ends the
// stream. heartbeat 0 is DefaultHeartbeat.
func Follow(ctx context.Context, log *Log, n *Notifier, after int64, heartbeat time.Duration, check func(context.Context) error, send func(Frame) error) error {
	if heartbeat <= 0 {
		heartbeat = DefaultHeartbeat
	}
	f := &follower{log: log, heartbeat: heartbeat, check: check, send: send, cursor: after, quiet: time.NewTimer(heartbeat)}
	defer f.quiet.Stop()
	for {
		version := n.Version()
		more, err := f.sendPage(ctx)
		if err != nil {
			return err
		}
		if more {
			continue
		}
		if err := f.markCaughtUp(); err != nil {
			return err
		}
		if err := f.wait(ctx, n.Changed(version)); err != nil {
			return err
		}
	}
}

// follower is one stream's position and what it sends through.
type follower struct {
	log       *Log
	heartbeat time.Duration
	check     func(context.Context) error
	send      func(Frame) error
	cursor    int64
	caughtUp  bool
	// quiet fires once the stream has sent nothing for heartbeat.
	quiet *time.Timer
}

// sendPage sends the next page of events after the cursor; more is whether another follows.
func (f *follower) sendPage(ctx context.Context) (more bool, err error) {
	page, err := f.log.List(ctx, f.cursor, StreamPage)
	if err != nil {
		return false, err
	}
	for _, e := range page.Events {
		if err := ctx.Err(); err != nil {
			return false, err // the client may leave while frames are in flight
		}
		if err := f.send(Frame{Event: e}); err != nil {
			return false, err
		}
		f.cursor = int64(e.GetSeq())
	}
	if len(page.Events) > 0 {
		f.quiet.Reset(f.heartbeat)
	}
	return page.HasMore, nil
}

// markCaughtUp sends the caught-up marker the first time the stream reaches the log's end.
func (f *follower) markCaughtUp() error {
	if f.caughtUp {
		return nil
	}
	f.caughtUp = true
	return f.send(Frame{CaughtUp: true, LastSeq: f.cursor})
}

// wait blocks until the log may have grown, sending a heartbeat (after checking) each time the
// stream has been quiet for heartbeat.
func (f *follower) wait(ctx context.Context, changed <-chan struct{}) error {
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-changed:
			return nil
		case <-f.quiet.C:
			f.quiet.Reset(f.heartbeat)
			if err := f.beat(ctx); err != nil {
				return err
			}
		}
	}
}

// beat checks the stream may go on, then sends a heartbeat.
func (f *follower) beat(ctx context.Context) error {
	if f.check != nil {
		if err := f.check(ctx); err != nil {
			return err
		}
	}
	return f.send(Frame{Heartbeat: true, LastSeq: f.cursor})
}
