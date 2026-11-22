// Package chaos is a TCP proxy that breaks every connection it carries after a random time,
// in one of two ways a real network does: a reset (the peer sees the connection fail at once)
// or a stall (no more bytes in either direction, and no close: a dead Wi-Fi or a sleeping
// laptop). A client survives the first by reconnecting and the second only by noticing the
// silence, which is what the stream's heartbeat is for.
package chaos

import (
	"context"
	"crypto/rand"
	"errors"
	"io"
	"log/slog"
	"math/big"
	"net"
	"sync"
	"sync/atomic"
	"time"
)

// Config says when and how connections are broken.
type Config struct {
	Upstream string        // address to forward to
	MinLife  time.Duration // a connection is broken after a random time in [MinLife, MaxLife)
	MaxLife  time.Duration
	// StallRatio is the share of breaks that stall instead of reset, from 0 to 1.
	StallRatio float64
	// StallFor is how long a stalled connection is held open before the proxy closes it.
	StallFor time.Duration
}

// Counts reports what the proxy has done so far.
type Counts struct {
	Connections, Resets, Stalls int64
}

// Proxy forwards connections from a listener to Config.Upstream.
type Proxy struct {
	cfg                         Config
	connections, resets, stalls atomic.Int64
	wg                          sync.WaitGroup
}

// New returns a proxy for cfg.
func New(cfg Config) *Proxy { return &Proxy{cfg: cfg} }

// Counts returns the totals so far.
func (p *Proxy) Counts() Counts {
	return Counts{Connections: p.connections.Load(), Resets: p.resets.Load(), Stalls: p.stalls.Load()}
}

// Serve accepts connections until ctx ends, then waits for the open ones to finish.
func (p *Proxy) Serve(ctx context.Context, ln net.Listener) error {
	go func() {
		<-ctx.Done()
		_ = ln.Close()
	}()
	defer p.wg.Wait()
	for {
		conn, err := ln.Accept()
		if err != nil {
			if ctx.Err() != nil {
				return nil
			}
			return err
		}
		p.connections.Add(1)
		p.wg.Go(func() { p.carry(ctx, conn) })
	}
}

func (p *Proxy) carry(ctx context.Context, client net.Conn) {
	var dialer net.Dialer
	upstream, err := dialer.DialContext(ctx, "tcp", p.cfg.Upstream)
	if err != nil {
		slog.Warn("chaos: upstream unreachable", "error", err)
		_ = client.Close()
		return
	}
	// Pausing a copy loop needs a gate both directions check before writing.
	var stalled atomic.Bool
	done := make(chan struct{}, 2)
	go pipe(upstream, client, &stalled, done)
	go pipe(client, upstream, &stalled, done)

	timer := time.NewTimer(p.life())
	defer timer.Stop()
	select {
	case <-done: // closed normally by one side
	case <-ctx.Done():
	case <-timer.C:
		p.breakConn(ctx, &stalled, done)
	}
	reset(client)
	reset(upstream)
}

// life is a random lifetime in [MinLife, MaxLife).
func (p *Proxy) life() time.Duration {
	life := p.cfg.MinLife
	if span := p.cfg.MaxLife - p.cfg.MinLife; span > 0 {
		life += time.Duration(random(int64(span)))
	}
	return life
}

// breakConn stalls the connection (and holds it until the client gives up, StallFor passes or
// ctx ends) or counts a reset; the caller then closes both sides.
func (p *Proxy) breakConn(ctx context.Context, stalled *atomic.Bool, done <-chan struct{}) {
	if float64(random(1_000_000))/1_000_000 >= p.cfg.StallRatio {
		p.resets.Add(1)
		return
	}
	p.stalls.Add(1)
	stalled.Store(true)
	hold := time.NewTimer(p.cfg.StallFor)
	defer hold.Stop()
	select {
	case <-done: // the client gave up on the silent connection
	case <-hold.C:
	case <-ctx.Done():
	}
}

// pipe copies src to dst until either fails, dropping the bytes while stalled.
func pipe(dst, src net.Conn, stalled *atomic.Bool, done chan<- struct{}) {
	defer func() { done <- struct{}{} }()
	buf := make([]byte, 32<<10)
	for {
		n, err := src.Read(buf)
		if n > 0 && !stalled.Load() {
			if _, werr := dst.Write(buf[:n]); werr != nil {
				return
			}
		}
		if err != nil {
			if !errors.Is(err, io.EOF) && !errors.Is(err, net.ErrClosed) {
				slog.Debug("chaos: read ended", "error", err)
			}
			return
		}
	}
}

// reset closes a TCP connection with RST instead of FIN, as a failing network path does.
func reset(conn net.Conn) {
	if tcp, ok := conn.(*net.TCPConn); ok {
		_ = tcp.SetLinger(0)
	}
	_ = conn.Close()
}

// random returns a uniform number in [0, n) from crypto/rand.
func random(n int64) int64 {
	v, err := rand.Int(rand.Reader, big.NewInt(n))
	if err != nil {
		panic(err) // crypto/rand does not fail on supported systems
	}
	return v.Int64()
}
