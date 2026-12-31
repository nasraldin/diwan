package channel

import (
	"context"
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"node/internal/events"
	domainv1 "node/internal/gen/app/domain/v1"
)

type mockSocket struct {
	toServer   chan []byte
	toClient   chan []byte
	closeCode  chan int
	closed     chan struct{}
	remoteAddr string
	closeOnce  sync.Once
}

func newMockSocket(remoteAddr string) (*mockSocket, *mockClient) {
	s := &mockSocket{
		toServer:   make(chan []byte, 100),
		toClient:   make(chan []byte, 100),
		closeCode:  make(chan int, 1),
		closed:     make(chan struct{}),
		remoteAddr: remoteAddr,
	}
	c := &mockClient{
		socket:   s,
		messages: make([]map[string]any, 0),
	}
	return s, c
}

func (s *mockSocket) Send(msg []byte) error {
	select {
	case <-s.closed:
		return errors.New("socket closed")
	default:
	}
	cp := make([]byte, len(msg))
	copy(cp, msg)
	select {
	case s.toClient <- cp:
		return nil
	case <-s.closed:
		return errors.New("socket closed")
	}
}

func (s *mockSocket) Receive() ([]byte, bool, error) {
	select {
	case msg, ok := <-s.toServer:
		if !ok {
			return nil, false, errors.New("socket closed")
		}
		return msg, false, nil
	case <-s.closed:
		return nil, false, errors.New("socket closed")
	}
}

func (s *mockSocket) Close(code int, reason string) error {
	s.closeOnce.Do(func() {
		select {
		case s.closeCode <- code:
		default:
		}
		close(s.closed)
	})
	return nil
}

func (s *mockSocket) Terminate() error {
	s.closeOnce.Do(func() {
		select {
		case s.closeCode <- CloseNormal:
		default:
		}
		close(s.closed)
	})
	return nil
}

func (s *mockSocket) RemoteAddr() string {
	return s.remoteAddr
}

type mockClient struct {
	socket   *mockSocket
	mu       sync.Mutex
	messages []map[string]any
	closed   *int
}

func (c *mockClient) Send(v any) {
	b, _ := json.Marshal(v)
	select {
	case c.socket.toServer <- b:
	case <-c.socket.closed:
	}
}

func (c *mockClient) Close() {
	_ = c.socket.Terminate()
}

func (c *mockClient) record(msg []byte) {
	var m map[string]any
	if err := json.Unmarshal(msg, &m); err == nil {
		c.mu.Lock()
		c.messages = append(c.messages, m)
		c.mu.Unlock()
	}
}

func (c *mockClient) Until(pred func() bool, timeout ...time.Duration) error {
	// 15s: under -race on a loaded CI runner, store updates after hello have exceeded 3s (DIW-975).
	limit := 15 * time.Second
	if len(timeout) > 0 {
		limit = timeout[0]
	}
	deadline := time.Now().Add(limit)
	for time.Now().Before(deadline) {
		c.drain()
		if pred() {
			return nil
		}
		time.Sleep(10 * time.Millisecond)
	}
	c.drain()
	if pred() {
		return nil
	}
	return errors.New("timed out waiting for condition")
}

func (c *mockClient) drain() {
	for {
		select {
		case msg := <-c.socket.toClient:
			c.record(msg)
		case code := <-c.socket.closeCode:
			c.mu.Lock()
			cd := code
			c.closed = &cd
			c.mu.Unlock()
		default:
			return
		}
	}
}

