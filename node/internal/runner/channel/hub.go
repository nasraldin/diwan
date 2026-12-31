package channel

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"sync"
	"time"

	"buf.build/go/protovalidate"
	"github.com/google/uuid"
	"golang.org/x/net/websocket"
	"google.golang.org/protobuf/types/known/structpb"

	"node/internal/events"
	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/schema"
)

const runnerUpdatedEvent = "runner.updated"

// HubOptions configure the RunnerHub.
type HubOptions struct {
	Store                 *Store
	EventLog              *events.Log
	Logger                *slog.Logger
	Now                   func() time.Time
	HeartbeatSeconds      int
	OfflineAfter          time.Duration
	SweepInterval         time.Duration
	CommandTimeout        time.Duration
	HelloTimeout          time.Duration
	AuthTimeout           time.Duration
	PendingAuthMax        int
	PendingAuthPerAddress int
	OnRunEvents           func(ctx context.Context, runID string, evts []*domainv1.RunEvent, tx Executor) (*domainv1.Run, error)
	OnRunnerHello         func(ctx context.Context, runnerID string, activeRuns []string, tx Executor) ([]string, []events.Event, error)
	OnRunnerHeartbeat     func(ctx context.Context, runnerID string, activeRuns []string) ([]string, error)
}

type commandResult struct {
	errDetail *RunnerCommandError
	unavail   bool
}

// Connection represents one open runner connection.
type Connection struct {
	runnerID string
	socket   Socket
	logger   *slog.Logger

	mu        sync.Mutex
	lastSeen  time.Time
	helloed   bool
	stopsSent map[string]bool
	pending   map[string]chan commandResult

	msgMu sync.Mutex
}

func newConnection(runnerID string, socket Socket, logger *slog.Logger, now time.Time) *Connection {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	return &Connection{
		runnerID:  runnerID,
		socket:    socket,
		logger:    logger.With("runnerId", runnerID),
		lastSeen:  now,
		stopsSent: make(map[string]bool),
		pending:   make(map[string]chan commandResult),
	}
}

func (c *Connection) send(msg []byte) error {
	return c.socket.Send(msg)
}

func (c *Connection) isHelloed() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.helloed
}

func (c *Connection) setHelloed(val bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.helloed = val
}

func (c *Connection) setLastSeen(t time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.lastSeen = t
}

func (c *Connection) getLastSeen() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.lastSeen
}

func (c *Connection) hasStopSent(runID string) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.stopsSent[runID]
}

func (c *Connection) addStopSent(runID string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.stopsSent[runID] = true
}

func (c *Connection) command(ctx context.Context, timeout time.Duration, build func(commandID string) any) error {
	commandID := uuid.NewString()
	ch := make(chan commandResult, 1)

	c.mu.Lock()
	c.pending[commandID] = ch
	c.mu.Unlock()

	defer func() {
		c.mu.Lock()
		delete(c.pending, commandID)
		c.mu.Unlock()
	}()

	msg := build(commandID)
	msgJSON, err := json.Marshal(msg)
	if err != nil {
		return err
	}
	if err := ctx.Err(); err != nil {
		return err
	}
	if err := c.send(msgJSON); err != nil {
		return err
	}

	select {
	case res := <-ch:
		if res.unavail {
			return &RunnerUnavailableError{RunnerID: c.runnerID, Sent: true}
		}
		if res.errDetail != nil {
			return &RunnerCommandFailedError{ErrorDetail: *res.errDetail}
		}
		return nil
	case <-time.After(timeout):
		return &RunnerCommandTimeoutError{CommandID: commandID}
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (c *Connection) failPending() {
	c.mu.Lock()
	defer c.mu.Unlock()
	for id, ch := range c.pending {
		delete(c.pending, id)
		ch <- commandResult{unavail: true}
	}
}

func (c *Connection) resolvePending(commandID string, errDetail *RunnerCommandError) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if ch, ok := c.pending[commandID]; ok {
		delete(c.pending, commandID)
		ch <- commandResult{errDetail: errDetail}
	}
}

type pendingSocket struct {
	socket  Socket
	address string
	nonce   string
	timer   *time.Timer
}

type slotWaiter struct {
	socket Socket
	ch     chan bool
}

// Hub manages runner channels, authenticates them, tracks their tools, and routes commands and events.
type Hub struct {
	options HubOptions
	logger  *slog.Logger

	mu             sync.Mutex
	connections    map[string]*Connection // runnerID -> Connection
	offlinePending map[string]struct{}
	pending        []*pendingSocket
	slotWaiters    []*slotWaiter
	verifying      int
	stopped        bool
	sweeperStop    chan struct{}
}

// NewHub creates a new RunnerHub.
func NewHub(options HubOptions) *Hub {
	if options.HeartbeatSeconds <= 0 {
		options.HeartbeatSeconds = RunnerHeartbeatSeconds
	}
	if options.OfflineAfter <= 0 {
		options.OfflineAfter = RunnerOfflineSeconds * time.Second
	}
	if options.SweepInterval <= 0 {
		options.SweepInterval = 5 * time.Second
	}
	if options.CommandTimeout <= 0 {
		options.CommandTimeout = 30 * time.Second
	}
	if options.HelloTimeout <= 0 {
		options.HelloTimeout = 10 * time.Second
	}
	if options.AuthTimeout <= 0 {
		options.AuthTimeout = RunnerAuthTimeoutSeconds * time.Second
	}
	if options.PendingAuthMax <= 0 {
		options.PendingAuthMax = RunnerPendingAuthMax
	}
	if options.PendingAuthPerAddress <= 0 {
		options.PendingAuthPerAddress = RunnerPendingAuthPerAddress
	}
	if options.Now == nil {
		options.Now = func() time.Time { return time.Now().UTC() }
	}
	logger := options.Logger
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}

	return &Hub{
		options:        options,
		logger:         logger,
		connections:    make(map[string]*Connection),
		offlinePending: make(map[string]struct{}),
		sweeperStop:    make(chan struct{}),
	}
}

