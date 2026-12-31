package connection

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"golang.org/x/net/websocket"
	"google.golang.org/protobuf/types/known/structpb"

	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/runner/channel"
	"node/internal/runner/identity"
	"node/internal/runner/outbox"
)

const redacted = "[redacted]"

// fakeServer stands in for the server: it sends the challenge, welcomes any answer, then lets
// the test script what comes next.
type fakeServer struct {
	t         *testing.T
	URL       string
	runnerID  string
	heartbeat int

	mu       sync.Mutex
	received []map[string]any
	sockets  []*websocket.Conn
	// onMessage is called for every message the runner sends, on that socket.
	onMessage func(ws *websocket.Conn, message map[string]any)
	connects  atomic.Int32
}

func newFakeServer(t *testing.T) *fakeServer {
	t.Helper()
	f := &fakeServer{t: t, runnerID: uuid.NewString(), heartbeat: 15}
	server := httptest.NewServer(websocket.Server{
		Handshake: func(*websocket.Config, *http.Request) error { return nil },
		Handler:   f.serve,
	})
	t.Cleanup(server.Close)
	f.URL = server.URL
	return f
}

func (f *fakeServer) serve(ws *websocket.Conn) {
	f.connects.Add(1)
	f.mu.Lock()
	f.sockets = append(f.sockets, ws)
	f.mu.Unlock()
	f.send(ws, map[string]any{"kind": "challenge", "nonce": strings.Repeat("n", 43)})
	for {
		var text string
		if err := websocket.Message.Receive(ws, &text); err != nil {
			return
		}
		var message map[string]any
		if err := json.Unmarshal([]byte(text), &message); err != nil {
			f.t.Errorf("the runner sent %q: %v", text, err)
			return
		}
		f.mu.Lock()
		f.received = append(f.received, message)
		f.mu.Unlock()
		if message["kind"] == "auth" {
			f.send(ws, map[string]any{"kind": "welcome", "runnerId": f.runnerID, "heartbeatSeconds": f.heartbeat})
		}
		if f.onMessage != nil {
			f.onMessage(ws, message)
		}
	}
}

func (f *fakeServer) send(ws *websocket.Conn, message any) {
	if err := websocket.JSON.Send(ws, message); err != nil {
		f.t.Logf("the fake server could not send: %v", err)
	}
}

func (f *fakeServer) messages(kind string) []map[string]any {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []map[string]any
	for _, m := range f.received {
		if m["kind"] == kind {
			out = append(out, m)
		}
	}
	return out
}

func (f *fakeServer) kinds() []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	out := make([]string, len(f.received))
	for i, m := range f.received {
		out[i], _ = m["kind"].(string)
	}
	return out
}

// handlers is a scripted Handlers.
type handlers struct {
	active  []string
	hello   func() (*channel.HelloMessage, error)
	command func(Command) (*channel.RunnerCommandError, error)
	refused func(runID string) error
	scan    func() (*channel.ScanMessage, error)
}

func (h handlers) Hello(context.Context) (*channel.HelloMessage, error) {
	if h.hello != nil {
		return h.hello()
	}
	return &channel.HelloMessage{Name: "MacBook", OS: "macos", HomeFolder: "/tmp/Home", MaxConcurrency: 1, RunnerVersion: "0.0.0"}, nil
}

func (h handlers) ActiveRuns() []string { return h.active }

func (h handlers) Dispatch(_ context.Context, c Command) channel.PendingCommand {
	return func() (*channel.RunnerCommandError, error) {
		if h.command != nil {
			return h.command(c)
		}
		return nil, nil
	}
}

func (h handlers) Scan(context.Context) (*channel.ScanMessage, error) {
	if h.scan != nil {
		return h.scan()
	}
	return &channel.ScanMessage{}, nil
}

func (h handlers) Refused(_ context.Context, runID string) error {
	if h.refused != nil {
		return h.refused(runID)
	}
	return nil
}

