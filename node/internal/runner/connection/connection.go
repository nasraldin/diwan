// Package connection is the runner's side of the runner channel (ADR-0015): it signs the
// server's challenge, sends hello and heartbeats, answers commands, and sends the outbox in
// seq order, one batch per run in flight, dropping events once the server acks them. It
// reconnects with backoff after any failure and replays whatever was not acked, so no event is
// lost to a dropped connection, a server restart or a runner restart (the outbox is on disk).
package connection

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"encoding/json"
	"errors"
	"log/slog"
	"math/big"
	"sync"
	"time"

	"node/internal/runner/channel"
	"node/internal/runner/identity"
	"node/internal/runner/outbox"
	"node/internal/runner/redact"
	"node/internal/runner/wsclient"
)

// ChannelPath is where the server accepts runners.
const ChannelPath = "/v1/runners/connect"

const (
	handshakeTimeout = 10 * time.Second
	closeGrace       = 2 * time.Second
	// serverFrameMax is the largest message the runner accepts from the server: a start carries
	// the whole prompt.
	serverFrameMax = 16 << 20
	// silentHeartbeats is how many heartbeats may pass without hearing from the server before
	// the connection is thought half-open (a dead TCP connection that never errors).
	silentHeartbeats = 3
)

// Handlers is what the connection asks the rest of the runner for.
type Handlers interface {
	// Hello is the message sent first on every connection, after welcome.
	Hello(ctx context.Context) (*channel.HelloMessage, error)
	// ActiveRuns are the run IDs going on this machine, for heartbeats.
	ActiveRuns() []string
	// Dispatch reserves starts in receive order. The returned work can block.
	Dispatch(ctx context.Context, command Command) channel.PendingCommand
	// Scan makes a fresh scan, for a scan request.
	Scan(ctx context.Context) (*channel.ScanMessage, error)
	// Refused is called when the server will never take this run's events: stop the run before
	// its outbox is dropped.
	Refused(ctx context.Context, runID string) error
}

// State is where the connection is.
type State string

// The states a connection goes through.
const (
	StateConnecting State = "connecting"
	StateOnline     State = "online"
	StateOffline    State = "offline"
	StateStopped    State = "stopped"
)

// Options configure a Connection.
type Options struct {
	DialContext wsclient.DialContext
	ServerURL   string
	RunnerID    string
	Private     ed25519.PrivateKey
	Outbox      *outbox.Outbox
	Handlers    Handlers
	Logger      *slog.Logger
	// Redact is applied to every string in every message sent to the server and to every
	// log line: the single place that keeps secret values (provider keys) from leaving the
	// machine in any error or result text. Nil leaves text as it is.
	Redact func(string) string
	// MinBackoff is the first reconnect delay (500 ms when zero); it doubles up to MaxBackoff
	// (30 s when zero), with jitter.
	MinBackoff, MaxBackoff time.Duration
	// OnState is called whenever the state changes.
	OnState func(State)
}

// Connection keeps the runner connected to its server.
type Connection struct {
	opts Options
	log  *slog.Logger

	ctx    context.Context
	cancel context.CancelFunc
	done   chan struct{}

	mu      sync.Mutex
	state   State
	session *session
	started bool
}

// New prepares a connection. Start connects.
func New(opts Options) *Connection {
	if opts.MinBackoff <= 0 {
		opts.MinBackoff = 500 * time.Millisecond
	}
	if opts.MaxBackoff <= 0 {
		opts.MaxBackoff = 30 * time.Second
	}
	logger := opts.Logger
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	ctx, cancel := context.WithCancel(context.Background())
	c := &Connection{
		opts: opts,
		// Its log is scrubbed like its messages, so a failed command's error cannot leak (R11).
		log:    redact.Logger(logger, opts.Redact),
		ctx:    ctx,
		cancel: cancel,
		done:   make(chan struct{}),
		state:  StateOffline,
	}
	opts.Outbox.OnDurable(c.flush)
	return c
}

// State is where the connection is now.
func (c *Connection) State() State {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.state
}