func (c *mockClient) Settled(answer func(nonce string) any) (any, error) {
	// First wait for challenge
	err := c.Until(func() bool {
		c.mu.Lock()
		defer c.mu.Unlock()
		return len(c.messages) > 0 || c.closed != nil
	})
	if err != nil {
		return nil, err
	}
	c.mu.Lock()
	if c.closed != nil {
		cd := *c.closed
		c.mu.Unlock()
		return cd, nil
	}
	first := c.messages[0]
	c.mu.Unlock()

	if first["kind"] != "challenge" {
		return nil, fmt.Errorf("expected challenge, got %v", first)
	}
	nonce, _ := first["nonce"].(string)

	if answer != nil {
		ans := answer(nonce)
		if ans != nil {
			c.Send(ans)
		}
	}

	err = c.Until(func() bool {
		c.mu.Lock()
		defer c.mu.Unlock()
		return len(c.messages) > 1 || c.closed != nil
	})
	if err != nil {
		return nil, err
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.closed != nil {
		return *c.closed, nil
	}
	if len(c.messages) > 1 {
		return c.messages[1]["kind"], nil
	}
	return nil, errors.New("no outcome")
}

func signedAnswer(runnerID string, privKey ed25519.PrivateKey) func(nonce string) any {
	return func(nonce string) any {
		msg := RunnerConnectMessage(runnerID, nonce)
		sig := ed25519.Sign(privKey, []byte(msg))
		return map[string]any{
			"kind":      "auth",
			"runnerId":  runnerID,
			"signature": base64.RawURLEncoding.EncodeToString(sig),
		}
	}
}

func helloMsg() map[string]any {
	return map[string]any{
		"kind":            "hello",
		"protocolVersion": ProtocolVersion,
		"canAuthorize":    true,
		"name":            "MacBook",
		"os":              "macos",
		"homeFolder":      "/Users/layla/Diwan",
		"maxConcurrency":  2,
		"tools": []any{
			map[string]any{"name": "claude-code", "kind": "agent", "status": "signed_in", "signed_in": true, "version": "1.0.0"},
			map[string]any{"name": "git", "kind": "git", "status": "ready", "signed_in": false, "version": "2.40.0"},
		},
		"adapters": []any{
			map[string]any{"id": "claude-code", "version": "1.0.0"},
		},
		"runnerVersion": "1.0.0",
		"activeRuns":    []string{},
	}
}

type testEnv struct {
	store    *Store
	eventLog *events.Log
	hub      *Hub
}

func newTestEnv(t *testing.T, opts ...func(*HubOptions)) *testEnv {
	t.Helper()
	pool := database(t)
	store := &Store{DB: pool}
	eventLog := &events.Log{DB: pool}
	hubOpts := HubOptions{
		Store:          store,
		EventLog:       eventLog,
		Now:            func() time.Time { return time.Now().UTC() },
		AuthTimeout:    time.Second,
		HelloTimeout:   time.Second,
		CommandTimeout: 2 * time.Second,
		OfflineAfter:   10 * time.Second,
		SweepInterval:  50 * time.Millisecond,
	}
	for _, o := range opts {
		o(&hubOpts)
	}
	return &testEnv{store: store, eventLog: eventLog, hub: startTestHub(t, hubOpts)}
}

func startTestHub(t *testing.T, opts HubOptions) *Hub {
	t.Helper()
	hub := NewHub(opts)
	if err := hub.Start(t.Context()); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(hub.Stop)
	return hub
}

func enrollTestRunner(t *testing.T, env *testEnv, name string) (string, ed25519.PrivateKey, string) {
	t.Helper()
	pub, priv, pubDER := newTestKey()
	hash := "tok_" + uuid.NewString()
	now := time.Now().UTC()
	if err := env.store.InsertEnrollment(t.Context(), nil, uuid.NewString(), hash, now.Add(15*time.Minute), "", now); err != nil {
		t.Fatal(err)
	}
	rec, err := env.store.Enroll(t.Context(), nil, hash, now, name, "macos", pubDER)
	if err != nil || rec == nil {
		t.Fatalf("enroll runner failed: %v", err)
	}
	_ = pub
	return rec.Runner.Id, priv, pubDER
}

func onlineTestRunner(t *testing.T, env *testEnv) (string, ed25519.PrivateKey, *mockClient) {
	t.Helper()
	runnerID, privKey, _ := enrollTestRunner(t, env, "MacBook")
	return runnerID, privKey, runnerSession(t, env, runnerID, privKey)
}

func runnerSession(t *testing.T, env *testEnv, runnerID string, privKey ed25519.PrivateKey) *mockClient {
	t.Helper()
	sock, client := newMockSocket("127.0.0.1")
	go env.hub.Accept(sock, "127.0.0.1")

	settled, err := client.Settled(signedAnswer(runnerID, privKey))
	if err != nil || settled != "welcome" {
		t.Fatalf("settled expected welcome, got %v (err: %v)", settled, err)
	}
	client.Send(helloMsg())
	err = client.Until(func() bool {
		if !env.hub.ReadyForCommands(runnerID) {
			return false
		}
		r, _ := env.store.Find(t.Context(), nil, runnerID, false)
		return r != nil && r.Runner.State == "online"
	})
	if err != nil {
		t.Fatal(err)
	}
	return client
}

func TestRunnerChannelAuthentication(t *testing.T) {
	t.Run("opens once the runner signs this socket's challenge", testAuthOpensOnceSigned)
	t.Run("refuses a signature made for another socket's nonce (no replay)", testAuthNoReplay)
	t.Run("refuses a wrong key, an unknown runner, garbage and silence, all with 4401", testAuthRefusesBadAttempts)
	t.Run("cannot be locked out: a flood of idle and forged sockets stores nothing and the runner still connects", testAuthFloodResilience)
	t.Run("a second connection replaces the first", testAuthSecondConnectionReplacesFirst)
	t.Run("closes a connection that sends no hello, or something that is not a message", testAuthClosesNoHelloOrInvalid)
}

func testAuthOpensOnceSigned(t *testing.T) {
	env := newTestEnv(t)
	runnerID, privKey, _ := enrollTestRunner(t, env, "MacBook")
	sock, client := newMockSocket("127.0.0.1")
	go env.hub.Accept(sock, "127.0.0.1")

	res, err := client.Settled(signedAnswer(runnerID, privKey))
	if err != nil || res != "welcome" {
		t.Fatalf("expected welcome, got %v (err: %v)", res, err)
	}
	if !env.hub.IsConnected(runnerID) {
		t.Fatal("expected hub.IsConnected to be true")
	}
	if env.hub.ReadyForCommands(runnerID) {
		t.Fatal("runner ready before hello")
	}
	client.Send(helloMsg())
	if err := client.Until(func() bool { return env.hub.ReadyForCommands(runnerID) }); err != nil {
		t.Fatal(err)
	}
}

func testAuthNoReplay(t *testing.T) {
	env := newTestEnv(t)
	runnerID, privKey, _ := enrollTestRunner(t, env, "MacBook")

	var captured any
	sock1, client1 := newMockSocket("127.0.0.1")
	go env.hub.Accept(sock1, "127.0.0.1")
	res1, err := client1.Settled(func(nonce string) any {
		captured = signedAnswer(runnerID, privKey)(nonce)
		return captured
	})
	if err != nil || res1 != "welcome" {
		t.Fatalf("expected welcome on first, got %v", res1)
	}

	sock2, client2 := newMockSocket("127.0.0.1")
	go env.hub.Accept(sock2, "127.0.0.1")
	res2, err := client2.Settled(func(nonce string) any {
		return captured
	})
	if err != nil || res2 != CloseUnauthorized {
		t.Fatalf("expected replay rejected with 4401, got %v", res2)
	}
}

func testAuthRefusesBadAttempts(t *testing.T) {
	env := newTestEnv(t, func(o *HubOptions) { o.AuthTimeout = 100 * time.Millisecond })
	runnerID, privKey, _ := enrollTestRunner(t, env, "MacBook")
	_, strangerPriv, _ := newTestKey()

	answers := []func(nonce string) any{
		signedAnswer(runnerID, strangerPriv),
		signedAnswer(uuid.NewString(), privKey),
		func(nonce string) any { return helloMsg() },
		func(nonce string) any { return nil },
	}

	for i, ans := range answers {
		sock, client := newMockSocket("127.0.0.1")
		go env.hub.Accept(sock, "127.0.0.1")
		res, err := client.Settled(ans)
		if err != nil || res != CloseUnauthorized {
			t.Fatalf("case %d: expected 4401, got %v (err: %v)", i, res, err)
		}
	}
}

func testAuthFloodResilience(t *testing.T) {
	env := newTestEnv(t, func(o *HubOptions) { o.PendingAuthMax = 16 })
	runnerID, privKey, _ := enrollTestRunner(t, env, "MacBook")
	_, forgerPriv, _ := newTestKey()

	for i := 0; i < 40; i++ {
		sock, client := newMockSocket(fmt.Sprintf("10.0.0.%d", i%5))
		go env.hub.Accept(sock, sock.RemoteAddr())
		if i%2 == 0 {
			go func() { _, _ = client.Settled(func(nonce string) any { return nil }) }()
		} else {
			go func() { _, _ = client.Settled(signedAnswer(runnerID, forgerPriv)) }()
		}
	}

	time.Sleep(50 * time.Millisecond)

	sock, realClient := newMockSocket("127.0.0.1")
	go env.hub.Accept(sock, "127.0.0.1")
	res, err := realClient.Settled(signedAnswer(runnerID, privKey))
	if err != nil || res != "welcome" {
		t.Fatalf("expected real runner welcome, got %v", res)
	}
}

func testAuthSecondConnectionReplacesFirst(t *testing.T) {
	env := newTestEnv(t)
	runnerID, privKey, client1 := onlineTestRunner(t, env)

	sock2, client2 := newMockSocket("127.0.0.1")
	go env.hub.Accept(sock2, "127.0.0.1")
	res2, err := client2.Settled(signedAnswer(runnerID, privKey))
	if err != nil || res2 != "welcome" {
		t.Fatalf("expected replacement welcome, got %v", res2)
	}

	err = client1.Until(func() bool {
		client1.mu.Lock()
		defer client1.mu.Unlock()
		return client1.closed != nil
	})
	if err != nil {
		t.Fatal("client1 was not closed")
	}
	if *client1.closed != CloseReplaced {
		t.Fatalf("expected close code replaced (4409), got %d", *client1.closed)
	}
}

func testAuthClosesNoHelloOrInvalid(t *testing.T) {
	env := newTestEnv(t, func(o *HubOptions) { o.HelloTimeout = 100 * time.Millisecond })
	runnerID, privKey, _ := enrollTestRunner(t, env, "MacBook")

	// Silent client
	sock1, client1 := newMockSocket("127.0.0.1")
	go env.hub.Accept(sock1, "127.0.0.1")
	res1, err := client1.Settled(signedAnswer(runnerID, privKey))
	if err != nil || res1 != "welcome" {
		t.Fatalf("expected welcome, got %v", res1)
	}
	_ = client1.Until(func() bool {
		client1.mu.Lock()
		defer client1.mu.Unlock()
		return client1.closed != nil
	})
	if client1.closed == nil || *client1.closed != CloseProtocolError {
		t.Fatalf("expected hello timeout protocolError (4400), got %v", client1.closed)
	}

	// Invalid JSON
	sock2, client2 := newMockSocket("127.0.0.1")
	go env.hub.Accept(sock2, "127.0.0.1")
	res2, err := client2.Settled(signedAnswer(runnerID, privKey))
	if err != nil || res2 != "welcome" {
		t.Fatalf("expected welcome, got %v", res2)
	}
	select {
	case sock2.toServer <- []byte("{not json"):
	case <-sock2.closed:
	}
	_ = client2.Until(func() bool {
		client2.mu.Lock()
		defer client2.mu.Unlock()
		return client2.closed != nil
	})
	if client2.closed == nil || *client2.closed != CloseProtocolError {
		t.Fatalf("expected protocol error (4400), got %v", client2.closed)
	}
}

func TestRegistrationHeartbeatAndScan(t *testing.T) {
	t.Run("hello registers the scan table; the runner shows online with its tools", testHelloRegistersScanTable)
	t.Run("answers heartbeats and goes offline on disconnect", testAnswersHeartbeatsAndDisconnect)
	t.Run("drops a runner that stops sending heartbeats", testDropsRunnerOnHeartbeatTimeout)
	t.Run("turns signed-in agent CLIs into implicit localCli accounts, and follows sign-out and sign-in", testRecordsImplicitAccountsFromScan)
}

func testHelloRegistersScanTable(t *testing.T) {
	env := newTestEnv(t)
	runnerID, _, _ := onlineTestRunner(t, env)

	rec, err := env.store.Find(t.Context(), nil, runnerID, false)
	if err != nil || rec == nil {
		t.Fatal(err)
	}
	if rec.Runner.State != "online" || rec.Runner.HomeFolder != "/Users/layla/Diwan" || rec.Runner.MaxConcurrency != 2 {
		t.Fatalf("unexpected runner state: %+v", rec.Runner)
	}
	if len(rec.Runner.Tools) != 2 || len(rec.Runner.Adapters) != 1 {
		t.Fatalf("tools or adapters mismatch: %+v", rec.Runner)
	}
}

func testAnswersHeartbeatsAndDisconnect(t *testing.T) {
	env := newTestEnv(t)
	runnerID, _, client := onlineTestRunner(t, env)

	client.Send(map[string]any{"kind": "heartbeat", "activeRuns": []string{}})
	err := client.Until(func() bool {
		client.mu.Lock()
		defer client.mu.Unlock()
		for _, m := range client.messages {
			if m["kind"] == "heartbeat.ack" {
				return true
			}
		}
		return false
	})
	if err != nil {
		t.Fatal("heartbeat.ack not received")
	}

	client.Close()
	err = client.Until(func() bool {
		r, _ := env.store.Find(t.Context(), nil, runnerID, false)
		return r != nil && r.Runner.State == "offline"
	})
	if err != nil {
		t.Fatal("runner did not go offline after disconnect")
	}
}

func TestDisconnectPublishesOfflineWhenTheEventStoreRecovers(t *testing.T) {
	env := newTestEnv(t)
	runnerID, _, client := onlineTestRunner(t, env)
	ctx := t.Context()
	cursor, err := env.eventLog.Head(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := env.store.DB.Exec(ctx, `ALTER TABLE events ADD CONSTRAINT reject_runner_disconnect
		CHECK (type <> 'runner.updated' OR payload->>'state' <> 'offline') NOT VALID`); err != nil {
		t.Fatal(err)
	}
	disconnectAtEventWrite(t, env, client)

	record, err := env.store.Find(ctx, nil, runnerID, false)
	if err != nil || record == nil || record.Runner.GetState() != "online" {
		t.Fatalf("a failed event write should roll the state back: %v", err)
	}
	if _, err := env.store.DB.Exec(ctx, `ALTER TABLE events DROP CONSTRAINT reject_runner_disconnect`); err != nil {
		t.Fatal(err)
	}
	if err := client.Until(func() bool {
		record, err := env.store.Find(ctx, nil, runnerID, false)
		return err == nil && record != nil && record.Runner.GetState() == "offline"
	}); err != nil {
		t.Fatal("a disconnected runner never went offline after event writes recovered")
	}

	page, err := env.eventLog.List(ctx, cursor, 10)
	if err != nil || len(page.Events) != 1 {
		t.Fatalf("expected one disconnect event, got %v: %v", page.Events, err)
	}
	event := page.Events[0]
	fields := event.GetPayload().GetFields()
	if event.GetType() != "runner.updated" || fields["state"].GetStringValue() != "offline" ||
		fields["id"].GetStringValue() != runnerID {
		t.Fatalf("published the wrong disconnect event: %v", event)
	}
}

func TestHubRestartReconcilesPersistedRunnerStateWithItsEvent(t *testing.T) {
	env := newTestEnv(t)
	runnerID, _, _ := enrollTestRunner(t, env, "Build machine")
	ctx := t.Context()
	online := "online"
	if _, err := env.store.Update(ctx, nil, runnerID, RunnerUpdates{State: &online}); err != nil {
		t.Fatal(err)
	}
	env.hub.Stop()
	cursor, err := env.eventLog.Head(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := env.store.DB.Exec(ctx, `ALTER TABLE events ADD CONSTRAINT reject_runner_reconcile
		CHECK (type <> 'runner.updated') NOT VALID`); err != nil {
		t.Fatal(err)
	}
	failed := NewHub(HubOptions{Store: env.store, EventLog: env.eventLog})
	if err := failed.Start(ctx); err == nil {
		failed.Stop()
		t.Fatal("started despite the event storage failure")
	}
	current, err := env.store.Find(ctx, nil, runnerID, false)
	if err != nil || current == nil || current.Runner.GetState() != online {
		t.Fatalf("failed start changed the persisted runner state: %v", err)
	}
	if _, err := env.store.DB.Exec(ctx, `ALTER TABLE events DROP CONSTRAINT reject_runner_reconcile`); err != nil {
		t.Fatal(err)
	}
	restarted := NewHub(HubOptions{Store: env.store, EventLog: env.eventLog})
	if err := restarted.Start(ctx); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(restarted.Stop)
	assertRestartedRunnerWentOffline(t, env, runnerID, cursor)
}

func assertRestartedRunnerWentOffline(t *testing.T, env *testEnv, runnerID string, cursor int64) {
	t.Helper()
	ctx := t.Context()
	current, err := env.store.Find(ctx, nil, runnerID, false)
	if err != nil || current == nil || current.Runner.GetState() != "offline" {
		t.Fatalf("restart did not take the persisted runner offline: %v", err)
	}
	page, err := env.eventLog.List(ctx, cursor, 10)
	if err != nil || len(page.Events) != 1 {
		t.Fatalf("expected exactly one runner event after restart: %v", err)
	}
	event := page.Events[0]
	fields := event.GetPayload().GetFields()
	if event.GetType() != "runner.updated" || fields["id"].GetStringValue() != runnerID ||
		fields["state"].GetStringValue() != "offline" {
		t.Fatalf("restart published the wrong runner event: %v", event)
	}
}

func TestReconnectionSupersedesAnOfflineEventWaitingToBePublished(t *testing.T) {
	env := newTestEnv(t, func(options *HubOptions) {
		options.SweepInterval = time.Hour
	})
	runnerID, identity, client := onlineTestRunner(t, env)
	ctx := t.Context()
	if _, err := env.store.DB.Exec(ctx, `ALTER TABLE events ADD CONSTRAINT reject_runner_disconnect
		CHECK (type <> 'runner.updated' OR payload->>'state' <> 'offline') NOT VALID`); err != nil {
		t.Fatal(err)
	}
	disconnectAtEventWrite(t, env, client)
	socket, reconnected := newMockSocket("127.0.0.1")
	go env.hub.Accept(socket, "127.0.0.1")
	if welcome, err := reconnected.Settled(signedAnswer(runnerID, identity)); err != nil || welcome != "welcome" {
		t.Fatalf("reconnecting the existing runner: %s, %v", welcome, err)
	}
	reconnected.Send(helloMsg())
	if err := reconnected.Until(func() bool { return env.hub.ReadyForCommands(runnerID) }); err != nil {
		t.Fatal(err)
	}

	cursor, err := env.eventLog.Head(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := env.store.DB.Exec(ctx, `ALTER TABLE events DROP CONSTRAINT reject_runner_disconnect`); err != nil {
		t.Fatal(err)
	}
	env.hub.sweep(time.Now())
	record, err := env.store.Find(ctx, nil, runnerID, false)
	if err != nil || record == nil || record.Runner.GetState() != "online" {
		t.Fatalf("the disconnected socket marked its replacement offline: %v", err)
	}
	page, err := env.eventLog.List(ctx, cursor, 10)
	if err != nil || len(page.Events) != 0 {
		t.Fatalf("a reconnected runner should not publish an offline update: %v", err)
	}
}

// Hold the log's write lock until the disconnect transaction is waiting to publish its event.
func disconnectAtEventWrite(t *testing.T, env *testEnv, client *mockClient) {
	t.Helper()
	ctx := t.Context()
	locker, err := env.store.DB.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = locker.Rollback(ctx) }()
	if _, err := locker.Exec(ctx, "SELECT 1 FROM event_log_head FOR UPDATE"); err != nil {
		t.Fatal(err)
	}
	var pid int32
	if err := locker.QueryRow(ctx, "SELECT pg_backend_pid()").Scan(&pid); err != nil {
		t.Fatal(err)
	}
	client.Close()
	if err := client.Until(func() bool {
		var waiting bool
		err := env.store.DB.QueryRow(ctx, `SELECT EXISTS (
			SELECT 1 FROM pg_stat_activity WHERE $1::int = ANY(pg_blocking_pids(pid))
		)`, pid).Scan(&waiting)
		return err == nil && waiting
	}); err != nil {
		t.Fatal("the disconnect did not attempt to publish the offline event")
	}
	if err := locker.Rollback(ctx); err != nil {
		t.Fatal(err)
	}
	// The transaction must finish under the refusal before the test lifts it.
	waiter, err := env.store.DB.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = waiter.Rollback(ctx) }()
	if _, err := waiter.Exec(ctx, "SELECT 1 FROM event_log_head FOR UPDATE"); err != nil {
		t.Fatal(err)
	}
}

func testDropsRunnerOnHeartbeatTimeout(t *testing.T) {
	env := newTestEnv(t, func(o *HubOptions) {
		// Drive the sweep after registration so a slow database cannot expire
		// the connection before the test observes the online state.
		o.SweepInterval = time.Hour
	})
	runnerID, _, client := onlineTestRunner(t, env)
	env.hub.sweep(time.Now().Add(env.hub.options.OfflineAfter + time.Second))
	err := client.Until(func() bool {
		client.mu.Lock()
		defer client.mu.Unlock()
		return client.closed != nil
	}, 15*time.Second)
	if err != nil {
		t.Fatal("silent client was not closed by sweeper")
	}
	err = client.Until(func() bool {
		r, _ := env.store.Find(t.Context(), nil, runnerID, false)
		return r != nil && r.Runner.State == "offline"
	})
	if err != nil {
		t.Fatal("runner did not go offline after sweep")
	}
}

func testRecordsImplicitAccountsFromScan(t *testing.T) {
	env := newTestEnv(t)
	runnerID, _, client := onlineTestRunner(t, env)

	accts, err := env.store.ListAccounts(t.Context())
	if err != nil || len(accts) != 1 {
		t.Fatalf("expected 1 localCli account, got %d", len(accts))
	}
	if accts[0].Provider != "claude" || accts[0].State != "active" || accts[0].Label != "local:claude-code@MacBook" {
		t.Fatalf("account mismatch: %+v", accts[0])
	}

	// Scan: claude-code signed out, codex signed in
	client.Send(map[string]any{
		"kind": "scan", "canAuthorize": true,
		"tools": []any{
			map[string]any{"name": "claude-code", "kind": "agent", "status": "signed_out", "signed_in": false, "version": "1.0.0"},
			map[string]any{"name": "codex", "kind": "agent", "status": "signed_in", "signed_in": true, "version": "0.5.0"},
		},
	})

	err = client.Until(func() bool {
		list, _ := env.store.ListAccounts(t.Context())
		return len(list) == 2
	})
	if err != nil {
		t.Fatal("accounts were not updated after scan")
	}
	accts, _ = env.store.ListAccounts(t.Context())
	states := map[string]string{}
	for _, a := range accts {
		states[a.Label] = a.State
	}
	if states["local:claude-code@MacBook"] != "error" || states["local:codex@MacBook"] != "active" {
		t.Fatalf("unexpected account states: %v", states)
	}

	// Re-scan: claude-code signed back in
	client.Send(map[string]any{
		"kind": "scan", "canAuthorize": true,
		"tools": []any{
			map[string]any{"name": "claude-code", "kind": "agent", "status": "signed_in", "signed_in": true, "version": "1.0.0"},
			map[string]any{"name": "codex", "kind": "agent", "status": "signed_out", "signed_in": false, "version": "0.5.0"},
		},
	})
	err = client.Until(func() bool {
		list, _ := env.store.ListAccounts(t.Context())
		for _, a := range list {
			if a.Label == "local:claude-code@MacBook" && a.State == "active" {
				return true
			}
		}
		return false
	})
	if err != nil {
		t.Fatal("claude account did not recover to active")
	}
	_ = runnerID
}

func TestRunnerScanRetriesAfterAccountEventWriteFailure(t *testing.T) {
	env := newTestEnv(t)
	runnerID, privateKey, client := onlineTestRunner(t, env)
	ctx := t.Context()
	if _, err := env.store.DB.Exec(ctx, `ALTER TABLE events ADD CONSTRAINT refuse_account_scan CHECK (type <> 'provider_account.updated') NOT VALID`); err != nil {
		t.Fatal(err)
	}
	scan := map[string]any{
		"kind": "scan", "canAuthorize": true,
		"tools": []any{
			map[string]any{"name": "claude-code", "kind": "agent", "status": "signed_out", "signed_in": false, "version": "1.0.0"},
		},
	}
	client.Send(scan)
	if err := client.Until(func() bool { return client.closed != nil }); err != nil {
		t.Fatal("runner connection stayed open after its scan could not be saved")
	}
	if *client.closed != CloseProtocolError {
		t.Fatalf("scan closed the connection with %d, want %d", *client.closed, CloseProtocolError)
	}
	assertScanState(t, env, runnerID, "signed_in", "active", 1)
	if _, err := env.store.DB.Exec(ctx, `ALTER TABLE events DROP CONSTRAINT refuse_account_scan`); err != nil {
		t.Fatal(err)
	}

	socket, retry := newMockSocket("127.0.0.1")
	go env.hub.Accept(socket, "127.0.0.1")
	t.Cleanup(retry.Close)
	if result, err := retry.Settled(signedAnswer(runnerID, privateKey)); err != nil || result != "welcome" {
		t.Fatalf("reconnect after the failed scan: %v (%v)", result, err)
	}
	retry.Send(helloMsg())
	retry.Send(scan)
	retry.Send(map[string]any{"kind": "heartbeat"})
	if err := retry.Until(func() bool {
		for _, message := range retry.messages {
			if message["kind"] == "heartbeat.ack" {
				return true
			}
		}
		return false
	}); err != nil {
		t.Fatal("reconnected runner did not finish processing its scan")
	}
	assertScanState(t, env, runnerID, "signed_out", "error", 2)
}

func assertScanState(t *testing.T, env *testEnv, runnerID, toolStatus, accountState string, eventCount int) {
	t.Helper()
	ctx := t.Context()
	runner, err := env.store.Find(ctx, nil, runnerID, false)
	if err != nil || runner == nil {
		t.Fatalf("find scanned runner: %v", err)
	}
	tools := runner.Runner.GetTools()
	if len(tools) == 0 || tools[0].GetName() != "claude-code" || tools[0].GetStatus() != toolStatus {
		t.Fatalf("scan has tools %v, want Claude Code %s", tools, toolStatus)
	}
	accounts, err := env.store.ListAccounts(ctx)
	if err != nil || len(accounts) != 1 || accounts[0].State != accountState {
		t.Fatalf("scan accounts = %v (%v), want one account in state %s", accounts, err, accountState)
	}
	var count int
	if err := env.store.DB.QueryRow(ctx, `SELECT count(*) FROM events WHERE type = 'provider_account.updated'`).Scan(&count); err != nil || count != eventCount {
		t.Fatalf("scan account event count = %d (%v), want %d", count, err, eventCount)
	}
}

func TestRuns(t *testing.T) {
	t.Run("sends a run to its runner and stores its events once, acking each batch", testRunsStartAndAckEvents)
	t.Run("refuses events for a run that is not this runner's", testRunsRefusesOtherRunEvents)
	t.Run("closes a runner that mixes runs in one batch", testRunsClosesOnMixedRuns)
	t.Run("reports the runner's refusal, an offline runner, and a run owned by another runner", testRunsReportsRefusalOfflineAndOtherOwner)
}

func TestRunnerReplaysTerminalEventAfterDatabaseWriteFails(t *testing.T) {
	env := newTestEnv(t)
	runnerID, identity, client := onlineTestRunner(t, env)
	ctx := t.Context()
	runID := uuid.NewString()
	assigned, err := env.store.AssignRun(ctx, nil, runID, runnerID, "claude-code")
	if err != nil || !assigned {
		t.Fatalf("assign run: %t, %v", assigned, err)
	}
	batch := []any{map[string]any{
		"runId": runID, "seq": 0, "at": "2026-11-22T09:00:00.000Z",
		"type": "finished", "payload": map[string]any{"outcome": "succeeded"},
	}}
	if _, err := env.store.DB.Exec(ctx, `ALTER TABLE events ADD CONSTRAINT reject_run_event_write
		CHECK (type <> 'run.event') NOT VALID`); err != nil {
		t.Fatal(err)
	}
	client.Send(map[string]any{"kind": "run.events", "runId": runID, "events": batch})
	assertUnacknowledgedRun(t, env, client, runID)

	if _, err := env.store.DB.Exec(ctx, `ALTER TABLE events DROP CONSTRAINT reject_run_event_write`); err != nil {
		t.Fatal(err)
	}
	socket, replay := newMockSocket("127.0.0.1")
	go env.hub.Accept(socket, "127.0.0.1")
	if welcome, err := replay.Settled(signedAnswer(runnerID, identity)); err != nil || welcome != "welcome" {
		t.Fatalf("reconnecting the runner: %s, %v", welcome, err)
	}
	replay.Send(helloMsg())
	sendEventsAndExpectAck(t, replay, runID, batch, "0")
	var ended bool
	if err := env.store.DB.QueryRow(ctx, `SELECT ended_at IS NOT NULL FROM runner_runs WHERE run_id = $1`, runID).Scan(&ended); err != nil || !ended {
		t.Fatalf("acknowledged the replay before ending the run: %v", err)
	}
	var count int
	if err := env.store.DB.QueryRow(ctx, `SELECT count(*) FROM events WHERE type = 'run.event' AND run_id = $1`, runID).Scan(&count); err != nil || count != 1 {
		t.Fatalf("expected one committed terminal event, got %d: %v", count, err)
	}
}

func TestRunEventCommitKeepsTheAssignmentDuringAConcurrentRefusal(t *testing.T) {
	holder := make(chan int, 1)
	proceed := make(chan struct{})
	resume := sync.OnceFunc(func() { close(proceed) })
	env := newTestEnv(t, func(options *HubOptions) {
		options.OnRunEvents = func(ctx context.Context, _ string, _ []*domainv1.RunEvent, tx Executor) (*domainv1.Run, error) {
			var backend int
			if err := tx.QueryRow(ctx, `SELECT pg_backend_pid()`).Scan(&backend); err != nil {
				return nil, err
			}
			holder <- backend
			<-proceed
			return nil, nil
		}
	})
	defer resume()
	runnerID, _, client := onlineTestRunner(t, env)
	ctx, cancel := context.WithTimeout(t.Context(), 15*time.Second)
	defer cancel()
	runID := uuid.NewString()
	if assigned, err := env.store.AssignRun(ctx, nil, runID, runnerID, "claude-code"); err != nil || !assigned {
		t.Fatalf("assign run: %t (%v)", assigned, err)
	}

	client.Send(map[string]any{"kind": "run.events", "runId": runID, "events": []any{map[string]any{
		"runId": runID, "seq": 0, "at": "2026-11-22T09:00:00.000Z",
		"type": "activity", "payload": map[string]any{"summary": "Build started"},
	}}})
	var backend int
	select {
	case backend = <-holder:
	case <-ctx.Done():
		t.Fatal("the runner's event did not reach the database transaction")
	}
	released := make(chan error, 1)
	go func() { released <- env.store.ReleaseRun(ctx, runID, runnerID) }()
	waitForBlockedRunnerRead(t, client, env.store.DB, backend)
	resume()
	if err := <-released; err != nil {
		t.Fatal(err)
	}
	waitForRunAck(t, client, runID, "0")
	owner, err := env.store.RunOwner(ctx, nil, runID)
	if err != nil || owner != runnerID {
		t.Fatalf("the recorded run lost its assignment: %q (%v)", owner, err)
	}
	var count int
	if err := env.store.DB.QueryRow(ctx, `SELECT count(*) FROM events WHERE type = 'run.event' AND run_id = $1`, runID).Scan(&count); err != nil || count != 1 {
		t.Fatalf("committed run events = %d (%v), want one", count, err)
	}
}

func assertUnacknowledgedRun(t *testing.T, env *testEnv, client *mockClient, runID string) {
	t.Helper()
	if err := client.Until(func() bool { return client.closed != nil }); err != nil {
		t.Fatal("the runner stayed connected after its batch could not be written")
	}
	for _, message := range client.messages {
		if message["kind"] == "run.ack" {
			t.Fatal("the runner received an acknowledgement for a failed write")
		}
	}
	started, err := env.store.RunStarted(t.Context(), nil, runID)
	if err != nil || started {
		t.Fatalf("the failed write marked the run started or finished: %v", err)
	}
}

func TestRunControlSkipsCancelledRequestsAndWaitsForRunnerAcknowledgement(t *testing.T) {
	env := newTestEnv(t)
	runnerID, _, client := onlineTestRunner(t, env)
	ctx := t.Context()
	runID := uuid.NewString()
	assigned, err := env.store.AssignRun(ctx, nil, runID, runnerID, "fake")
	if err != nil || !assigned {
		t.Fatalf("assign run: %t, %v", assigned, err)
	}
	cancelled, cancel := context.WithCancel(ctx)
	cancel()
	if err := env.hub.PauseRun(cancelled, runID); !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled pause returned %v", err)
	}
	if err := env.hub.RequestScan(cancelled, runnerID); !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled scan returned %v", err)
	}
	client.drain()
	for _, message := range client.messages {
		if message["kind"] == "run.pause" || message["kind"] == "scan.request" {
			t.Fatalf("a cancelled request reached the runner: %s", message["kind"])
		}
	}

	testCompletedRunCommand(t, client, "run.send", runID, "Review the test output", func() error {
		return env.hub.SendToRun(ctx, runID, "Review the test output")
	})
	testCompletedRunCommand(t, client, "run.pause", runID, nil, func() error {
		return env.hub.PauseRun(ctx, runID)
	})
	testCompletedRunCommand(t, client, "run.stop", runID, nil, func() error {
		return env.hub.StopRun(ctx, runID)
	})
	testCompletedRunCommand(t, client, "scan.request", nil, nil, func() error {
		return env.hub.RequestScan(ctx, runnerID)
	})
}