type rig struct {
	server *fakeServer
	conn   *Connection
	outbox *outbox.Outbox
	key    identity.KeyPair
	id     string
	states chan State
}

func newRig(t *testing.T, server *fakeServer, h handlers, mutate func(*Options)) *rig {
	t.Helper()
	box, err := outbox.Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = box.Release() })
	key, err := identity.NewKeyPair()
	if err != nil {
		t.Fatal(err)
	}
	r := &rig{server: server, outbox: box, key: key, id: server.runnerID, states: make(chan State, 64)}
	opts := Options{
		ServerURL:  server.URL,
		RunnerID:   r.id,
		Private:    key.Private,
		Outbox:     box,
		Handlers:   h,
		Logger:     slog.New(slog.DiscardHandler),
		MinBackoff: 10 * time.Millisecond,
		MaxBackoff: 40 * time.Millisecond,
		OnState:    func(s State) { r.states <- s },
	}
	if mutate != nil {
		mutate(&opts)
	}
	r.conn = New(opts)
	return r
}

func (r *rig) start(t *testing.T) {
	t.Helper()
	r.conn.Start()
	t.Cleanup(r.conn.Stop)
}

func eventually(t *testing.T, what string, condition func() bool) {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		if condition() {
			return
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for %s", what)
}

func activity(runID string, seq int64, summary string) *domainv1.RunEvent {
	payload, err := structpb.NewStruct(map[string]any{"summary": summary})
	if err != nil {
		panic(err)
	}
	return &domainv1.RunEvent{RunId: runID, Seq: float64(seq), At: time.Now().UTC().Format(time.RFC3339), Type: "activity", Payload: payload}
}

func TestR2RedactsSecretValuesFromEverythingItSendsCommandResultsIncluded(t *testing.T) {
	leaked := "provider-token-leaky-0001"
	server := newFakeServer(t)
	runID := uuid.NewString()
	server.onMessage = func(ws *websocket.Conn, m map[string]any) {
		if m["kind"] == "hello" {
			server.send(ws, map[string]any{"kind": "run.send", "commandId": uuid.NewString(), "runId": runID, "message": "Use the 30-day window"})
		}
	}
	r := newRig(t, server, handlers{
		// The adapter failed with the provider key in its error text.
		command: func(Command) (*channel.RunnerCommandError, error) {
			return &channel.RunnerCommandError{Code: "adapter_failed", Message: "401 for key " + leaked}, nil
		},
	}, func(o *Options) { o.Redact = func(s string) string { return strings.ReplaceAll(s, leaked, redacted) } })
	r.start(t)

	eventually(t, "a command result", func() bool { return len(server.messages("command.result")) > 0 })
	all, _ := json.Marshal(server.received)
	if strings.Contains(string(all), leaked) {
		t.Fatalf("the runner sent the secret: %s", all)
	}
	result := server.messages("command.result")[0]
	detail, _ := result["error"].(map[string]any)
	if detail["message"] != "401 for key "+redacted {
		t.Errorf("error = %v", detail)
	}
}

func TestR11ItsLogNeverHoldsASecretFromAFailedCommand(t *testing.T) {
	leaked := "provider-token-logged-0002"
	server := newFakeServer(t)
	server.onMessage = func(ws *websocket.Conn, m map[string]any) {
		if m["kind"] == "hello" {
			server.send(ws, map[string]any{"kind": "run.stop", "commandId": uuid.NewString(), "runId": uuid.NewString()})
		}
	}
	var log syncBuffer
	r := newRig(t, server, handlers{
		command: func(Command) (*channel.RunnerCommandError, error) {
			return nil, fmt.Errorf("provider said no to %s", leaked)
		},
	}, func(o *Options) {
		o.Redact = func(s string) string { return strings.ReplaceAll(s, leaked, redacted) }
		o.Logger = slog.New(slog.NewJSONHandler(&log, &slog.HandlerOptions{Level: slog.LevelDebug}))
	})
	r.start(t)

	eventually(t, "a command result", func() bool { return len(server.messages("command.result")) > 0 })
	if !strings.Contains(log.String(), "a server command failed") {
		t.Errorf("the failure was not logged: %s", log.String())
	}
	if strings.Contains(log.String(), leaked) {
		t.Fatalf("the log holds the secret: %s", log.String())
	}
	// A failed command is answered with the runner's own failure code.
	result := server.messages("command.result")[0]
	if detail, _ := result["error"].(map[string]any); detail["code"] != "runner_failed" {
		t.Errorf("error = %v", result["error"])
	}
}

type syncBuffer struct {
	mu sync.Mutex
	b  bytes.Buffer
}

func (s *syncBuffer) Write(p []byte) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.b.Write(p)
}

