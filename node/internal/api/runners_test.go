package api

import (
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"net/url"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"golang.org/x/net/websocket"

	"node/internal/events"
	domainv1 "node/internal/gen/app/domain/v1"
	runnersv1 "node/internal/gen/app/runners/v1"
	runsv1 "node/internal/gen/app/runs/v1"
	"node/internal/runner/channel"
	"node/internal/runs"
)

func newRunnerKey() (ed25519.PublicKey, ed25519.PrivateKey, string) {
	pub, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		panic(err)
	}
	return pub, priv, channel.EncodeEd25519PublicKey(pub)
}

func signedAnswer(runnerID string, privKey ed25519.PrivateKey) func(nonce string) any {
	return func(nonce string) any {
		msg := channel.RunnerConnectMessage(runnerID, nonce)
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
		"protocolVersion": channel.ProtocolVersion,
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

func TestRunnerEnrollmentRetriesAfterEventWriteFailure(t *testing.T) {
	n := newNode(t)
	owner := n.signUpOwner(t).GetTokens().GetAccessToken()
	token := issueRunnerEnrollment(t, n, owner)
	ctx := t.Context()
	cursor, err := n.runner.EventLog.Head(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := n.pool.Exec(ctx, `ALTER TABLE events ADD CONSTRAINT refuse_runner_update CHECK (type <> 'runner.updated')`); err != nil {
		t.Fatal(err)
	}
	_, _, publicKey := newRunnerKey()
	_, client := rpcClients(n)
	req := &runnersv1.EnrollRunnerRequest{Token: token, Name: "Enrollment retry", Os: "linux", PublicKey: publicKey}
	if _, err := client.EnrollRunner(ctx, req); codeOf(err) != CodeInternal {
		t.Fatalf("enroll with failed event write: %v", err)
	}
	if runners, err := n.store.List(ctx); err != nil || len(runners) != 0 {
		t.Fatal("failed enrollment left a runner registered")
	}
	if _, err := n.pool.Exec(ctx, `ALTER TABLE events DROP CONSTRAINT refuse_runner_update`); err != nil {
		t.Fatal(err)
	}
	if _, err := client.EnrollRunner(ctx, req); err != nil {
		t.Fatalf("retry with the same code: %v", err)
	}
	page, err := n.runner.EventLog.List(ctx, cursor, 10)
	if err != nil || len(page.Events) != 1 || page.Events[0].GetType() != "runner.updated" {
		t.Fatal("the successful retry did not publish exactly one runner update")
	}
}

func TestConcurrentRunnerEnrollmentsSpendTheCodeOnce(t *testing.T) {
	n := newNode(t)
	owner := n.signUpOwner(t).GetTokens().GetAccessToken()
	token := issueRunnerEnrollment(t, n, owner)
	ctx := t.Context()
	cursor, err := n.runner.EventLog.Head(ctx)
	if err != nil {
		t.Fatal(err)
	}
	start := make(chan struct{})
	_, client := rpcClients(n)
	statuses := make(chan string, 2)
	for _, name := range []string{"Runner one", "Runner two"} {
		_, _, publicKey := newRunnerKey()
		go func() {
			<-start
			_, err := client.EnrollRunner(ctx, &runnersv1.EnrollRunnerRequest{Token: token, Name: name, Os: "linux", PublicKey: publicKey})
			statuses <- codeOf(err)
		}()
	}
	close(start)
	results := map[string]int{<-statuses: 1}
	results[<-statuses]++
	if results[""] != 1 || results[CodeEnrollmentInvalid] != 1 {
		t.Fatalf("want one registration and one refused request, got %v", results)
	}
	if runners, err := n.store.List(ctx); err != nil || len(runners) != 1 {
		t.Fatal("the code did not create exactly one runner")
	}
	page, err := n.runner.EventLog.List(ctx, cursor, 10)
	if err != nil || len(page.Events) != 1 || page.Events[0].GetType() != "runner.updated" {
		t.Fatal("expected one registration event")
	}
}

func TestRunnerEnrollmentRejectsInvalidDetailsWithoutSpendingTheCode(t *testing.T) {
	n := newNode(t)
	owner := n.signUpOwner(t).GetTokens().GetAccessToken()
	token := issueRunnerEnrollment(t, n, owner)
	_, _, publicKey := newRunnerKey()
	_, client := rpcClients(n)
	for _, tc := range []struct{ name, platform string }{
		{"   ", "linux"},
		{strings.Repeat("م", 65), "linux"},
		{"Runner", "freebsd"},
	} {
		_, err := client.EnrollRunner(t.Context(), &runnersv1.EnrollRunnerRequest{Token: token, Name: tc.name, Os: tc.platform, PublicKey: publicKey})
		if codeOf(err) != CodeBadRequest {
			t.Fatalf("invalid runner details: %v", err)
		}
	}
	if runners, err := n.store.List(t.Context()); err != nil || len(runners) != 0 {
		t.Fatal("invalid details left a registered runner")
	}
	response, err := client.EnrollRunner(t.Context(), &runnersv1.EnrollRunnerRequest{Token: token, Name: "  فريق البناء  ", Os: "linux", PublicKey: publicKey})
	if err != nil || response.GetRunner().GetName() != "فريق البناء" || response.GetRunner().GetState() != "offline" {
		t.Fatalf("enrollment retry: %v", err)
	}
}

func TestRunnerEnrollmentRequiresSignInAndExpires(t *testing.T) {
	n := newNode(t)
	_, client := rpcClients(n)
	if _, err := client.CreateRunnerEnrollment(t.Context(), &runnersv1.CreateRunnerEnrollmentRequest{}); codeOf(err) != CodeUnauthorized {
		t.Fatalf("anonymous enrollment: %v", err)
	}
	token := issueRunnerEnrollment(t, n, n.signUpOwner(t).GetTokens().GetAccessToken())
	_, _, key := newRunnerKey()
	n.clock.Advance(16 * time.Minute)
	_, err := client.EnrollRunner(t.Context(), &runnersv1.EnrollRunnerRequest{Token: token, Name: "Late", Os: "macos", PublicKey: key})
	if codeOf(err) != CodeEnrollmentInvalid {
		t.Fatalf("expired enrollment: %v", err)
	}
}

func TestRunnerRevocationAndAccounts(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	ctx := as(t.Context(), token)
	_, client := rpcClients(n)
	runnerID, _ := enrollRunnerIdentity(t, n, token)
	// Insert a local account and a started run for this runner.
	account, err := n.store.InsertLocalCliAccount(t.Context(), nil, runnerID, "claude-code", "claude", "local:claude-code@MacBook")
	if err != nil {
		t.Fatal(err)
	}
	runStore := &runs.Store{DB: n.pool}
	runID := createRunnerTestRun(t, runStore, runnerID, account.GetId())

	accounts, err := client.ListProviderAccounts(ctx, &runnersv1.ListProviderAccountsRequest{})
	if err != nil || len(accounts.GetAccounts()) != 1 || accounts.Accounts[0].State != "active" {
		t.Fatalf("expected active account: %v, %v", accounts, err)
	}
	cursor, err := n.runner.EventLog.Head(ctx)
	if err != nil {
		t.Fatal(err)
	}
	revokeWhileRunIsLocked(t, n, token, runnerID, runID)
	checkRevokedRun(t, n, runStore, runID, cursor)
	list, err := client.ListRunners(ctx, &runnersv1.ListRunnersRequest{})
	if err != nil || len(list.GetRunners()) != 0 {
		t.Fatalf("revoked runner still listed: %v, %v", list, err)
	}
	accounts, err = client.ListProviderAccounts(ctx, &runnersv1.ListProviderAccountsRequest{})
	if err != nil || len(accounts.GetAccounts()) != 1 || accounts.Accounts[0].State != "disabled" {
		t.Fatalf("expected disabled account: %v, %v", accounts, err)
	}
}

func TestRunnerRevocationRequiresRecentSignIn(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	runnerID, _ := enrollRunnerIdentity(t, n, token)
	_, client := rpcClients(n)
	req := &runnersv1.RevokeRunnerRequest{RunnerId: runnerID}
	n.clock.Advance(11 * time.Minute)
	if _, err := client.RevokeRunner(as(t.Context(), token), req); codeOf(err) != CodeReauthRequired {
		t.Fatalf("revocation without recent sign-in: %v", err)
	}
	runner, err := n.store.Find(t.Context(), nil, runnerID, false)
	if err != nil || runner == nil || runner.RevokedAt != nil {
		t.Fatalf("the refused request changed the runner: %v", err)
	}

	fresh, err := n.auth.SignInWithPassword(t.Context(), signInRequest())
	if err != nil {
		t.Fatal(err)
	}
	if _, err := client.RevokeRunner(as(t.Context(), fresh.GetSignIn().GetTokens().GetAccessToken()), req); err != nil {
		t.Fatalf("revoke after signing in again: %v", err)
	}
}

func TestRunnerRevocationRetriesAfterEventWriteFailure(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	runnerID, _ := enrollRunnerIdentity(t, n, token)
	ctx := t.Context()
	account, err := n.store.InsertLocalCliAccount(ctx, nil, runnerID, "claude-code", "claude", "local:claude-code@MacBook")
	if err != nil {
		t.Fatal(err)
	}
	runStore := &runs.Store{DB: n.pool}
	runID := createRunnerTestRun(t, runStore, runnerID, account.GetId())
	cursor, err := n.runner.EventLog.Head(ctx)
	if err != nil {
		t.Fatal(err)
	}
	// Reject the account event after the revocation has staged the runner, account and run updates.
	if _, err := n.pool.Exec(ctx, `ALTER TABLE events ADD CONSTRAINT reject_account_update CHECK (type <> 'provider_account.updated')`); err != nil {
		t.Fatal(err)
	}

	_, client := rpcClients(n)
	req := &runnersv1.RevokeRunnerRequest{RunnerId: runnerID}
	if _, err := client.RevokeRunner(as(ctx, token), req); codeOf(err) != CodeInternal {
		t.Fatalf("revoke with failed event write: %v", err)
	}
	checkRevocationRolledBack(t, n, runStore, runnerID, runID, cursor)
	if _, err := n.pool.Exec(ctx, `ALTER TABLE events DROP CONSTRAINT reject_account_update`); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if _, err := client.RevokeRunner(as(ctx, token), req); err != nil {
			t.Fatalf("retry revocation: %v", err)
		}
		checkRevokedRun(t, n, runStore, runID, cursor)
	}
}

func checkRevocationRolledBack(t *testing.T, n *node, store *runs.Store, runnerID, runID string, cursor int64) {
	t.Helper()
	ctx := t.Context()
	runner, err := n.store.Find(ctx, nil, runnerID, false)
	if err != nil || runner == nil || runner.RevokedAt != nil {
		t.Fatalf("runner revocation was not rolled back: %v", err)
	}
	accounts, err := n.store.ListLocalCliAccounts(ctx, nil, runnerID, false)
	if err != nil || len(accounts) != 1 || accounts[0].Account.GetState() != "active" {
		t.Fatalf("account disable was not rolled back: %v", err)
	}
	run, err := store.Get(ctx, nil, runID, false)
	if err != nil || run == nil || run.Progress.MachineDone || run.Run.GetPauseReason() == "machine_revoked" {
		t.Fatalf("run pause was not rolled back: %v", err)
	}
	if head, err := n.runner.EventLog.Head(ctx); err != nil || head != cursor {
		t.Fatalf("revocation advanced the event cursor from %d to %d: %v", cursor, head, err)
	}
}

func issueRunnerEnrollment(t *testing.T, n *node, ownerToken string) string {
	t.Helper()
	_, client := rpcClients(n)
	issued, err := client.CreateRunnerEnrollment(as(t.Context(), ownerToken), &runnersv1.CreateRunnerEnrollmentRequest{})
	if err != nil || !strings.HasPrefix(issued.GetToken(), "dwe_") {
		t.Fatalf("start runner enrollment: %v", err)
	}
	return issued.Token
}

func enrollRunnerIdentity(t *testing.T, n *node, token string) (string, ed25519.PrivateKey) {
	t.Helper()
	enrollment := issueRunnerEnrollment(t, n, token)
	_, privateKey, publicKey := newRunnerKey()
	_, client := rpcClients(n)
	registered, err := client.EnrollRunner(t.Context(), &runnersv1.EnrollRunnerRequest{Token: enrollment, Name: "MacBook", Os: "macos", PublicKey: publicKey})
	if err != nil || registered.GetRunner().GetId() == "" {
		t.Fatalf("enroll runner: %v", err)
	}
	return registered.Runner.Id, privateKey
}

// A missing run with earlier progress is different from a dispatch still in flight.
func createRunningTestRun(t *testing.T, store *runs.Store, runnerID, accountID string) string {
	t.Helper()
	id := createRunnerTestRun(t, store, runnerID, accountID)
	err := store.InTx(t.Context(), func(tx events.Executor) error {
		_, err := store.ApplyEvents(t.Context(), tx, id, []*domainv1.RunEvent{{RunId: id, Seq: 0, At: "2026-11-22T09:00:00.000Z", Type: "started"}})
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	return id
}

func createRunnerTestRun(t *testing.T, store *runs.Store, runnerID, accountID string) string {
	t.Helper()
	run, err := store.Create(t.Context(), nil, runs.NewRun{
		ID: uuid.NewString(), RunnerID: runnerID, ProviderAccountID: accountID,
		Adapter: "claude-code", Title: "Reconcile invoices", Slug: "reconcile-invoices",
		Workspace: "Work", Project: "Ledger", Prompt: "Reconcile pending invoices",
	})
	if err != nil {
		t.Fatal(err)
	}
	return run.Run.GetId()
}

func checkRevokedRun(t *testing.T, n *node, store *runs.Store, runID string, cursor int64) {
	t.Helper()
	settled, err := store.Get(t.Context(), nil, runID, false)
	if err != nil || settled == nil {
		t.Fatalf("read settled run: %v", err)
	}
	if settled.Run.GetPauseReason() != "machine_revoked" || !settled.Progress.MachineDone {
		t.Fatal("the revoked runner's run remained active")
	}
	published, err := n.runner.EventLog.List(t.Context(), cursor, 10)
	if err != nil {
		t.Fatal(err)
	}
	var types []string
	for _, event := range published.Events {
		types = append(types, event.GetType())
	}
	if !slices.Equal(types, []string{"runner.updated", "provider_account.updated", "run.updated"}) {
		t.Fatalf("revocation published %v", types)
	}
}

func revokeWhileRunIsLocked(t *testing.T, n *node, token, runnerID, runID string) {
	t.Helper()
	_, client := rpcClients(n)
	ctx := as(t.Context(), token)
	done := make(chan error, 1)
	checkEventLogDuringRunUpdate(t, n, runID, func() {
		go func() {
			_, err := client.RevokeRunner(ctx, &runnersv1.RevokeRunnerRequest{RunnerId: runnerID})
			done <- err
		}()
	})
	select {
	case err := <-done:
		if err != nil {
			t.Fatal(err)
		}
	case <-time.After(10 * time.Second):
		t.Fatal("revocation did not finish after releasing the run row")
	}
}

func checkEventLogDuringRunUpdate(t *testing.T, n *node, runID string, start func()) {
	t.Helper()
	ctx := t.Context()
	locker, err := n.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = locker.Rollback(ctx) }()
	if _, err := locker.Exec(ctx, "SELECT id FROM runs WHERE id = $1 FOR UPDATE", runID); err != nil {
		t.Fatal(err)
	}
	var pid int32
	if err := locker.QueryRow(ctx, "SELECT pg_backend_pid()").Scan(&pid); err != nil {
		t.Fatal(err)
	}

	start()
	waitFor(t, func() bool {
		var blocked bool
		err := n.pool.QueryRow(ctx, `SELECT EXISTS (
			SELECT 1 FROM pg_stat_activity WHERE $1::int = ANY(pg_blocking_pids(pid))
		)`, pid).Scan(&blocked)
		return err == nil && blocked
	}, "the runner update did not wait for the run row")

	if _, err := locker.Exec(ctx, "SELECT 1 FROM event_log_head FOR UPDATE NOWAIT"); err != nil {
		t.Fatalf("the runner update locked the event log while waiting for the run: %v", err)
	}
	if err := locker.Rollback(ctx); err != nil {
		t.Fatal(err)
	}
}

func TestRunnerChannelWebSocket(t *testing.T) {
	n := newNode(t, func(o *Options) {
		o.Guard.AllowedOrigins = []string{"http://127.0.0.1"}
	})
	in := n.signUpOwner(t)
	token := in.GetTokens().GetAccessToken()

	runnerID, privKey := enrollRunnerIdentity(t, n, token)

	account, err := n.store.InsertLocalCliAccount(t.Context(), nil, runnerID, "claude-code", "claude", "local:claude-code@MacBook")
	if err != nil {
		t.Fatal(err)
	}
	runStore := &runs.Store{DB: n.pool}
	runID := createRunningTestRun(t, runStore, runnerID, account.GetId())
	cursor, err := n.runner.EventLog.Head(t.Context())
	if err != nil {
		t.Fatal(err)
	}

	ws := connectRunner(t, n, runnerID, privKey)
	if err := websocket.JSON.Send(ws, helloMsg()); err != nil {
		t.Fatalf("failed to send hello: %v", err)
	}

	waitFor(t, func() bool {
		runner, err := n.store.Find(t.Context(), nil, runnerID, false)
		return err == nil && runner != nil && runner.Runner.State == "online"
	}, "runner did not go online over websocket")
	checkHelloSettledRun(t, n, runStore, runID, cursor)
	nextRunID := createRunnerTestRun(t, runStore, runnerID, account.GetId())
	assigned, err := n.store.AssignRun(t.Context(), nil, nextRunID, runnerID, "claude-code")
	if err != nil || !assigned {
		t.Fatalf("assign run for the runner event test: %v", err)
	}
	checkRunnerEventAppend(t, n, ws, runStore, nextRunID)
	checkRunnerScanKeepsDisabledAccount(t, n, ws, runnerID, account.GetId())
	checkRunnerClosePublishesOffline(t, n, ws, runnerID)
}

func connectRunner(t *testing.T, n *node, runnerID string, privKey ed25519.PrivateKey) *websocket.Conn {
	t.Helper()
	u, _ := url.Parse(n.url)
	wsURL := fmt.Sprintf("ws://%s/v1/runners/connect", u.Host)
	ws, err := websocket.Dial(wsURL, "", "http://127.0.0.1")
	if err != nil {
		t.Fatalf("websocket.Dial failed: %v", err)
	}
	t.Cleanup(func() { _ = ws.Close() })
	if err := ws.SetDeadline(time.Now().Add(15 * time.Second)); err != nil {
		t.Fatal(err)
	}

	// Read challenge
	var challenge map[string]any
	if err := websocket.JSON.Receive(ws, &challenge); err != nil {
		t.Fatalf("failed to receive challenge: %v", err)
	}
	if challenge["kind"] != "challenge" || challenge["nonce"] == "" {
		t.Fatalf("unexpected challenge: %v", challenge)
	}
	nonce := challenge["nonce"].(string)

	// Sign challenge and send auth
	authMsg := signedAnswer(runnerID, privKey)(nonce)
	if err := websocket.JSON.Send(ws, authMsg); err != nil {
		t.Fatalf("failed to send auth: %v", err)
	}

	// Read welcome
	var welcome map[string]any
	if err := websocket.JSON.Receive(ws, &welcome); err != nil {
		t.Fatalf("failed to receive welcome: %v", err)
	}
	if welcome["kind"] != "welcome" || welcome["runnerId"] != runnerID {
		t.Fatalf("unexpected welcome: %v", welcome)
	}
	return ws
}

func TestRunnerHelloRollsBackInventoryWhenPublishingFails(t *testing.T) {
	n := newNode(t, func(o *Options) {
		o.Guard.AllowedOrigins = []string{"http://127.0.0.1"}
	})
	ctx := t.Context()
	owner := n.signUpOwner(t)
	runnerID, key := enrollRunnerIdentity(t, n, owner.GetTokens().GetAccessToken())
	cursor, err := n.runner.EventLog.Head(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := n.pool.Exec(ctx, `ALTER TABLE events ADD CONSTRAINT reject_runner_inventory_event
		CHECK (type <> 'provider_account.updated') NOT VALID`); err != nil {
		t.Fatal(err)
	}
	failed := connectRunner(t, n, runnerID, key)
	if err := websocket.JSON.Send(failed, helloMsg()); err != nil {
		t.Fatal(err)
	}
	var message map[string]any
	if err := websocket.JSON.Receive(failed, &message); err == nil {
		t.Fatalf("the runner received a message after its inventory could not be published: %v", message)
	}
	waitFor(t, func() bool { return !n.hub.IsConnected(runnerID) }, "the failed hello kept the runner connected")
	checkUnpublishedRunnerInventory(t, n, runnerID, cursor)

	if _, err := n.pool.Exec(ctx, "ALTER TABLE events DROP CONSTRAINT reject_runner_inventory_event"); err != nil {
		t.Fatal(err)
	}
	retry := connectRunner(t, n, runnerID, key)
	if err := websocket.JSON.Send(retry, helloMsg()); err != nil {
		t.Fatal(err)
	}
	waitFor(t, func() bool { return n.hub.ReadyForCommands(runnerID) }, "the same runner did not reconnect")
	accounts, err := n.store.ListLocalCliAccounts(ctx, nil, runnerID, false)
	if err != nil || len(accounts) != 1 || accounts[0].Account.GetState() != "active" {
		t.Fatalf("expected one active account after reconnect: %v", err)
	}
	page, err := n.runner.EventLog.List(ctx, cursor, 10)
	if err != nil || len(page.Events) != 2 ||
		page.Events[0].GetType() != "runner.updated" || page.Events[1].GetType() != "provider_account.updated" {
		t.Fatalf("expected one runner update and one account update after reconnect: %v", err)
	}
}

func checkUnpublishedRunnerInventory(t *testing.T, n *node, runnerID string, cursor int64) {
	t.Helper()
	ctx := t.Context()
	runner, err := n.store.Find(ctx, nil, runnerID, false)
	if err != nil || runner == nil || runner.Runner.GetState() != "offline" || len(runner.Runner.GetTools()) != 0 {
		t.Fatalf("the failed hello changed persisted runner inventory: %v", err)
	}
	accounts, err := n.store.ListLocalCliAccounts(ctx, nil, runnerID, false)
	if err != nil || len(accounts) != 0 {
		t.Fatalf("the failed hello left provider accounts behind: %v", err)
	}
	page, err := n.runner.EventLog.List(ctx, cursor, 10)
	if err != nil || len(page.Events) != 0 {
		t.Fatalf("the failed hello published events: %v", err)
	}
}

func checkRunnerClosePublishesOffline(t *testing.T, n *node, ws *websocket.Conn, runnerID string) {
	t.Helper()
	ctx := t.Context()
	cursor, err := n.runner.EventLog.Head(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if err := ws.Close(); err != nil {
		t.Fatal(err)
	}
	waitFor(t, func() bool {
		runner, err := n.store.Find(ctx, nil, runnerID, false)
		return err == nil && runner != nil && runner.Runner.GetState() == "offline"
	}, "the runner stayed online after disconnecting")
	page, err := n.runner.EventLog.List(ctx, cursor, 10)
	if err != nil || len(page.Events) != 1 {
		t.Fatalf("disconnect should publish one update, got %v: %v", page.Events, err)
	}
	event := page.Events[0]
	fields := event.GetPayload().GetFields()
	if event.GetType() != "runner.updated" || fields["id"].GetStringValue() != runnerID ||
		fields["state"].GetStringValue() != "offline" {
		t.Fatalf("disconnect published the wrong runner state: %v", event)
	}
}

func checkRunnerScanKeepsDisabledAccount(t *testing.T, n *node, ws *websocket.Conn, runnerID, accountID string) {
	t.Helper()
	ctx := t.Context()
	disabled := "disabled"
	if _, err := n.store.UpdateAccount(ctx, nil, accountID, &disabled, nil); err != nil {
		t.Fatal(err)
	}
	cursor, err := n.runner.EventLog.Head(ctx)
	if err != nil {
		t.Fatal(err)
	}
	tools := []map[string]any{
		{"name": "claude-code", "kind": "agent", "status": "signed_in", "signed_in": true, "version": "2.0.0"},
		{"name": "codex", "kind": "agent", "status": "signed_out", "signed_in": false, "version": "1.0.0"},
	}
	if err := websocket.JSON.Send(ws, map[string]any{"kind": "scan", "tools": tools, "canAuthorize": true}); err != nil {
		t.Fatal(err)
	}
	if err := ws.SetReadDeadline(time.Now().Add(10 * time.Second)); err != nil {
		t.Fatal(err)
	}
	if err := websocket.JSON.Send(ws, map[string]any{"kind": "heartbeat", "activeRuns": []string{}}); err != nil {
		t.Fatal(err)
	}
	var ack struct {
		Kind string `json:"kind"`
	}
	if err := websocket.JSON.Receive(ws, &ack); err != nil || ack.Kind != "heartbeat.ack" {
		t.Fatalf("runner did not complete scan before acknowledging heartbeat: %+v, %v", ack, err)
	}
	accounts, err := n.store.ListLocalCliAccounts(ctx, nil, runnerID, false)
	if err != nil || len(accounts) != 1 || accounts[0].Account.GetId() != accountID || accounts[0].Account.GetState() != disabled {
		t.Fatalf("scan modified the disabled account or added a signed-out account: %v", err)
	}
	page, err := n.runner.EventLog.List(ctx, cursor, 10)
	if err != nil || len(page.Events) != 1 || page.Events[0].GetType() != "runner.updated" {
		t.Fatalf("scan should publish only the runner update: %v", err)
	}
}

func checkRunnerEventAppend(t *testing.T, n *node, ws *websocket.Conn, store *runs.Store, runID string) {
	t.Helper()
	ctx := t.Context()
	cursor, err := n.runner.EventLog.Head(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if err := ws.SetReadDeadline(time.Now().Add(10 * time.Second)); err != nil {
		t.Fatal(err)
	}
	const activity = "Reconciled the outstanding invoices"
	const seq = int64(0)
	batch := map[string]any{
		"kind": "run.events", "runId": runID,
		"events": []map[string]any{
			{
				"runId": runID, "seq": seq, "at": n.clock.Now().Format(time.RFC3339Nano),
				"type": "activity", "payload": map[string]any{"summary": activity},
			},
		},
	}
	send := func() {
		if err := websocket.JSON.Send(ws, batch); err != nil {
			t.Fatal(err)
		}
	}
	checkEventLogDuringRunUpdate(t, n, runID, send)
	expectRunnerEventAck(t, ws, runID, seq)
	run, err := store.Get(ctx, nil, runID, false)
	if err != nil || run == nil || run.Run.GetActivity() != activity {
		t.Fatalf("event did not update the run: %v", err)
	}
	page, err := n.runner.EventLog.List(ctx, cursor, 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(page.Events) != 2 || page.Events[0].GetType() != "run.event" || page.Events[1].GetType() != "run.updated" {
		t.Fatal("the runner batch did not publish the event before the projected update")
	}

	// A runner that did not receive the acknowledgement sends the same saved batch again.
	// It needs another acknowledgement, and clients following the log must see no new events.
	send()
	expectRunnerEventAck(t, ws, runID, seq)
	replayed, err := n.runner.EventLog.List(ctx, page.LastSeq, 10)
	if err != nil || len(replayed.Events) != 0 {
		t.Fatalf("acknowledging a replay published additional events: %v", err)
	}
}

func expectRunnerEventAck(t *testing.T, ws *websocket.Conn, runID string, seq int64) {
	t.Helper()
	var ack struct {
		Kind  string `json:"kind"`
		RunID string `json:"runId"`
		Seq   *int64 `json:"seq"`
	}
	if err := websocket.JSON.Receive(ws, &ack); err != nil || ack.Kind != "run.ack" ||
		ack.RunID != runID || ack.Seq == nil || *ack.Seq != seq {
		t.Fatalf("expected an acknowledgment for the run at sequence %d: %+v, %v", seq, ack, err)
	}
}

func checkHelloSettledRun(t *testing.T, n *node, store *runs.Store, runID string, cursor int64) {
	t.Helper()
	run, err := store.Get(t.Context(), nil, runID, false)
	if err != nil || run == nil {
		t.Fatalf("read run after hello: %v", err)
	}
	if run.Run.GetPauseReason() != "machine_lost" || !run.Progress.MachineDone {
		t.Fatal("hello left a run active that the machine no longer has")
	}
	page, err := n.runner.EventLog.List(t.Context(), cursor, 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(page.Events) < 2 || page.Events[0].GetType() != "runner.updated" || page.Events[len(page.Events)-1].GetType() != "run.updated" {
		t.Fatal("hello did not publish the machine update before the run update")
	}
}

// A missed Stop before the first event cannot settle an outstanding dispatch.
// After observed progress, cancellation is enforced on the next heartbeat.
func TestR12TimedOutStopReachesTheMachineAtItsNextHeartbeat(t *testing.T) {
	n := newNode(t, func(o *Options) { o.Guard.AllowedOrigins = []string{"http://127.0.0.1"} })
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	client, _ := rpcClients(n)
	id, key := enrollRunnerIdentity(t, n, token)
	account, err := n.store.InsertLocalCliAccount(t.Context(), nil, id, "claude-code", "claude", "local:claude-code@MacBook")
	if err != nil {
		t.Fatal(err)
	}
	ws := connectRunner(t, n, id, key)
	send := func(frame any) {
		if err := websocket.JSON.Send(ws, frame); err != nil {
			t.Fatal(err)
		}
	}
	send(helloMsg())
	waitFor(t, func() bool {
		r, err := n.store.Find(t.Context(), nil, id, false)
		return err == nil && r != nil && r.Runner.State == "online"
	}, "machine did not connect")
	runID := createRunnerTestRun(t, &runs.Store{DB: n.pool}, id, account.GetId())
	if assigned, err := n.store.AssignRun(t.Context(), nil, runID, id, "claude-code"); err != nil || !assigned {
		t.Fatalf("assign run: %v", err)
	}
	req := &runsv1.StopRunRequest{RunId: runID}
	if _, err := client.StopRun(as(t.Context(), token), req); codeOf(err) != CodeRunnerUnavailable {
		t.Fatalf("an unanswered stop before dispatch confirmation must stay uncertain: %v", err)
	}
	receiveStopFrame(t, ws, runID, "run.stop")
	send(map[string]any{
		"kind": "run.events", "runId": runID,
		"events": []map[string]any{{
			"runId": runID, "seq": 0, "at": n.clock.Now().Format(time.RFC3339Nano),
			"type": "started", "payload": map[string]any{"adapter": "claude-code", "adapterVersion": "1"},
		}},
	})
	expectRunnerEventAck(t, ws, runID, 0)
	stopped, err := client.StopRun(as(t.Context(), token), req)
	if err != nil || stopped.GetRun().GetState() != "cancelled" {
		t.Fatal("timed out stop did not cancel the run")
	}
	receive := func(kind string) string {
		return receiveStopFrame(t, ws, runID, kind)
	}
	first := receive("run.stop")
	beat := map[string]any{"kind": "heartbeat", "activeRuns": []string{runID}}
	send(beat)
	receive("heartbeat.ack")
	next := receive("run.stop")
	if next == first {
		t.Fatal("reused the expired command")
	}
	send(map[string]any{"kind": "command.result", "commandId": next, "error": nil})
	send(beat)
	receive("heartbeat.ack")
	// A subsequent frame fences the previous heartbeat's processing.
	send(map[string]any{"kind": "heartbeat", "activeRuns": []string{}})
	receive("heartbeat.ack")
}

func receiveStopFrame(t *testing.T, ws *websocket.Conn, runID, kind string) string {
	t.Helper()
	var msg struct{ Kind, RunID, CommandID string }
	if err := websocket.JSON.Receive(ws, &msg); err != nil {
		t.Fatal(err)
	}
	if msg.Kind != kind || (kind == "run.stop" && (msg.RunID != runID || msg.CommandID == "")) {
		t.Fatalf("expected %s for the selected run, got %s", kind, msg.Kind)
	}
	return msg.CommandID
}