// Start marks all online runners offline and starts the background sweeper.
func (h *Hub) Start(ctx context.Context) error {
	err := h.options.Store.WithTx(ctx, nil, func(tx Executor) error {
		stale, err := h.options.Store.MarkAllOffline(ctx, tx)
		if err != nil {
			return err
		}
		if h.options.EventLog != nil && len(stale) > 0 {
			domainEvents := make([]events.Event, len(stale))
			for i, r := range stale {
				domainEvents[i] = events.Event{Type: runnerUpdatedEvent, Payload: ToRunner(r)}
			}
			if _, err := h.options.EventLog.Append(ctx, tx, domainEvents...); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return err
	}

	go h.runSweeper()
	return nil
}

// Stop shuts down the hub and terminates pending and open connections.
func (h *Hub) Stop() {
	h.mu.Lock()
	if h.stopped {
		h.mu.Unlock()
		return
	}
	h.stopped = true
	close(h.sweeperStop)

	for _, p := range h.pending {
		p.timer.Stop()
		_ = p.socket.Terminate()
	}
	h.pending = nil

	for _, w := range h.slotWaiters {
		w.ch <- false
	}
	h.slotWaiters = nil

	openConns := make([]*Connection, 0, len(h.connections))
	for _, c := range h.connections {
		openConns = append(openConns, c)
	}
	h.connections = make(map[string]*Connection)
	h.offlinePending = nil
	h.mu.Unlock()

	for _, c := range openConns {
		c.failPending()
		_ = c.socket.Terminate()
	}
}

// WaitingForVerification returns the number of sockets currently waiting for a verification slot.
func (h *Hub) WaitingForVerification() int {
	h.mu.Lock()
	defer h.mu.Unlock()
	return len(h.slotWaiters)
}

// IsConnected reports whether a runner currently has an active connection.
func (h *Hub) IsConnected(runnerID string) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	_, ok := h.connections[runnerID]
	return ok
}

// ReadyForCommands reports whether the runner has completed hello on its current connection.
func (h *Hub) ReadyForCommands(runnerID string) bool {
	_, err := h.connected(runnerID)
	return err == nil
}

func (h *Hub) registerPending(socket Socket, address string) (*pendingSocket, bool) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.stopped {
		_ = socket.Close(CloseShuttingDown, "server shutting down")
		return nil, false
	}

	addressCount := 0
	var oldestFromAddress Socket
	for _, p := range h.pending {
		if p.address == address {
			addressCount++
			if oldestFromAddress == nil {
				oldestFromAddress = p.socket
			}
		}
	}
	if addressCount >= h.options.PendingAuthPerAddress {
		h.evictLocked(oldestFromAddress)
	} else if len(h.pending) >= h.options.PendingAuthMax {
		h.evictLocked(h.oldestOfBusiestAddressLocked())
	}

	nonceBytes := make([]byte, 32)
	_, _ = rand.Read(nonceBytes)
	nonce := base64.RawURLEncoding.EncodeToString(nonceBytes)

	p := &pendingSocket{
		socket:  socket,
		address: address,
		nonce:   nonce,
	}
	h.pending = append(h.pending, p)

	p.timer = time.AfterFunc(h.options.AuthTimeout, func() {
		h.mu.Lock()
		defer h.mu.Unlock()
		if h.removePendingLocked(socket) {
			h.dropWaiterLocked(socket)
			_ = socket.Close(CloseUnauthorized, "unauthorised")
		}
	})
	return p, true
}

func (h *Hub) exchangeChallenge(socket Socket, p *pendingSocket) ([]byte, bool, error) {
	challengeJSON, _ := json.Marshal(map[string]any{
		"kind":  "challenge",
		"nonce": p.nonce,
	})
	if err := socket.Send(challengeJSON); err != nil {
		h.cleanupPending(socket, p)
		_ = socket.Close(CloseUnauthorized, "unauthorised")
		return nil, false, err
	}

	data, isBinary, err := socket.Receive()
	if err != nil {
		h.cleanupPending(socket, p)
		_ = socket.Close(CloseUnauthorized, "unauthorised")
		return nil, false, err
	}
	return data, isBinary, nil
}

func (h *Hub) cleanupPending(socket Socket, p *pendingSocket) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.removePendingLocked(socket) {
		h.dropWaiterLocked(socket)
		p.timer.Stop()
	}
}