func (c *Connection) setState(state State) {
	c.mu.Lock()
	changed := c.state != state && c.state != StateStopped
	if changed {
		c.state = state
	}
	c.mu.Unlock()
	if changed && c.opts.OnState != nil {
		c.opts.OnState(state)
	}
}

// Start connects, and keeps connecting, until Stop. It is called once.
func (c *Connection) Start() {
	c.mu.Lock()
	if c.started {
		c.mu.Unlock()
		return
	}
	c.started = true
	c.mu.Unlock()
	go c.loop()
}

// Stop closes the connection and stops reconnecting. It waits for the closing handshake for a
// moment, then drops the connection.
func (c *Connection) Stop() {
	// attach checks this context under mu. Cancel first so every successful
	// attach is visible below and a late handshake closes its own socket.
	c.cancel()
	c.mu.Lock()
	started, session := c.started, c.session
	c.mu.Unlock()
	c.setState(StateStopped)
	if session != nil {
		timer := time.AfterFunc(closeGrace, func() { _ = session.conn.Terminate() })
		defer timer.Stop()
		_ = session.conn.Close(channel.CloseNormal, "runner stopping")
	}
	if started {
		<-c.done
	}
}

// loop connects, reads until the connection ends, and tries again after a backoff.
func (c *Connection) loop() {
	defer close(c.done)
	attempt := 0
	for c.ctx.Err() == nil {
		if c.runSession() {
			attempt = 0
		}
		if c.ctx.Err() != nil {
			return
		}
		c.setState(StateOffline)
		select {
		case <-time.After(c.backoff(attempt)):
		case <-c.ctx.Done():
			return
		}
		attempt++
	}
}

// backoff is the delay before attempt, doubling from the minimum to the maximum, with the
// upper half jittered so runners that lost the same server do not return together.
func (c *Connection) backoff(attempt int) time.Duration {
	base := c.opts.MaxBackoff
	if attempt < 32 {
		base = min(base, c.opts.MinBackoff<<attempt)
	}
	jitter, err := rand.Int(rand.Reader, big.NewInt(1000))
	if err != nil {
		return base
	}
	return base/2 + time.Duration(jitter.Int64())*(base/2)/1000
}

// runSession connects and serves one connection until it ends. It reports whether the server
// welcomed the runner, which is what resets the backoff.
func (c *Connection) runSession() (welcomed bool) {
	c.setState(StateConnecting)
	conn, err := wsclient.Dial(c.ctx, trimmed(c.opts.ServerURL)+ChannelPath, wsclient.Options{
		DialContext:      c.opts.DialContext,
		HandshakeTimeout: handshakeTimeout,
		MaxMessage:       serverFrameMax,
	})
	if err != nil {
		c.dialFailed(err)
		return false
	}
	ctx, cancel := context.WithCancel(c.ctx)
	s := &session{conn: conn, ctx: ctx, cancel: cancel, inFlight: map[string]int64{}}
	s.heard()
	if !c.attach(s) {
		cancel()
		_ = conn.Terminate()
		return false
	}
	defer func() {
		cancel()
		c.detach(s)
	}()
	c.log.Info("connected to the server")
	c.readLoop(s)
	return s.welcomed()
}

func (c *Connection) dialFailed(err error) {
	var status *wsclient.StatusError
	if errors.As(err, &status) {
		c.log.Warn("the server refused the runner connection", "status", status.Status)
		return
	}
	c.log.Debug("runner channel error", "err", err)
}

// attach makes s the current session, unless the connection was stopped meanwhile.
func (c *Connection) attach(s *session) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.ctx.Err() != nil {
		return false
	}
	c.session = s
	return true
}

func (c *Connection) detach(s *session) {
	c.mu.Lock()
	if c.session == s {
		c.session = nil
	}
	c.mu.Unlock()
}

func (c *Connection) current() *session {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.session
}

// readLoop handles server messages in order until the connection ends.
func (c *Connection) readLoop(s *session) {
	for {
		data, isBinary, err := s.conn.ReadMessage()
		if err != nil {
			c.closed(err)
			return
		}
		s.heard()
		if isBinary {
			c.log.Error("could not handle a server message", "err", errors.New("binary frame from server"))
			_ = s.conn.Terminate()
			return
		}
		if err := c.handle(s, data); err != nil {
			c.log.Error("could not handle a server message", "err", err)
			_ = s.conn.Terminate()
			return
		}
	}
}