func testCompletedRunCommand(t *testing.T, client *mockClient, kind string, runID, text any, call func() error) {
	t.Helper()
	answer := make(chan error, 1)
	go func() { answer <- call() }()
	var message map[string]any
	if err := client.Until(func() bool {
		for _, sent := range client.messages {
			if sent["kind"] == kind {
				message = sent
				return true
			}
		}
		return false
	}); err != nil {
		t.Fatalf("%s was not sent: %v", kind, err)
	}
	if message["runId"] != runID || message["message"] != text {
		t.Fatalf("%s went to the wrong run or carried an unexpected message", kind)
	}
	select {
	case err := <-answer:
		t.Fatalf("%s returned before acknowledgement: %v", kind, err)
	default:
	}
	client.Send(map[string]any{"kind": "command.result", "commandId": message["commandId"], "error": nil})
	select {
	case err := <-answer:
		if err != nil {
			t.Fatalf("%s returned %v after acknowledgement", kind, err)
		}
	case <-time.After(5 * time.Second):
		t.Fatalf("%s did not complete after acknowledgement", kind)
	}
}

func autoReplyRunStart(client *mockClient, errPayload any) {
	go func() {
		_ = client.Until(func() bool {
			client.mu.Lock()
			defer client.mu.Unlock()
			for _, m := range client.messages {
				if m["kind"] == "run.start" {
					cmdID, _ := m["commandId"].(string)
					client.Send(map[string]any{"kind": "command.result", "commandId": cmdID, "error": errPayload})
					return true
				}
			}
			return false
		})
	}()
}