func (h *Hub) verifyAuthSlot(socket Socket, p *pendingSocket, data []byte, isBinary bool) *RunnerRecord {
	granted := h.acquireVerificationSlot(socket)
	if !granted {
		return nil
	}
	defer h.releaseVerificationSlot()

	h.mu.Lock()
	stillPending := h.isPendingLocked(socket)
	h.mu.Unlock()
	if !stillPending {
		return nil
	}

	runner, err := h.verifyAuth(data, isBinary, p.nonce)

	h.mu.Lock()
	removed := h.removePendingLocked(socket)
	if removed {
		p.timer.Stop()
	}
	h.mu.Unlock()
	if !removed {
		return nil
	}

	if err != nil || runner == nil {
		_ = socket.Close(CloseUnauthorized, "unauthorised")
		return nil
	}
	return runner
}

// Accept takes a new runner socket and executes the authentication challenge and message handling.
// It blocks until the connection finishes or closes.
func (h *Hub) Accept(socket Socket, address string) {
	p, ok := h.registerPending(socket, address)
	if !ok {
		return
	}
	data, isBinary, err := h.exchangeChallenge(socket, p)
	if err != nil {
		return
	}
	runner := h.verifyAuthSlot(socket, p, data, isBinary)
	if runner == nil {
		return
	}
	h.attach(socket, runner)
}

func (h *Hub) acquireVerificationSlot(socket Socket) bool {
	h.mu.Lock()
	if !h.isPendingLocked(socket) {
		h.mu.Unlock()
		return false
	}
	if h.verifying < h.options.PendingAuthMax {
		h.verifying++
		h.mu.Unlock()
		return true
	}
	ch := make(chan bool, 1)
	h.slotWaiters = append(h.slotWaiters, &slotWaiter{socket: socket, ch: ch})
	h.mu.Unlock()

	return <-ch
}

func (h *Hub) releaseVerificationSlot() {
	h.mu.Lock()
	defer h.mu.Unlock()
	if len(h.slotWaiters) > 0 {
		w := h.slotWaiters[0]
		h.slotWaiters = h.slotWaiters[1:]
		w.ch <- true
	} else {
		h.verifying--
	}
}

func (h *Hub) dropWaiterLocked(socket Socket) {
	for i, w := range h.slotWaiters {
		if w.socket == socket {
			h.slotWaiters = append(h.slotWaiters[:i], h.slotWaiters[i+1:]...)
			w.ch <- false
			return
		}
	}
}

func (h *Hub) isPendingLocked(socket Socket) bool {
	for _, p := range h.pending {
		if p.socket == socket {
			return true
		}
	}
	return false
}

func (h *Hub) removePendingLocked(socket Socket) bool {
	for i, p := range h.pending {
		if p.socket == socket {
			h.pending = append(h.pending[:i], h.pending[i+1:]...)
			return true
		}
	}
	return false
}

func (h *Hub) evictLocked(socket Socket) {
	if socket == nil {
		return
	}
	for i, p := range h.pending {
		if p.socket == socket {
			p.timer.Stop()
			h.pending = append(h.pending[:i], h.pending[i+1:]...)
			h.dropWaiterLocked(socket)
			_ = socket.Terminate()
			return
		}
	}
}

func (h *Hub) oldestOfBusiestAddressLocked() Socket {
	counts := make(map[string]int)
	for _, p := range h.pending {
		counts[p.address]++
	}
	busiest := ""
	maxCount := 0
	for addr, count := range counts {
		if count > maxCount {
			maxCount = count
			busiest = addr
		}
	}
	for _, p := range h.pending {
		if p.address == busiest {
			return p.socket
		}
	}
	return nil
}

func (h *Hub) verifyAuth(data []byte, isBinary bool, nonce string) (*RunnerRecord, error) {
	if isBinary {
		return nil, errors.New("binary frame")
	}
	var msg AuthMessage
	if err := json.Unmarshal(data, &msg); err != nil {
		return nil, err
	}
	if msg.Kind != "auth" || msg.RunnerID == "" || msg.Signature == "" {
		return nil, errors.New("invalid auth message")
	}

	runner, err := h.options.Store.Find(context.Background(), nil, msg.RunnerID, false)
	if err != nil || runner == nil || runner.RevokedAt != nil {
		return nil, err
	}

	pubKey, err := DecodeEd25519PublicKey(runner.PublicKey)
	if err != nil {
		return nil, err
	}

	sig, err := base64.RawURLEncoding.DecodeString(msg.Signature)
	if err != nil {
		sig, err = base64.URLEncoding.DecodeString(msg.Signature)
		if err != nil {
			return nil, err
		}
	}
	if len(sig) != ed25519.SignatureSize {
		return nil, errors.New("invalid signature length")
	}

	expectedText := RunnerConnectMessage(runner.Runner.Id, nonce)
	if !ed25519.Verify(pubKey, []byte(expectedText), sig) {
		return nil, errors.New("signature verification failed")
	}

	return runner, nil
}