func (s *syncBuffer) String() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.b.String()
}

func TestItAnswersTheChallengeWithASignatureOnlyThisRunnerCanMake(t *testing.T) {
	server := newFakeServer(t)
	r := newRig(t, server, handlers{}, nil)
	r.start(t)

	eventually(t, "hello", func() bool { return len(server.messages("hello")) > 0 })
	auth := server.messages("auth")[0]
	if auth["runnerId"] != r.id {
		t.Errorf("runnerId = %v", auth["runnerId"])
	}
	signature, err := base64.RawURLEncoding.DecodeString(auth["signature"].(string))
	if err != nil || len(auth["signature"].(string)) != 86 {
		t.Fatalf("signature %v: %v", auth["signature"], err)
	}
	text := channel.RunnerConnectMessage(r.id, strings.Repeat("n", 43))
	if !ed25519.Verify(r.key.Private.Public().(ed25519.PublicKey), []byte(text), signature) {
		t.Error("the signature does not verify over the connect message")
	}
	if kinds := server.kinds(); kinds[0] != "auth" || kinds[1] != "hello" {
		t.Errorf("order of messages = %v", kinds)
	}
}

func TestHelloListsAreEmptyArraysNeverNull(t *testing.T) {
	server := newFakeServer(t)
	r := newRig(t, server, handlers{}, nil)
	r.start(t)
	eventually(t, "hello", func() bool { return len(server.messages("hello")) > 0 })
	hello := server.messages("hello")[0]
	for _, field := range []string{"tools", "adapters", "activeRuns"} {
		if list, ok := hello[field].([]any); !ok || len(list) != 0 {
			t.Errorf("%s = %#v, want []", field, hello[field])
		}
	}
}

func TestStateGoesFromConnectingToOnlineToStopped(t *testing.T) {
	server := newFakeServer(t)
	r := newRig(t, server, handlers{}, nil)
	r.start(t)
	expect := func(want State) {
		t.Helper()
		select {
		case got := <-r.states:
			if got != want {
				t.Fatalf("state = %s, want %s", got, want)
			}
		case <-time.After(10 * time.Second):
			t.Fatalf("no state change to %s", want)
		}
	}
	expect(StateConnecting)
	expect(StateOnline)
	r.conn.Stop()
	expect(StateStopped)
	if r.conn.State() != StateStopped {
		t.Errorf("State() = %s", r.conn.State())
	}
}

func TestDurableEventsAreSentInBatchesAndDroppedWhenTheServerAcksThem(t *testing.T) {
	server := newFakeServer(t)
	runID := uuid.NewString()
	server.onMessage = func(ws *websocket.Conn, m map[string]any) {
		if m["kind"] != "run.events" {
			return
		}
		events := m["events"].([]any)
		last := events[len(events)-1].(map[string]any)["seq"]
		server.send(ws, map[string]any{"kind": "run.ack", "runId": m["runId"], "seq": last})
	}
	r := newRig(t, server, handlers{}, nil)
	run, err := r.outbox.Create(runID, "project")
	if err != nil {
		t.Fatal(err)
	}
	const total = 250
	for seq := int64(0); seq < total; seq++ {
		if err := run.Append(activity(runID, seq, fmt.Sprintf("step %d", seq))); err != nil {
			t.Fatal(err)
		}
	}
	r.start(t)

	eventually(t, "every event acked", func() bool { return run.Acked() == total-1 })
	for _, m := range server.messages("run.events") {
		if n := len(m["events"].([]any)); n < 1 || n > channel.RunEventBatchMax {
			t.Errorf("a batch of %d events", n)
		}
	}
	if len(server.messages("run.events")) != 3 {
		t.Errorf("batches = %d, want 3 (100, 100, 50)", len(server.messages("run.events")))
	}
	// Closed and fully acked: the run leaves the outbox.
	if err := run.Close(); err != nil {
		t.Fatal(err)
	}
	r.conn.flush()
	eventually(t, "the run to leave the outbox", func() bool { return r.outbox.Get(runID) == nil })
}