func waitAndReplyRunStart(t *testing.T, client *mockClient) {
	t.Helper()
	err := client.Until(func() bool {
		client.mu.Lock()
		defer client.mu.Unlock()
		for _, m := range client.messages {
			if m["kind"] == "run.start" {
				return true
			}
		}
		return false
	})
	if err != nil {
		t.Fatal("run.start not received")
	}
	client.mu.Lock()
	var cmdID string
	for _, m := range client.messages {
		if m["kind"] == "run.start" {
			cmdID, _ = m["commandId"].(string)
		}
	}
	client.mu.Unlock()
	client.Send(map[string]any{"kind": "command.result", "commandId": cmdID, "error": nil})
}

func sendEventsAndExpectAck(t *testing.T, client *mockClient, runID string, events []any, expectedSeq string) {
	t.Helper()
	client.Send(map[string]any{
		"kind":   "run.events",
		"runId":  runID,
		"events": events,
	})
	waitForRunAck(t, client, runID, expectedSeq)
}

func waitForRunAck(t *testing.T, client *mockClient, runID, expectedSeq string) {
	t.Helper()
	err := client.Until(func() bool {
		client.mu.Lock()
		defer client.mu.Unlock()
		for _, m := range client.messages {
			if m["kind"] == "run.ack" && m["runId"] == runID && fmt.Sprintf("%v", m["seq"]) == expectedSeq {
				return true
			}
		}
		return false
	})
	if err != nil {
		t.Fatalf("run.ack seq %s not received", expectedSeq)
	}
}