func (h *Hub) attach(socket Socket, runner *RunnerRecord) {
	conn := newConnection(runner.Runner.Id, socket, h.logger, time.Now())

	h.mu.Lock()
	prev := h.connections[runner.Runner.Id]
	h.connections[runner.Runner.Id] = conn
	delete(h.offlinePending, runner.Runner.Id)
	h.mu.Unlock()

	if prev != nil {
		prev.failPending()
		_ = prev.socket.Close(CloseReplaced, "replaced by a newer connection")
	}

	welcomeJSON, _ := json.Marshal(map[string]any{
		"kind":             "welcome",
		"runnerId":         runner.Runner.Id,
		"heartbeatSeconds": h.options.HeartbeatSeconds,
	})
	_ = socket.Send(welcomeJSON)

	helloTimer := time.AfterFunc(h.options.HelloTimeout, func() {
		if !conn.isHelloed() {
			_ = socket.Close(CloseProtocolError, "hello expected")
		}
	})

	defer func() {
		helloTimer.Stop()
		conn.failPending()

		h.mu.Lock()
		isCurrent := h.connections[runner.Runner.Id] == conn
		if isCurrent {
			delete(h.connections, runner.Runner.Id)
		}
		stopped := h.stopped
		h.mu.Unlock()

		if isCurrent && !stopped {
			go func() {
				ctx, cancel := context.WithTimeout(context.Background(), offlineWriteTimeout)
				defer cancel()
				h.publishOffline(ctx, runner.Runner.Id)
			}()
		}
	}()

	for {
		data, isBinary, err := socket.Receive()
		if err != nil {
			break
		}
		conn.setLastSeen(time.Now())
		if isBinary {
			_ = socket.Close(CloseProtocolError, "binary frame")
			break
		}
		if err := h.handleMessage(conn, data); err != nil {
			_ = socket.Close(CloseProtocolError, err.Error())
			break
		}
	}
}

func (h *Hub) handleMessage(conn *Connection, data []byte) error {
	conn.msgMu.Lock()
	defer conn.msgMu.Unlock()

	var raw struct {
		Kind string `json:"kind"`
	}
	if err := json.Unmarshal(data, &raw); err != nil {
		return errors.New("invalid message")
	}

	if !conn.isHelloed() && raw.Kind != "hello" {
		return errors.New("hello expected")
	}

	switch raw.Kind {
	case "auth":
		return errors.New("already authenticated")
	case "hello":
		return h.onHello(conn, data)
	case "heartbeat":
		return h.onHeartbeat(conn, data)
	case "scan":
		return h.onScan(conn, data)
	case "run.events":
		return h.onRunEvents(conn, data)
	case "command.result":
		return h.onCommandResult(conn, data)
	default:
		return errors.New("unknown message kind")
	}
}

func (h *Hub) onHello(conn *Connection, data []byte) error {
	var hello helloWire
	if err := json.Unmarshal(data, &hello); err != nil {
		return errors.New("invalid message")
	}
	if hello.ProtocolVersion != ProtocolVersion {
		return errors.New("unsupported runner protocol")
	}
	tools, err := decodeRunnerTools(hello.Tools)
	if err != nil {
		return errors.New("invalid message")
	}
	adapters, err := decodeRunnerAdapters(hello.Adapters)
	if err != nil {
		return errors.New("invalid message")
	}

	now := h.options.Now()
	online := "online"
	var stale []string
	updated, err := h.updateRunner(conn.runnerID, RunnerUpdates{
		Name:           &hello.Name,
		OS:             &hello.OS,
		HomeFolder:     &hello.HomeFolder,
		MaxConcurrency: &hello.MaxConcurrency,
		Tools:          tools, CanAuthorize: hello.CanAuthorize,
		Adapters:        adapters,
		RunnerVersion:   &hello.RunnerVersion,
		State:           &online,
		LastHeartbeatAt: &now,
	}, func(ctx context.Context, tx Executor) ([]events.Event, error) {
		if h.options.OnRunnerHello == nil {
			return nil, nil
		}
		var updates []events.Event
		var err error
		stale, updates, err = h.options.OnRunnerHello(ctx, conn.runnerID, hello.ActiveRuns, tx)
		return updates, err
	})
	if err != nil {
		return err
	}
	if !updated {
		_ = conn.socket.Close(CloseUnauthorized, "runner revoked")
		return errors.New("runner revoked")
	}

	conn.setHelloed(true)
	h.stopStale(conn, stale)
	return nil
}

func (h *Hub) onHeartbeat(conn *Connection, data []byte) error {
	var hb HeartbeatMessage
	if err := json.Unmarshal(data, &hb); err != nil {
		return errors.New("invalid message")
	}
	now := h.options.Now()
	updated, err := h.options.Store.Update(context.Background(), nil, conn.runnerID, RunnerUpdates{
		LastHeartbeatAt: &now,
	})
	if err != nil {
		return err
	}
	if updated != nil && updated.Runner.State != "online" {
		online := "online"
		_, _ = h.updateRunner(conn.runnerID, RunnerUpdates{State: &online}, nil)
	}

	ackJSON, _ := json.Marshal(map[string]any{"kind": "heartbeat.ack"})
	_ = conn.send(ackJSON)

	if len(hb.ActiveRuns) > 0 && h.options.OnRunnerHeartbeat != nil {
		stale, err := h.options.OnRunnerHeartbeat(context.Background(), conn.runnerID, hb.ActiveRuns)
		if err == nil {
			h.stopStale(conn, stale)
		}
	}
	return nil
}