func TestOneBatchPerRunIsInFlightUntilItsAck(t *testing.T) {
	server := newFakeServer(t)
	runID := uuid.NewString()
	r := newRig(t, server, handlers{}, nil)
	run, _ := r.outbox.Create(runID, "project")
	for seq := int64(0); seq < 150; seq++ {
		if err := run.Append(activity(runID, seq, "x")); err != nil {
			t.Fatal(err)
		}
	}
	r.start(t)
	eventually(t, "the first batch", func() bool { return len(server.messages("run.events")) == 1 })
	// More events arrive while the first batch waits for its ack: nothing more is sent.
	if err := run.Append(activity(runID, 150, "late")); err != nil {
		t.Fatal(err)
	}
	time.Sleep(200 * time.Millisecond)
	if n := len(server.messages("run.events")); n != 1 {
		t.Fatalf("%d batches on the wire before the ack", n)
	}
}

func TestItReconnectsAndReplaysWhatWasNotAcked(t *testing.T) {
	server := newFakeServer(t)
	runID := uuid.NewString()
	var drop atomic.Bool
	drop.Store(true)
	server.onMessage = func(ws *websocket.Conn, m map[string]any) {
		if m["kind"] != "run.events" {
			return
		}
		if drop.CompareAndSwap(true, false) {
			_ = ws.Close() // the server dies before it acks
			return
		}
		events := m["events"].([]any)
		server.send(ws, map[string]any{"kind": "run.ack", "runId": m["runId"], "seq": events[len(events)-1].(map[string]any)["seq"]})
	}
	r := newRig(t, server, handlers{}, nil)
	run, _ := r.outbox.Create(runID, "project")
	for seq := int64(0); seq < 3; seq++ {
		if err := run.Append(activity(runID, seq, "x")); err != nil {
			t.Fatal(err)
		}
	}
	r.start(t)

	eventually(t, "the events acked after a reconnect", func() bool { return run.Acked() == 2 })
	if n := server.connects.Load(); n < 2 {
		t.Errorf("connections = %d, want a reconnect", n)
	}
	batches := server.messages("run.events")
	if len(batches) < 2 || len(batches[0]["events"].([]any)) != 3 || len(batches[1]["events"].([]any)) != 3 {
		t.Errorf("the whole backlog was not sent again: %v", batches)
	}
}

func TestEventsAppendedWhileOnlineAreSentWithoutWaiting(t *testing.T) {
	server := newFakeServer(t)
	runID := uuid.NewString()
	r := newRig(t, server, handlers{}, nil)
	run, _ := r.outbox.Create(runID, "project")
	r.start(t)
	eventually(t, "online", func() bool { return r.conn.State() == StateOnline })
	if err := run.Append(activity(runID, 0, "now")); err != nil {
		t.Fatal(err)
	}
	eventually(t, "the event on the wire", func() bool { return len(server.messages("run.events")) == 1 })
}