func testRunsStartAndAckEvents(t *testing.T) {
	env := newTestEnv(t)
	runnerID, _, client := onlineTestRunner(t, env)
	runID := uuid.NewString()

	go func() {
		_ = env.hub.StartRun(t.Context(), runnerID, &RunSpec{
			RunID:             runID,
			Adapter:           "claude-code",
			ProviderAccountID: uuid.NewString(),
			Workspace:         "home",
			Project:           "ajrly",
			TaskKey:           "AJR-142",
			Slug:              "refund-rules",
			BaseBranch:        "main",
			Prompt:            "Add refund rules",
		})
	}()

	waitAndReplyRunStart(t, client)

	sendEventsAndExpectAck(t, client, runID, []any{
		map[string]any{"runId": runID, "seq": 0, "at": "2026-11-22T09:00:00.000Z", "type": "activity", "payload": map[string]any{"summary": "step 0"}},
		map[string]any{"runId": runID, "seq": 1, "at": "2026-11-22T09:00:01.000Z", "type": "activity", "payload": map[string]any{"summary": "step 1"}},
	}, "1")

	sendEventsAndExpectAck(t, client, runID, []any{
		map[string]any{"runId": runID, "seq": 0, "at": "2026-11-22T09:00:00.000Z", "type": "activity", "payload": map[string]any{"summary": "step 0"}},
		map[string]any{"runId": runID, "seq": 1, "at": "2026-11-22T09:00:01.000Z", "type": "activity", "payload": map[string]any{"summary": "step 1"}},
		map[string]any{"runId": runID, "seq": 2, "at": "2026-11-22T09:00:02.000Z", "type": "finished", "payload": map[string]any{"outcome": "succeeded"}},
	}, "2")

	started, err := env.store.RunStarted(t.Context(), nil, runID)
	if err != nil || !started {
		t.Fatalf("expected runStarted true, got %v (err: %v)", started, err)
	}
}