func (h *Hub) onScan(conn *Connection, data []byte) error {
	var scan scanWire
	if err := json.Unmarshal(data, &scan); err != nil {
		return errors.New("invalid message")
	}
	tools, err := decodeRunnerTools(scan.Tools)
	if err != nil {
		return errors.New("invalid message")
	}
	_, err = h.updateRunner(conn.runnerID, RunnerUpdates{
		Tools: tools, CanAuthorize: scan.CanAuthorize,
	}, nil)
	return err
}

func parseRunEventsPayload(msg RunEventsMessage) ([]*domainv1.RunEvent, error) {
	if len(msg.Events) == 0 || len(msg.Events) > RunEventBatchMax {
		return nil, errors.New("invalid run event batch size")
	}
	batch := make([]*domainv1.RunEvent, len(msg.Events))
	for i, raw := range msg.Events {
		var e struct {
			RunID   string           `json:"runId"`
			Seq     *int64           `json:"seq"`
			At      string           `json:"at"`
			Type    string           `json:"type"`
			Payload *structpb.Struct `json:"payload"`
		}
		if err := json.Unmarshal(raw, &e); err != nil || e.RunID != msg.RunID {
			return nil, errors.New("invalid run event")
		}
		// The protobuf field is a double. Only accept exact sequence integers.
		if e.Seq == nil || *e.Seq < 0 || *e.Seq >= 1<<53 {
			return nil, errors.New("invalid run sequence")
		}
		if i > 0 && *e.Seq != int64(batch[i-1].GetSeq())+1 {
			return nil, errors.New("noncontiguous run event batch")
		}
		if e.Type == "usage" && !validUsage(e.Payload) {
			return nil, errors.New("invalid usage payload")
		}
		batch[i] = &domainv1.RunEvent{
			RunId: e.RunID, Seq: float64(*e.Seq), At: e.At, Type: e.Type, Payload: e.Payload,
		}
	}
	return batch, nil
}

// The outer RunEvent stores a Struct. Validate the usage variant before the
// projection can interpret missing or mistyped numbers as zero. Protobuf JSON
// also accepts quoted numbers, which are strings in a Struct.
func validUsage(payload *structpb.Struct) bool {
	fields := payload.GetFields()
	for _, key := range []string{"inputTokens", "outputTokens", "cacheTokens"} {
		if _, ok := fields[key].GetKind().(*structpb.Value_NumberValue); !ok {
			return false
		}
	}
	if _, ok := fields["exact"].GetKind().(*structpb.Value_BoolValue); !ok {
		return false
	}
	switch fields["costUsd"].GetKind().(type) {
	case *structpb.Value_NullValue, *structpb.Value_NumberValue:
	default:
		return false
	}
	var usage domainv1.RunUsageDelta
	raw, err := payload.MarshalJSON()
	return err == nil && schema.UnmarshalJSON(raw, &usage) == nil && protovalidate.Validate(&usage) == nil
}

// RunOwner holds the assignment lock until the projection, log and terminal
// marker commit together. Ignore only an already committed prefix of this batch.
func unrecordedRunEvents(ctx context.Context, tx Executor, runID string, batch []*domainv1.RunEvent) ([]*domainv1.RunEvent, error) {
	var last int64
	if err := tx.QueryRow(ctx, `SELECT COALESCE(MAX(run_seq), -1) FROM events WHERE run_id = $1`, runID).Scan(&last); err != nil {
		return nil, err
	}
	start := int64(batch[0].GetSeq())
	if start > last+1 {
		return nil, errors.New("missing prior run events")
	}
	skip := min(last+1-start, int64(len(batch)))
	if skip == 0 {
		return batch, nil
	}
	// Compare only the bounded overlap. JSONB ignores object key order while
	// preserving null, zero, the event type and the original timestamp.
	replay := make([]json.RawMessage, skip)
	for i, e := range batch[:skip] {
		payload, err := schema.MarshalJSON(e)
		if err != nil {
			return nil, err
		}
		replay[i] = payload
	}
	var matches bool
	err := tx.QueryRow(ctx, `SELECT COALESCE(jsonb_agg(payload ORDER BY run_seq), '[]'::jsonb) = $4::jsonb
		FROM events WHERE run_id = $1 AND run_seq BETWEEN $2 AND $3`, runID, start, start+skip-1, replay).Scan(&matches)
	if err != nil {
		return nil, err
	}
	if !matches {
		return nil, errors.New("conflicting run event replay")
	}
	return batch[skip:], nil
}

func (h *Hub) appendRunEvents(ctx context.Context, tx Executor, runID string, batch []*domainv1.RunEvent) error {
	domainEvents := make([]events.Event, 0, len(batch)+1)
	for _, e := range batch {
		domainEvents = append(domainEvents, events.Event{Type: "run.event", Payload: e})
	}
	if h.options.OnRunEvents != nil {
		run, err := h.options.OnRunEvents(ctx, runID, batch, tx)
		if err != nil {
			return err
		}
		if run != nil {
			domainEvents = append(domainEvents, events.Event{Type: "run.updated", Payload: run})
		}
	}
	_, err := h.options.EventLog.Append(ctx, tx, domainEvents...)
	return err
}