func TestAnUnauthorisedCloseIsLoggedAndRetried(t *testing.T) {
	server := newFakeServer(t)
	var log syncBuffer
	// The server refuses every runner: it closes with 4401 right after the auth.
	var refuse atomic.Bool
	refuse.Store(true)
	server.onMessage = func(ws *websocket.Conn, m map[string]any) {
		if m["kind"] == "auth" && refuse.Load() {
			_ = ws.WriteClose(channel.CloseUnauthorized)
		}
	}
	r := newRig(t, server, handlers{}, func(o *Options) {
		o.Logger = slog.New(slog.NewJSONHandler(&log, nil))
	})
	r.start(t)
	eventually(t, "a retry", func() bool { return server.connects.Load() >= 3 })
	refuse.Store(false)
	if !strings.Contains(log.String(), "may be revoked") {
		t.Errorf("the refusal was not explained: %s", log.String())
	}
}

func TestRefusedRunsAreStoppedAndTheirOutboxDropped(t *testing.T) {
	server := newFakeServer(t)
	runID := uuid.NewString()
	server.onMessage = func(ws *websocket.Conn, m map[string]any) {
		if m["kind"] == "run.events" {
			server.send(ws, map[string]any{"kind": "run.refused", "runId": runID})
		}
	}
	refused := make(chan string, 1)
	r := newRig(t, server, handlers{refused: func(id string) error { refused <- id; return nil }}, nil)
	run, _ := r.outbox.Create(runID, "project")
	if err := run.Append(activity(runID, 0, "x")); err != nil {
		t.Fatal(err)
	}
	r.start(t)
	select {
	case id := <-refused:
		if id != runID {
			t.Errorf("refused %s", id)
		}
	case <-time.After(10 * time.Second):
		t.Fatal("the run was not handed back to be stopped")
	}
	eventually(t, "the outbox to be dropped, with its tombstone", func() bool {
		return r.outbox.Get(runID) == nil && r.outbox.Ended(runID)
	})
}

func TestAScanRequestIsAnsweredWithAScanThenAResult(t *testing.T) {
	server := newFakeServer(t)
	commandID := uuid.NewString()
	server.onMessage = func(ws *websocket.Conn, m map[string]any) {
		if m["kind"] == "hello" {
			server.send(ws, map[string]any{"kind": "scan.request", "commandId": commandID})
		}
	}
	r := newRig(t, server, handlers{}, nil)
	r.start(t)
	eventually(t, "a result", func() bool { return len(server.messages("command.result")) > 0 })
	kinds := server.kinds()
	if kinds[len(kinds)-2] != "scan" || kinds[len(kinds)-1] != "command.result" {
		t.Errorf("order = %v", kinds)
	}
	scan := server.messages("scan")[0]
	if list, ok := scan["tools"].([]any); !ok || len(list) != 0 {
		t.Errorf("tools = %#v", scan["tools"])
	}
	if result := server.messages("command.result")[0]; result["commandId"] != commandID || result["error"] != nil {
		t.Errorf("result = %v", result)
	}
}

func TestCommandsReachTheHandlerWithTheirFields(t *testing.T) {
	server := newFakeServer(t)
	runID, startID := uuid.NewString(), uuid.NewString()
	server.onMessage = func(ws *websocket.Conn, m map[string]any) {
		if m["kind"] == "hello" {
			server.send(ws, map[string]any{"kind": "run.start", "commandId": startID, "spec": map[string]any{
				"runId": runID, "adapter": "claude-code", "providerAccountId": uuid.NewString(),
				"workspace": "acme", "project": "web", "taskKey": "DIW-12", "slug": "fix-it",
				"baseBranch": "main", "prompt": "do it", "secrets": []any{}, "folder": nil,
			}})
		}
	}
	got := make(chan Command, 1)
	r := newRig(t, server, handlers{command: func(c Command) (*channel.RunnerCommandError, error) { got <- c; return nil, nil }}, nil)
	r.start(t)
	select {
	case c := <-got:
		if c.Kind != KindRunStart || c.CommandID != startID || c.Spec == nil || c.Spec.RunID != runID || c.Spec.Prompt != "do it" {
			t.Errorf("command = %+v", c)
		}
	case <-time.After(10 * time.Second):
		t.Fatal("no command")
	}
}