// closed says why a connection ended, unless the runner ended it.
func (c *Connection) closed(err error) {
	if c.ctx.Err() != nil {
		return
	}
	var closeErr *wsclient.CloseError
	switch {
	case !errors.As(err, &closeErr):
		c.log.Debug("runner channel error", "err", err)
	case closeErr.Code == channel.CloseUnauthorized:
		c.log.Error("the server did not accept this machine: it may be revoked (enrol it again if this persists)",
			"reason", closeErr.Reason)
	default:
		c.log.Warn("runner channel closed", "code", closeErr.Code, "reason", closeErr.Reason)
	}
}

func (c *Connection) handle(s *session, data []byte) error {
	message, err := parseServerMessage(data)
	if err != nil {
		return err
	}
	switch {
	case message.Kind == kindChallenge:
		// Only this socket's nonce is signed: no timestamp, nothing reusable elsewhere.
		return c.send(s, channel.AuthMessage{
			Kind:      "auth",
			RunnerID:  c.opts.RunnerID,
			Signature: identity.SignChallenge(c.opts.RunnerID, c.opts.Private, message.Nonce),
		})
	case message.Kind == kindWelcome:
		return c.welcome(s, message)
	case message.Kind == kindRunAck:
		return c.acked(s, message)
	case message.Kind == kindRunRefused:
		return c.refused(s, message)
	case message.isCommand():
		// Reserve before reading the next frame so Stop cannot overtake Start.
		// A slow authorization, worktree or scan must not block the reader.
		work := c.dispatch(s, message)
		go c.carryOut(s, message, work)
	}
	return nil
}

func (c *Connection) welcome(s *session, message serverMessage) error {
	if s.welcomed() {
		return errors.New("a second welcome on one connection")
	}
	hello, err := c.opts.Handlers.Hello(s.ctx)
	if err != nil {
		return err
	}
	hello.Kind = "hello"
	hello.ProtocolVersion = channel.ProtocolVersion
	hello.Tools = orEmpty(hello.Tools)
	hello.Adapters = orEmpty(hello.Adapters)
	hello.ActiveRuns = orEmpty(hello.ActiveRuns)
	if err := c.send(s, hello); err != nil {
		return err
	}
	interval := time.Duration(message.HeartbeatSeconds) * time.Second
	s.setReady()
	c.setState(StateOnline)
	go c.heartbeat(s, interval)
	go c.watchdog(s, interval)
	c.flush()
	return nil
}

// heartbeat tells the server which runs are going on, once per interval.
func (c *Connection) heartbeat(s *session, interval time.Duration) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-s.ctx.Done():
			return
		case <-ticker.C:
			_ = c.send(s, channel.HeartbeatMessage{Kind: "heartbeat", ActiveRuns: orEmpty(c.opts.Handlers.ActiveRuns())})
		}
	}
}

// watchdog drops a connection the server stopped answering on (half-open TCP) within a few
// heartbeats. It is apart from the heartbeat, which a write to a dead peer can block.
func (c *Connection) watchdog(s *session, interval time.Duration) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-s.ctx.Done():
			return
		case <-ticker.C:
			if s.silentFor() > silentHeartbeats*interval {
				c.log.Warn("the server stopped answering; reconnecting")
				_ = s.conn.Terminate()
				return
			}
		}
	}
}

// acked drops the events the server stored, and the run once nothing is left of it.
func (c *Connection) acked(s *session, message serverMessage) error {
	if !s.expects(message.RunID, *message.Seq) {
		return errors.New("ack does not match the pending run event batch")
	}
	run := c.opts.Outbox.Get(message.RunID)
	if run == nil {
		s.release(message.RunID)
		return nil
	}
	if err := run.Ack(*message.Seq); err != nil {
		return err
	}
	s.release(message.RunID)
	if run.Done() {
		if err := c.opts.Outbox.Remove(message.RunID); err != nil {
			return err
		}
	}
	c.flush()
	return nil
}