func (h *Hub) recordRunEvents(ctx context.Context, runnerID, runID string, batch []*domainv1.RunEvent, now time.Time) (bool, error) {
	if h.options.EventLog == nil {
		return false, errors.New("run event log unavailable")
	}
	var accepted bool
	err := h.options.Store.WithTx(ctx, nil, func(tx Executor) error {
		owner, err := h.options.Store.RunOwner(ctx, tx, runID)
		if err != nil || owner != runnerID {
			return err
		}
		unseen, err := unrecordedRunEvents(ctx, tx, runID, batch)
		if err != nil {
			return err
		}
		accepted = true
		if len(unseen) == 0 {
			return nil
		}
		if slices.ContainsFunc(unseen, func(e *domainv1.RunEvent) bool { return e.GetType() == "finished" }) {
			if err := h.options.Store.EndRun(ctx, tx, runID, now); err != nil {
				return err
			}
		}
		return h.appendRunEvents(ctx, tx, runID, unseen)
	})
	return accepted && err == nil, err
}

func (h *Hub) onRunEvents(conn *Connection, data []byte) error {
	var msg RunEventsMessage
	if err := json.Unmarshal(data, &msg); err != nil {
		return errors.New("invalid message")
	}
	ctx := context.Background()

	batch, err := parseRunEventsPayload(msg)
	if err != nil {
		return err
	}

	accepted, err := h.recordRunEvents(ctx, conn.runnerID, msg.RunID, batch, h.options.Now())
	if err != nil {
		return err
	}
	if !accepted {
		refusedJSON, _ := json.Marshal(map[string]any{
			"kind":  "run.refused",
			"runId": msg.RunID,
		})
		_ = conn.send(refusedJSON)
		return nil
	}

	ackJSON, _ := json.Marshal(map[string]any{
		"kind":  "run.ack",
		"runId": msg.RunID,
		"seq":   int64(batch[len(batch)-1].GetSeq()),
	})
	return conn.send(ackJSON)
}

func (h *Hub) onCommandResult(conn *Connection, data []byte) error {
	var res CommandResultMessage
	if err := json.Unmarshal(data, &res); err != nil {
		return errors.New("invalid message")
	}
	conn.resolvePending(res.CommandID, res.Error)
	return nil
}

func (h *Hub) stopStale(conn *Connection, runIDs []string) {
	for _, runID := range runIDs {
		if conn.hasStopSent(runID) {
			continue
		}
		conn.addStopSent(runID)
		go func(rID string) {
			ctx, cancel := context.WithTimeout(context.Background(), h.options.CommandTimeout)
			defer cancel()
			_ = conn.command(ctx, h.options.CommandTimeout, func(cmdID string) any {
				return map[string]any{
					"kind":      "run.stop",
					"commandId": cmdID,
					"runId":     rID,
				}
			})
		}(runID)
	}
}

func (h *Hub) logRunnerUpdateEvents(ctx context.Context, tx Executor, up *RunnerRecord, accounts []*domainv1.ProviderAccount, updates []events.Event) error {
	if h.options.EventLog == nil {
		return nil
	}
	domainEvents := []events.Event{
		{Type: runnerUpdatedEvent, Payload: ToRunner(up)},
	}
	for _, acct := range accounts {
		domainEvents = append(domainEvents, events.Event{Type: "provider_account.updated", Payload: acct})
	}
	domainEvents = append(domainEvents, updates...)
	_, err := h.options.EventLog.Append(ctx, tx, domainEvents...)
	return err
}

func (h *Hub) applyRunnerUpdate(ctx context.Context, tx Executor, runnerID string, values RunnerUpdates, also func(ctx context.Context, tx Executor) ([]events.Event, error)) (*RunnerRecord, error) {
	current, err := h.options.Store.Find(ctx, tx, runnerID, true)
	if err != nil || current == nil || current.RevokedAt != nil {
		return nil, err
	}
	up, err := h.options.Store.Update(ctx, tx, runnerID, values)
	if err != nil || up == nil {
		return nil, err
	}
	accounts, err := h.syncAccounts(ctx, tx, up, values.Tools, values.CanAuthorize)
	if err != nil {
		return nil, err
	}
	var updates []events.Event
	if also != nil {
		updates, err = also(ctx, tx)
		if err != nil {
			return nil, err
		}
	}
	if err := h.logRunnerUpdateEvents(ctx, tx, up, accounts, updates); err != nil {
		return nil, err
	}
	return up, nil
}

func (h *Hub) updateRunner(runnerID string, values RunnerUpdates, also func(ctx context.Context, tx Executor) ([]events.Event, error)) (bool, error) {
	ctx := context.Background()
	var updated *RunnerRecord
	err := h.options.Store.WithTx(ctx, nil, func(tx Executor) error {
		var txErr error
		updated, txErr = h.applyRunnerUpdate(ctx, tx, runnerID, values, also)
		return txErr
	})
	if err != nil {
		return false, err
	}
	return updated != nil, nil
}