func TestAMalformedServerMessageDropsTheConnectionAndItComesBack(t *testing.T) {
	server := newFakeServer(t)
	var sent atomic.Bool
	server.onMessage = func(ws *websocket.Conn, m map[string]any) {
		if m["kind"] == "hello" && sent.CompareAndSwap(false, true) {
			server.send(ws, map[string]any{"kind": "run.ack", "runId": "not-a-uuid", "seq": 1})
		}
	}
	r := newRig(t, server, handlers{}, nil)
	r.start(t)
	eventually(t, "a second connection", func() bool { return server.connects.Load() >= 2 })
}

func TestAHelloThatFailsDropsTheConnection(t *testing.T) {
	server := newFakeServer(t)
	var calls atomic.Int32
	r := newRig(t, server, handlers{hello: func() (*channel.HelloMessage, error) {
		calls.Add(1)
		return nil, errors.New("no scan yet")
	}}, nil)
	r.start(t)
	eventually(t, "a retry", func() bool { return calls.Load() >= 2 })
	if len(server.messages("hello")) != 0 {
		t.Error("a hello was sent although the handler failed")
	}
}

func TestAServerThatGoesSilentIsDroppedAfterThreeHeartbeats(t *testing.T) {
	server := newFakeServer(t)
	server.heartbeat = 1
	r := newRig(t, server, handlers{}, nil)
	r.start(t)
	eventually(t, "a reconnect after the silence", func() bool { return server.connects.Load() >= 2 })
	if n := len(server.messages("heartbeat")); n < 2 {
		t.Errorf("heartbeats sent = %d", n)
	}
}

func TestHeartbeatsCarryTheRunsGoingOn(t *testing.T) {
	server := newFakeServer(t)
	server.heartbeat = 1
	runID := uuid.NewString()
	r := newRig(t, server, handlers{active: []string{runID}}, nil)
	r.start(t)
	eventually(t, "a heartbeat", func() bool { return len(server.messages("heartbeat")) > 0 })
	list, _ := server.messages("heartbeat")[0]["activeRuns"].([]any)
	if len(list) != 1 || list[0] != runID {
		t.Errorf("activeRuns = %v", list)
	}
}

func TestStopReturnsPromptlyAndNothingReconnects(t *testing.T) {
	server := newFakeServer(t)
	r := newRig(t, server, handlers{}, nil)
	r.start(t)
	eventually(t, "online", func() bool { return r.conn.State() == StateOnline })
	done := make(chan struct{})
	go func() { r.conn.Stop(); close(done) }()
	select {
	case <-done:
	case <-time.After(5 * time.Second):
		t.Fatal("Stop did not return")
	}
	before := server.connects.Load()
	time.Sleep(150 * time.Millisecond)
	if server.connects.Load() != before {
		t.Error("the runner reconnected after Stop")
	}
}

// Complete a real handshake immediately before shutdown cancels the dial loop.
// Taking a session snapshot before cancellation misses this socket entirely.
func TestStopClosesASessionAttachedAtCancellation(t *testing.T) {
	c := newRig(t, newFakeServer(t), handlers{}, nil).conn
	cancel := c.cancel
	t.Cleanup(func() {
		c.cancel = cancel
		c.Stop()
	})
	c.cancel = func() {
		c.Start()
		eventually(t, "the last session to attach", func() bool { return c.State() == StateOnline })
		cancel()
	}
	c.Stop()
	select {
	case <-c.done:
		if c.current() != nil {
			t.Fatal("stopped runner still has an attached session")
		}
	default:
		t.Fatal("Stop missed the socket that connected at cancellation")
	}
}

func TestStopBeforeStartDoesNotBlock(t *testing.T) {
	server := newFakeServer(t)
	r := newRig(t, server, handlers{}, nil)
	r.conn.Stop()
	r.conn.Start() // a stopped connection stays stopped
	time.Sleep(50 * time.Millisecond)
	if server.connects.Load() != 0 {
		t.Error("a stopped connection connected")
	}
}