// refused drops a run the server will never take events for, after the runner has stopped it.
func (c *Connection) refused(s *session, message serverMessage) error {
	c.log.Error("the server refused this run’s events; dropping them", "runId", message.RunID)
	s.release(message.RunID)
	if err := c.opts.Handlers.Refused(c.ctx, message.RunID); err != nil {
		return err
	}
	return c.opts.Outbox.Remove(message.RunID)
}

// carryOut runs a server command and sends its result. A command belongs to the runner, not to
// the connection it arrived on: a dropped connection does not cancel it.
func (c *Connection) carryOut(s *session, message serverMessage, work channel.PendingCommand) {
	detail, err := work()
	if err != nil {
		c.log.Error("a server command failed", "err", err, "kind", message.Kind)
		detail = &channel.RunnerCommandError{Code: "runner_failed", Message: err.Error()}
	}
	_ = c.send(s, channel.CommandResultMessage{Kind: "command.result", CommandID: message.CommandID, Error: detail})
}

func (c *Connection) dispatch(s *session, message serverMessage) channel.PendingCommand {
	if message.Kind != kindScanRequest {
		return c.opts.Handlers.Dispatch(c.ctx, message.command())
	}
	return func() (*channel.RunnerCommandError, error) {
		scan, err := c.opts.Handlers.Scan(c.ctx)
		if err != nil {
			return nil, err
		}
		scan.Kind = "scan"
		scan.Tools = orEmpty(scan.Tools)
		return nil, c.send(s, scan)
	}
}

// send writes one message, with every string in it redacted.
func (c *Connection) send(s *session, message any) error {
	frame, err := c.encode(message)
	if err != nil {
		return err
	}
	if err := s.conn.WriteText(frame); err != nil {
		c.log.Debug("could not send on the runner channel", "err", err)
		return err
	}
	return nil
}

// encode is message as JSON, with every string inside it passed through the redact function.
func (c *Connection) encode(message any) ([]byte, error) {
	raw, err := json.Marshal(message)
	if err != nil || c.opts.Redact == nil {
		return raw, err
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber() // keep every number exactly as it was written
	var value any
	if err := decoder.Decode(&value); err != nil {
		return nil, err
	}
	var out bytes.Buffer
	encoder := json.NewEncoder(&out)
	encoder.SetEscapeHTML(false)
	if err := encoder.Encode(redact.Value(value, c.opts.Redact)); err != nil {
		return nil, err
	}
	return bytes.TrimSuffix(out.Bytes(), []byte("\n")), nil
}

// flush sends the next batch of every run that has durable, unacked events and none in flight.
func (c *Connection) flush() {
	s := c.current()
	if s == nil || !s.isReady() {
		return
	}
	for _, run := range c.opts.Outbox.List() {
		if !s.claim(run.ID()) {
			continue
		}
		pending := run.Pending(channel.RunEventBatchMax)
		events := batch(pending)
		if len(events) == 0 {
			// Closed with nothing left to send (its last ack arrived before it closed).
			s.release(run.ID())
			c.removeIfDone(run)
			continue
		}
		s.expectAck(run.ID(), pending[len(events)-1].Seq)
		_ = c.send(s, channel.RunEventsMessage{Kind: "run.events", RunID: run.ID(), Events: events})
	}
}

func (c *Connection) removeIfDone(run *outbox.Run) {
	if !run.Done() {
		return
	}
	if err := c.opts.Outbox.Remove(run.ID()); err != nil {
		c.log.Warn("could not remove a finished run from the outbox", "runId", run.ID(), "err", err)
	}
}

// batch is as many events as fit channel.RunEventBatchBytes, at least one.
func batch(pending []outbox.Entry) []json.RawMessage {
	var taken []json.RawMessage
	bytes := 0
	for _, entry := range pending {
		if len(taken) > 0 && bytes+len(entry.JSON) > channel.RunEventBatchBytes {
			break
		}
		taken = append(taken, entry.JSON)
		bytes += len(entry.JSON)
	}
	return taken
}

// orEmpty is items, or an empty list for nil: the server wants [] where a list is, not null.
func orEmpty[T any](items []T) []T {
	if items == nil {
		return []T{}
	}
	return items
}