func testRunsRefusesOtherRunEvents(t *testing.T) {
	env := newTestEnv(t)
	_, _, client := onlineTestRunner(t, env)
	otherRunID := uuid.NewString()

	client.Send(map[string]any{
		"kind":  "run.events",
		"runId": otherRunID,
		"events": []any{
			map[string]any{"runId": otherRunID, "seq": 0, "at": "2026-11-22T09:00:00.000Z", "type": "activity", "payload": map[string]any{"summary": "step 0"}},
		},
	})

	err := client.Until(func() bool {
		client.mu.Lock()
		defer client.mu.Unlock()
		for _, m := range client.messages {
			if m["kind"] == "run.refused" && m["runId"] == otherRunID {
				return true
			}
		}
		return false
	})
	if err != nil {
		t.Fatal("run.refused not received")
	}
}

func testRunsClosesOnMixedRuns(t *testing.T) {
	env := newTestEnv(t)
	runnerID, _, client := onlineTestRunner(t, env)
	runID := uuid.NewString()
	_, _ = env.store.AssignRun(t.Context(), nil, runID, runnerID, "claude-code")

	client.Send(map[string]any{
		"kind":  "run.events",
		"runId": runID,
		"events": []any{
			map[string]any{"runId": uuid.NewString(), "seq": 0, "at": "2026-11-22T09:00:00.000Z", "type": "activity", "payload": map[string]any{"summary": "step 0"}},
		},
	})

	err := client.Until(func() bool {
		client.mu.Lock()
		defer client.mu.Unlock()
		return client.closed != nil
	})
	if err != nil {
		t.Fatal("runner was not closed on mixed runs")
	}
	if *client.closed != CloseProtocolError {
		t.Fatalf("expected protocol error (4400), got %d", *client.closed)
	}
}