func TestAServerThatIsNotThereIsRetriedWithBackoff(t *testing.T) {
	server := httptest.NewServer(http.NotFoundHandler())
	address := server.URL
	server.Close()
	box, err := outbox.Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = box.Release() }()
	key, _ := identity.NewKeyPair()
	var states []State
	var mu sync.Mutex
	c := New(Options{
		ServerURL: address, RunnerID: uuid.NewString(), Private: key.Private, Outbox: box, Handlers: handlers{},
		MinBackoff: 5 * time.Millisecond, MaxBackoff: 10 * time.Millisecond,
		OnState: func(s State) { mu.Lock(); states = append(states, s); mu.Unlock() },
	})
	c.Start()
	eventually(t, "several attempts", func() bool { mu.Lock(); defer mu.Unlock(); return len(states) >= 6 })
	c.Stop()
	mu.Lock()
	defer mu.Unlock()
	if states[0] != StateConnecting || states[1] != StateOffline || states[2] != StateConnecting {
		t.Errorf("states = %v", states)
	}
}

func TestBackoffDoublesToTheMaximumWithJitterInTheUpperHalf(t *testing.T) {
	c := &Connection{opts: Options{MinBackoff: 500 * time.Millisecond, MaxBackoff: 30 * time.Second}}
	for attempt, base := range []time.Duration{500 * time.Millisecond, time.Second, 2 * time.Second, 4 * time.Second, 8 * time.Second, 16 * time.Second, 30 * time.Second, 30 * time.Second} {
		for range 50 {
			if d := c.backoff(attempt); d < base/2 || d > base {
				t.Fatalf("attempt %d: %v outside [%v, %v]", attempt, d, base/2, base)
			}
		}
	}
	if d := c.backoff(1000); d < 15*time.Second || d > 30*time.Second {
		t.Errorf("a huge attempt gave %v", d)
	}
}

func TestEncodeKeepsNumbersAndRedactsOnlyStrings(t *testing.T) {
	c := &Connection{opts: Options{Redact: func(s string) string { return strings.ReplaceAll(s, "hunter22", redacted) }}}
	out, err := c.encode(map[string]any{"n": json.Number("12345678901234567890"), "s": "pw hunter22 <&>", "l": []any{"hunter22", 1.5, nil, true}})
	if err != nil {
		t.Fatal(err)
	}
	got := string(out)
	for _, want := range []string{`"n":12345678901234567890`, `"s":"pw [redacted] <&>"`, `["[redacted]",1.5,null,true]`} {
		if !strings.Contains(got, want) {
			t.Errorf("encoded %s lacks %s", got, want)
		}
	}
	if strings.HasSuffix(got, "\n") {
		t.Error("the frame ends with a newline")
	}
}

func TestTheServerURLMayEndWithASlash(t *testing.T) {
	if got := trimmed("http://host:1/"); got != "http://host:1" {
		t.Error(got)
	}
	if _, err := url.Parse(trimmed("https://h/") + ChannelPath); err != nil {
		t.Error(err)
	}
}

func TestAckCannotDiscardAnUnsentBatch(t *testing.T) {
	server := newFakeServer(t)
	id := uuid.NewString()
	server.onMessage = func(ws *websocket.Conn, m map[string]any) {
		if m["kind"] == "run.events" && server.connects.Load() == 1 {
			server.send(ws, map[string]any{"kind": "run.ack", "runId": id, "seq": channel.RunEventBatchMax})
		}
	}
	r := newRig(t, server, handlers{}, nil)
	run, err := r.outbox.Create(id, "project")
	if err != nil {
		t.Fatal(err)
	}
	for seq := int64(0); seq <= channel.RunEventBatchMax; seq++ {
		if err := run.Append(activity(id, seq, "step")); err != nil {
			t.Fatal(err)
		}
	}
	r.start(t)
	eventually(t, "the first batch replayed on reconnect", func() bool { return len(server.messages("run.events")) >= 2 })
	if run.Acked() != -1 || len(run.Pending(200)) != channel.RunEventBatchMax+1 {
		t.Fatal("an ack for an unsent batch discarded run events")
	}
}