func (h *Hub) syncAccounts(ctx context.Context, tx Executor, runner *RunnerRecord, tools []*domainv1.RunnerTool, canAuthorize bool) ([]*domainv1.ProviderAccount, error) {
	if tools == nil {
		return nil, nil
	}
	accounts, err := h.options.Store.ListLocalCliAccounts(ctx, tx, runner.Runner.Id, true)
	if err != nil {
		return nil, err
	}
	existing := make(map[string]*AccountRecord)
	for _, a := range accounts {
		if a.Tool != nil {
			existing[*a.Tool] = a
		}
	}
	// An inventory is a replacement. A missing CLI or authorization capability
	// immediately invalidates its last eligibility, including on reconnect.
	var changed []*domainv1.ProviderAccount
	for _, tool := range accountInventory(tools, existing, canAuthorize) {
		next, err := h.syncOneLocalCli(ctx, tx, runner, tool, existing)
		if err != nil {
			return nil, err
		}
		if next != nil {
			changed = append(changed, next)
		}
	}
	return changed, nil
}

func accountInventory(tools []*domainv1.RunnerTool, existing map[string]*AccountRecord, canAuthorize bool) []*domainv1.RunnerTool {
	var inventory []*domainv1.RunnerTool
	seen := make(map[string]bool)
	if canAuthorize {
		for _, tool := range tools {
			seen[tool.Name] = true
			inventory = append(inventory, tool)
		}
	}
	for name := range existing {
		if !seen[name] {
			inventory = append(inventory, &domainv1.RunnerTool{Name: name, Status: "missing"})
		}
	}
	return inventory
}

func (h *Hub) syncOneLocalCli(ctx context.Context, tx Executor, runner *RunnerRecord, tool *domainv1.RunnerTool, existing map[string]*AccountRecord) (*domainv1.ProviderAccount, error) {
	provider, ok := LocalCliProviders[tool.Name]
	if !ok {
		return nil, nil
	}
	label := fmt.Sprintf("local:%s@%s", tool.Name, runner.Runner.Name)
	account := existing[tool.Name]
	if account == nil {
		if tool.Status != "signed_in" || !tool.GetSignedIn() {
			return nil, nil
		}
		return h.options.Store.InsertLocalCliAccount(ctx, tx, runner.Runner.Id, tool.Name, provider, label)
	}
	if account.Account.State == "disabled" {
		return nil, nil
	}
	signedIn := tool.Status == "signed_in" && tool.GetSignedIn()
	state := account.Account.State
	if signedIn {
		if account.Account.State == "error" {
			state = "active"
		}
	} else if account.Account.State == "active" || account.Account.State == "cooling" || account.Account.State == "exhausted" {
		state = "error"
	}
	if state == account.Account.State && label == account.Account.Label {
		return nil, nil
	}
	return h.options.Store.UpdateAccount(ctx, tx, account.Account.Id, &state, &label)
}

const offlineWriteTimeout = 5 * time.Second

// publishOffline keeps a failed state transition for the next sweep. The row and its event
// still commit together, and a new connection supersedes a pending disconnect.
func (h *Hub) publishOffline(ctx context.Context, runnerID string) {
	if err := h.markOffline(ctx, runnerID); err == nil {
		return
	}
	h.mu.Lock()
	if !h.stopped && h.connections[runnerID] == nil {
		h.offlinePending[runnerID] = struct{}{}
	}
	h.mu.Unlock()
}

func (h *Hub) markOffline(ctx context.Context, runnerID string) error {
	return h.options.Store.WithTx(ctx, nil, func(tx Executor) error {
		current, err := h.options.Store.Find(ctx, tx, runnerID, true)
		if err != nil || current == nil || current.Runner.State == "offline" {
			return err
		}
		h.mu.Lock()
		_, isConn := h.connections[runnerID]
		h.mu.Unlock()
		if isConn {
			return nil
		}

		offline := "offline"
		updated, err := h.options.Store.Update(ctx, tx, runnerID, RunnerUpdates{State: &offline})
		if err != nil || updated == nil {
			return err
		}
		if h.options.EventLog != nil {
			_, err = h.options.EventLog.Append(ctx, tx, events.Event{Type: runnerUpdatedEvent, Payload: ToRunner(updated)})
			return err
		}
		return nil
	})
}

// Revoked cuts an active runner connection off immediately.
func (h *Hub) Revoked(runnerID string) {
	h.mu.Lock()
	conn := h.connections[runnerID]
	delete(h.connections, runnerID)
	delete(h.offlinePending, runnerID)
	h.mu.Unlock()

	if conn == nil {
		return
	}
	conn.failPending()
	_ = conn.socket.Close(CloseUnauthorized, "runner revoked")
	time.AfterFunc(time.Second, func() {
		_ = conn.socket.Terminate()
	})
}

func (h *Hub) connected(runnerID string) (*Connection, error) {
	h.mu.Lock()
	conn := h.connections[runnerID]
	h.mu.Unlock()

	if conn == nil || !conn.isHelloed() {
		return nil, &RunnerUnavailableError{RunnerID: runnerID}
	}
	return conn, nil
}

func (h *Hub) runConnection(ctx context.Context, runID string) (*Connection, error) {
	owner, err := h.options.Store.RunOwner(ctx, nil, runID)
	if err != nil {
		return nil, err
	}
	if owner == "" {
		return nil, &RunOwnershipError{RunID: runID, Message: fmt.Sprintf("Run %s was never started", runID)}
	}
	return h.connected(owner)
}

