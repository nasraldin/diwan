package events

import (
	"context"
	"errors"
	"log/slog"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The listener's reconnect delay doubles from reconnectMin to reconnectMax.
const (
	reconnectMin = 250 * time.Millisecond
	reconnectMax = 5 * time.Second
)

// Notifier wakes streams when the log grows (apps/server/src/events/notifier.ts). It holds one
// connection that LISTENs on Channel, so an append by any copy of the node, or by any process on
// its database, reaches every open stream of this copy.
//
// Streams never trust a notification's content: they read the log again from their own cursor.
// A notification lost while the connection was down therefore cannot lose an event; after a
// reconnect the notifier wakes everyone once, so they read again.
type Notifier struct {
	// Connect opens the listening connection (ListenOn a pool's configuration).
	Connect func(ctx context.Context) (*pgx.Conn, error)
	Log     *slog.Logger

	mu      sync.Mutex
	version uint64
	changed chan struct{}
	// ready is closed once the first LISTEN is in place.
	ready     chan struct{}
	readyOnce sync.Once
}

// ListenOn is a Connect over the pool's connection settings: a connection of its own, outside
// the pool, because LISTEN holds it for the notifier's life.
func ListenOn(pool *pgxpool.Pool) func(ctx context.Context) (*pgx.Conn, error) {
	return func(ctx context.Context) (*pgx.Conn, error) {
		return pgx.ConnectConfig(ctx, pool.Config().ConnConfig.Copy())
	}
}

func (n *Notifier) init() {
	n.mu.Lock()
	defer n.mu.Unlock()
	if n.changed == nil {
		n.changed = make(chan struct{})
		n.ready = make(chan struct{})
	}
}

// Version increases at every wake; pass it to Changed.
func (n *Notifier) Version() uint64 {
	n.init()
	n.mu.Lock()
	defer n.mu.Unlock()
	return n.version
}

// Changed is closed once the log may have grown after since was read: at once when it already
// has.
func (n *Notifier) Changed(since uint64) <-chan struct{} {
	n.init()
	n.mu.Lock()
	defer n.mu.Unlock()
	if n.version != since {
		done := make(chan struct{})
		close(done)
		return done
	}
	return n.changed
}

// Ready is closed once the notifier listens.
func (n *Notifier) Ready() <-chan struct{} {
	n.init()
	return n.ready
}

func (n *Notifier) wake() {
	n.init()
	n.mu.Lock()
	defer n.mu.Unlock()
	n.version++
	close(n.changed)
	n.changed = make(chan struct{})
}

func (n *Notifier) log() *slog.Logger {
	if n.Log == nil {
		return slog.New(slog.DiscardHandler)
	}
	return n.Log
}

// Run listens until ctx ends, reconnecting after a lost connection (250 ms, doubling to 5 s).
// It returns ctx's error; the first connection's failure is reported to Ready's waiters only by
// Ready staying open, and logged.
func (n *Notifier) Run(ctx context.Context) error {
	n.init()
	delay := reconnectMin
	for {
		err := n.listen(ctx)
		if ctx.Err() != nil {
			n.wake() // streams waiting on the log see the end of the node too
			return ctx.Err()
		}
		n.log().WarnContext(ctx, "event listener connection lost", "error", err, "retry_in", delay.String())
		select {
		case <-ctx.Done():
			n.wake()
			return ctx.Err()
		case <-time.After(delay):
		}
		delay = min(delay*2, reconnectMax)
		if errors.Is(err, errListening) {
			delay = reconnectMin // it had listened: start the backoff again
		}
	}
}

// errListening marks a connection lost after LISTEN was in place.
var errListening = errors.New("events: the listening connection was lost")

// listen connects, LISTENs, wakes every stream once (anything written while no connection
// listened sent a notification no one heard), then wakes them at every notification.
func (n *Notifier) listen(ctx context.Context) error {
	conn, err := n.Connect(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = conn.Close(context.Background()) }()
	// Channel is a constant, plain identifier: nothing to quote.
	if _, err := conn.Exec(ctx, "LISTEN "+Channel); err != nil {
		return err
	}
	n.readyOnce.Do(func() { close(n.ready) })
	n.wake()
	for {
		note, err := conn.WaitForNotification(ctx)
		if err != nil {
			return errors.Join(errListening, err)
		}
		if note.Channel == Channel {
			n.wake()
		}
	}
}