func testRunsReportsRefusalOfflineAndOtherOwner(t *testing.T) {
	env := newTestEnv(t)
	runnerID, _, client := onlineTestRunner(t, env)
	runID := uuid.NewString()

	go func() {
		_ = client.Until(func() bool {
			client.mu.Lock()
			defer client.mu.Unlock()
			for _, m := range client.messages {
				if m["kind"] == "run.start" {
					cmdID, _ := m["commandId"].(string)
					client.Send(map[string]any{
						"kind":      "command.result",
						"commandId": cmdID,
						"error":     map[string]any{"code": "at_capacity", "message": "2 runs already"},
					})
					return true
				}
			}
			return false
		})
	}()

	err := env.hub.StartRun(t.Context(), runnerID, &RunSpec{
		RunID:             runID,
		Adapter:           "claude-code",
		ProviderAccountID: uuid.NewString(),
		Workspace:         "home",
		Project:           "ajrly",
		TaskKey:           "AJR-142",
		Slug:              "refund-rules",
		BaseBranch:        "main",
		Prompt:            "test",
	})
	var cmdErr *RunnerCommandFailedError
	if !errors.As(err, &cmdErr) {
		t.Fatalf("expected RunnerCommandFailedError, got %v", err)
	}

	// Offline runner error
	err = env.hub.StartRun(t.Context(), uuid.NewString(), &RunSpec{RunID: uuid.NewString(), Adapter: "fake"})
	var unavailErr *RunnerUnavailableError
	if !errors.As(err, &unavailErr) {
		t.Fatalf("expected RunnerUnavailableError, got %v", err)
	}

	// Run owned by another runner error
	err = env.hub.StopRun(t.Context(), uuid.NewString())
	var ownershipErr *RunOwnershipError
	if !errors.As(err, &ownershipErr) {
		t.Fatalf("expected RunOwnershipError, got %v", err)
	}
}

func TestReviewRegressions(t *testing.T) {
	t.Run("does not send a run again once it has events, even if retried", testRegressDoesNotSendRunAgainOnceEvents)
	t.Run("frees a run its runner refused, so another runner can take it", testRegressFreesRefusedRun)
	t.Run("a revoked runner's messages are no longer handled", testRegressRevokedRunnerMessagesIgnored)
	t.Run("a heartbeat puts back online a runner a late update marked offline", testRegressHeartbeatPutsRunnerBackOnline)
	t.Run("R3: a waiting runner connects after storage is available", func(t *testing.T) {
		testRegressVerificationQueue(t, false)
	})
	t.Run("R3: shutdown releases a runner waiting for verification", func(t *testing.T) {
		testRegressVerificationQueue(t, true)
	})
}

func testRegressDoesNotSendRunAgainOnceEvents(t *testing.T) {
	env := newTestEnv(t)
	runnerID, _, client := onlineTestRunner(t, env)
	runID := uuid.NewString()

	autoReplyRunStart(client, nil)

	spec := &RunSpec{
		RunID:             runID,
		Adapter:           "claude-code",
		ProviderAccountID: uuid.NewString(),
		Workspace:         "home",
		Project:           "ajrly",
		TaskKey:           "AJR-142",
		Slug:              "refund-rules",
		BaseBranch:        "main",
		Prompt:            "test",
	}
	if err := env.hub.StartRun(t.Context(), runnerID, spec); err != nil {
		t.Fatal(err)
	}

	sendEventsAndExpectAck(t, client, runID, []any{
		map[string]any{"runId": runID, "seq": 0, "at": "2026-11-22T09:00:00.000Z", "type": "activity", "payload": map[string]any{"summary": "step 0"}},
	}, "0")

	// Retry StartRun on same runID
	if err := env.hub.StartRun(t.Context(), runnerID, spec); err != nil {
		t.Fatal(err)
	}

	client.mu.Lock()
	starts := 0
	for _, m := range client.messages {
		if m["kind"] == "run.start" {
			starts++
		}
	}
	client.mu.Unlock()
	if starts != 1 {
		t.Fatalf("expected run.start sent exactly once, got %d", starts)
	}
}

func testRegressFreesRefusedRun(t *testing.T) {
	env := newTestEnv(t)
	r1ID, _, client1 := onlineTestRunner(t, env)
	r2ID, _, client2 := onlineTestRunner(t, env)
	runID := uuid.NewString()

	autoReplyRunStart(client1, map[string]any{"code": "unknown_adapter", "message": "no adapter"})

	spec := &RunSpec{
		RunID:             runID,
		Adapter:           "claude-code",
		ProviderAccountID: uuid.NewString(),
		Workspace:         "home",
		Project:           "ajrly",
		TaskKey:           "AJR-142",
		Slug:              "refund-rules",
		BaseBranch:        "main",
		Prompt:            "test",
	}
	if err := env.hub.StartRun(t.Context(), r1ID, spec); err == nil {
		t.Fatal("expected r1 to fail")
	}

	autoReplyRunStart(client2, nil)

	if err := env.hub.StartRun(t.Context(), r2ID, spec); err != nil {
		t.Fatalf("expected r2 to take freed run, got %v", err)
	}
}

func testRegressRevokedRunnerMessagesIgnored(t *testing.T) {
	env := newTestEnv(t)
	runnerID, _, client := onlineTestRunner(t, env)

	env.hub.Revoked(runnerID)

	err := client.Until(func() bool {
		client.mu.Lock()
		defer client.mu.Unlock()
		return client.closed != nil
	})
	if err != nil {
		t.Fatal("client was not closed on revoked")
	}
	if *client.closed != CloseUnauthorized {
		t.Fatalf("expected close code unauthorised (4401), got %d", *client.closed)
	}
}

func testRegressHeartbeatPutsRunnerBackOnline(t *testing.T) {
	env := newTestEnv(t)
	runnerID, _, client := onlineTestRunner(t, env)

	offline := "offline"
	_, err := env.store.Update(t.Context(), nil, runnerID, RunnerUpdates{State: &offline})
	if err != nil {
		t.Fatal(err)
	}

	client.Send(map[string]any{"kind": "heartbeat", "activeRuns": []string{}})
	err = client.Until(func() bool {
		r, _ := env.store.Find(t.Context(), nil, runnerID, false)
		return r != nil && r.Runner.State == "online"
	})
	if err != nil {
		t.Fatal("runner did not recover to online after heartbeat")
	}
}

func testRegressVerificationQueue(t *testing.T, shutdown bool) {
	env := newTestEnv(t, func(o *HubOptions) {
		o.PendingAuthMax = 1
		o.AuthTimeout = 30 * time.Second
	})
	firstID, firstKey, _ := enrollTestRunner(t, env, "First machine")
	secondID, secondKey, _ := enrollTestRunner(t, env, "Second machine")

	// Keep the first runner's read in progress while the second arrives.
	lock, holder := lockRunnerTable(t, env.store.DB)

	type result struct {
		reply any
		err   error
	}
	begin := func(address, id string, key ed25519.PrivateKey) (*mockClient, <-chan result) {
		socket, client := newMockSocket(address)
		outcome := make(chan result, 1)
		go env.hub.Accept(socket, address)
		go func() {
			reply, err := client.Settled(signedAnswer(id, key))
			outcome <- result{reply, err}
		}()
		return client, outcome
	}
	check := func(outcome <-chan result, want any) {
		t.Helper()
		select {
		case got := <-outcome:
			if got.err != nil || got.reply != want {
				t.Fatalf("runner outcome %v (%v), want %v", got.reply, got.err, want)
			}
		case <-time.After(15 * time.Second):
			t.Fatalf("runner did not receive %v", want)
		}
	}

	first, firstResult := begin("192.0.2.1", firstID, firstKey)
	waitForBlockedRunnerRead(t, first, env.store.DB, holder)

	second, secondResult := begin("192.0.2.2", secondID, secondKey)
	if err := second.Until(func() bool { return env.hub.WaitingForVerification() == 1 }); err != nil {
		t.Fatal("the second runner did not wait for the only verification slot")
	}
	check(firstResult, CloseNormal)
	if shutdown {
		env.hub.Stop()
		check(secondResult, CloseNormal)
	}
	if err := lock.Commit(t.Context()); err != nil {
		t.Fatal(err)
	}

	if !shutdown {
		check(secondResult, "welcome")
		second.Send(helloMsg())
		if err := second.Until(func() bool { return env.hub.ReadyForCommands(secondID) }); err != nil {
			t.Fatal("the waiting runner did not finish registering after the lock cleared")
		}
	}
	if count := env.hub.WaitingForVerification(); count != 0 || env.hub.IsConnected(firstID) {
		t.Fatalf("after verification: %d queued, first runner connected = %t", count, env.hub.IsConnected(firstID))
	}
}