// StartRun dispatches a run to the specified runner and waits until it has started.
func (h *Hub) StartRun(ctx context.Context, runnerID string, spec *RunSpec) error {
	if _, err := h.connected(runnerID); err != nil {
		return err
	}
	assigned, err := h.options.Store.AssignRun(ctx, nil, spec.RunID, runnerID, spec.Adapter)
	if err != nil {
		return err
	}
	if !assigned {
		return &RunOwnershipError{RunID: spec.RunID, Message: fmt.Sprintf("Run %s belongs to another runner", spec.RunID)}
	}
	started, err := h.options.Store.RunStarted(ctx, nil, spec.RunID)
	if err != nil {
		return err
	}
	if started {
		return nil
	}

	conn, err := h.connected(runnerID)
	if err != nil {
		return err
	}

	err = conn.command(ctx, h.options.CommandTimeout, func(cmdID string) any {
		return map[string]any{
			"kind":      "run.start",
			"commandId": cmdID,
			"spec":      spec,
		}
	})
	if err != nil {
		var cmdFailed *RunnerCommandFailedError
		if errors.As(err, &cmdFailed) {
			_ = h.options.Store.ReleaseRun(ctx, spec.RunID, runnerID)
		}
		return err
	}
	return nil
}

// SendToRun delivers an instruction to a running agent.
func (h *Hub) SendToRun(ctx context.Context, runID string, message string) error {
	conn, err := h.runConnection(ctx, runID)
	if err != nil {
		return err
	}
	return conn.command(ctx, h.options.CommandTimeout, func(cmdID string) any {
		return map[string]any{
			"kind":      "run.send",
			"commandId": cmdID,
			"runId":     runID,
			"message":   message,
		}
	})
}

// PauseRun pauses an in-progress run.
func (h *Hub) PauseRun(ctx context.Context, runID string) error {
	conn, err := h.runConnection(ctx, runID)
	if err != nil {
		return err
	}
	return conn.command(ctx, h.options.CommandTimeout, func(cmdID string) any {
		return map[string]any{
			"kind":      "run.pause",
			"commandId": cmdID,
			"runId":     runID,
		}
	})
}

// StopRun stops an in-progress run.
func (h *Hub) StopRun(ctx context.Context, runID string) error {
	conn, err := h.runConnection(ctx, runID)
	if err != nil {
		return err
	}
	return conn.command(ctx, h.options.CommandTimeout, func(cmdID string) any {
		return map[string]any{
			"kind":      "run.stop",
			"commandId": cmdID,
			"runId":     runID,
		}
	})
}

// RequestScan asks the runner to scan its tools again.
func (h *Hub) RequestScan(ctx context.Context, runnerID string) error {
	conn, err := h.connected(runnerID)
	if err != nil {
		return err
	}
	return conn.command(ctx, h.options.CommandTimeout, func(cmdID string) any {
		return map[string]any{
			"kind":      "scan.request",
			"commandId": cmdID,
		}
	})
}

func (h *Hub) runSweeper() {
	ticker := time.NewTicker(h.options.SweepInterval)
	defer ticker.Stop()

	for {
		select {
		case <-h.sweeperStop:
			return
		case <-ticker.C:
			h.sweep(time.Now())
		}
	}
}

func (h *Hub) sweep(now time.Time) {
	cutoff := now.Add(-h.options.OfflineAfter)
	h.mu.Lock()
	var toDrop []Socket
	for _, conn := range h.connections {
		if conn.getLastSeen().Before(cutoff) {
			toDrop = append(toDrop, conn.socket)
		}
	}
	pending := make([]string, 0, len(h.offlinePending))
	for id := range h.offlinePending {
		pending = append(pending, id)
	}
	clear(h.offlinePending)
	h.mu.Unlock()

	for _, s := range toDrop {
		_ = s.Terminate()
	}
	if len(pending) == 0 {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), offlineWriteTimeout)
	defer cancel()
	for _, id := range pending {
		h.publishOffline(ctx, id)
	}
}

// AcceptWebsocket wraps a websocket.Conn into a Socket and passes it to Accept.
func (h *Hub) AcceptWebsocket(ws *websocket.Conn, address string) {
	sock := &wsSocket{conn: ws}
	h.Accept(sock, address)
}

type wsSocket struct {
	conn *websocket.Conn
}

func (s *wsSocket) Send(msg []byte) error {
	return websocket.Message.Send(s.conn, string(msg))
}

func (s *wsSocket) Receive() ([]byte, bool, error) {
	var data []byte
	s.conn.MaxPayloadBytes = RunnerFrameMaxBytes
	err := websocket.Message.Receive(s.conn, &data)
	if err != nil {
		if errors.Is(err, websocket.ErrFrameTooLarge) {
			_ = s.conn.WriteClose(CloseFrameTooLarge)
			_ = s.conn.Close()
			return nil, false, err
		}
		return nil, false, err
	}
	isBinary := s.conn.PayloadType == websocket.BinaryFrame
	return data, isBinary, nil
}

func (s *wsSocket) Close(code int, reason string) error {
	_ = s.conn.WriteClose(code)
	return s.conn.Close()
}

func (s *wsSocket) Terminate() error {
	return s.conn.Close()
}

func (s *wsSocket) RemoteAddr() string {
	return s.conn.RemoteAddr().String()
}