func lockRunnerTable(t *testing.T, db Beginner) (pgx.Tx, int) {
	t.Helper()
	lock, err := db.Begin(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = lock.Rollback(context.Background()) })
	var holder int
	if err := lock.QueryRow(t.Context(), `SELECT pg_backend_pid()`).Scan(&holder); err != nil {
		t.Fatal(err)
	}
	if _, err := lock.Exec(t.Context(), `LOCK TABLE runners IN ACCESS EXCLUSIVE MODE`); err != nil {
		t.Fatal(err)
	}
	return lock, holder
}

func waitForBlockedRunnerRead(t *testing.T, client *mockClient, db Beginner, holder int) {
	t.Helper()
	if err := client.Until(func() bool {
		var blocked bool
		if err := db.QueryRow(t.Context(), `SELECT EXISTS (
			SELECT 1 FROM pg_stat_activity WHERE datname = current_database()
			AND $1::int = ANY(pg_blocking_pids(pid))
		)`, holder).Scan(&blocked); err != nil {
			t.Fatal(err)
		}
		return blocked
	}); err != nil {
		t.Fatal("the first runner did not reach the database lock")
	}
}

func TestHelloRequiresTheCurrentProtocolBeforeAdvertisingTools(t *testing.T) {
	env := newTestEnv(t)
	runnerID, key, _ := enrollTestRunner(t, env, "Fixture")
	for _, version := range []int{0, ProtocolVersion + 1} {
		sock, client := newMockSocket("127.0.0.1")
		go env.hub.Accept(sock, "127.0.0.1")
		if res, err := client.Settled(signedAnswer(runnerID, key)); err != nil || res != "welcome" {
			t.Fatalf("welcome: %v, %v", res, err)
		}
		hello := helloMsg()
		delete(hello, "protocolVersion")
		if version != 0 {
			hello["protocolVersion"] = version
		}
		client.Send(hello)
		if err := client.Until(func() bool { return client.closed != nil }); err != nil || *client.closed != CloseProtocolError {
			t.Fatalf("unsupported protocol %d was not rejected: %v", version, err)
		}
		r, err := env.store.Find(t.Context(), nil, runnerID, false)
		if err != nil || r.RunnerVersion != nil || len(r.Runner.Tools) != 0 {
			t.Fatal("unsupported writer changed the runner")
		}
	}
}

func TestRunnerDoesNotAckAcrossAGapAndAcceptsReplay(t *testing.T) {
	env := newTestEnv(t)
	runnerID, key, client := onlineTestRunner(t, env)
	id := uuid.NewString()
	if ok, err := env.store.AssignRun(t.Context(), nil, id, runnerID, "claude-code"); err != nil || !ok {
		t.Fatalf("assign: %v", err)
	}
	entry := func(seq int) map[string]any {
		return map[string]any{"runId": id, "seq": seq, "at": "2026-11-22T09:00:00.000Z", "type": "activity", "payload": map[string]any{"summary": "working"}}
	}
	first := make([]any, 11)
	for i := range first {
		first[i] = entry(i)
	}
	sendEventsAndExpectAck(t, client, id, first, "10")
	// The only cursor the replacement hub has is the committed log.
	env.hub.Stop()
	env.hub = startTestHub(t, env.hub.options)
	client = runnerSession(t, env, runnerID, key)
	conflict := entry(10)
	conflict["payload"] = map[string]any{"summary": "changed on replay"}
	for _, invalid := range [][]any{{entry(12)}, {entry(10), entry(12)}, {entry(12), entry(11)}, {}, {conflict}, {conflict, entry(11)}} {
		client.Send(map[string]any{"kind": "run.events", "runId": id, "events": invalid})
		if err := client.Until(func() bool { return client.closed != nil }); err != nil || *client.closed != CloseProtocolError {
			t.Fatalf("invalid replay was not rejected: %v", err)
		}
		for _, m := range client.messages {
			if m["kind"] == "run.ack" {
				t.Fatalf("acked invalid replay: %v", m)
			}
		}
		client = runnerSession(t, env, runnerID, key)
	}
	sendEventsAndExpectAck(t, client, id, []any{entry(10), entry(11), entry(12)}, "12")
	var n int
	if err := env.store.DB.QueryRow(t.Context(), `SELECT count(*) FROM events WHERE run_id = $1`, id).Scan(&n); err != nil || n != 13 {
		t.Fatalf("expected exactly 13 distinct events, got %d, %v", n, err)
	}
}

func TestRunEventsRequireExplicitSequenceAndUsagePrice(t *testing.T) {
	for _, raw := range []string{
		`{"runId":"id","type":"activity","payload":{"summary":"a"}}`,
		`{"runId":"id","seq":0,"type":"usage","payload":{"exact":false}}`,
	} {
		if _, err := parseRunEventsPayload(RunEventsMessage{RunID: "id", Events: []json.RawMessage{json.RawMessage(raw)}}); err == nil {
			t.Fatalf("accepted malformed run event %s", raw)
		}
	}
}

func TestDiscoveryWithoutDeviceAuthorityCannotEnableAccount(t *testing.T) {
	env := newTestEnv(t)
	id, key, _ := enrollTestRunner(t, env, "MacBook")
	sock, c := newMockSocket("127.0.0.1")
	go env.hub.Accept(sock, "127.0.0.1")
	if settled, err := c.Settled(signedAnswer(id, key)); err != nil || settled != "welcome" {
		t.Fatalf("auth: %v %s", err, settled)
	}
	hello := helloMsg()
	hello["canAuthorize"] = false
	c.Send(hello)
	if err := c.Until(func() bool { return env.hub.ReadyForCommands(id) }); err != nil {
		t.Fatal(err)
	}
	accounts, err := env.store.ListAccounts(t.Context())
	if err != nil || len(accounts) != 0 {
		t.Fatalf("discovery implicitly activated: %v %v", accounts, err)
	}
	waitForState := func(enabled bool, expected string) {
		t.Helper()
		c.Send(map[string]any{"kind": "scan", "canAuthorize": enabled, "tools": hello["tools"]})
		if err := c.Until(func() bool {
			list, e := env.store.ListAccounts(t.Context())
			return e == nil && len(list) == 1 && list[0].State == expected
		}); err != nil {
			t.Fatal(err)
		}
	}
	waitForState(true, "active")
	assertScanState(t, env, id, "signed_in", "active", 1)
	waitForState(false, "error")
	assertScanState(t, env, id, "signed_in", "error", 2)
}

func TestUsageRequiresTypedCountsAndExplicitNullOrPrice(t *testing.T) {
	for _, tc := range []struct {
		price, input, exact string
		valid               bool
	}{
		{"null", "1", "false", true},
		{"0", "1", "false", true},
		{"0", "1", "true", true},
		{"0.25", "0", "true", true},
		{"100001", "1", "true", false},
		{"-1", "1", "true", false},
		{"false", "1", "true", false},
		{`"0"`, "1", "true", false},
		{"null", "1.5", "false", false},
		{"null", "1000000001", "false", false},
		{"null", "1", "null", false},
	} {
		raw := fmt.Sprintf(`{"runId":"id","seq":0,"type":"usage","payload":{"inputTokens":%s,"outputTokens":0,"cacheTokens":0,"exact":%s,"costUsd":%s}}`, tc.input, tc.exact, tc.price)
		_, err := parseRunEventsPayload(RunEventsMessage{RunID: "id", Events: []json.RawMessage{json.RawMessage(raw)}})
		if (err == nil) != tc.valid {
			t.Errorf("invalid decision on %s: %v", raw, err)
		}
	}
}
