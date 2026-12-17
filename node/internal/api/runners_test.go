package api

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"golang.org/x/net/websocket"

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
		"kind":           "hello",
		"name":           "MacBook",
		"os":             "macos",
		"homeFolder":     "/Users/layla/Diwan",
		"maxConcurrency": 2,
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

func authHeader(token string) string {
	return "Bearer " + token
}

func postHTTPJSON(client *http.Client, targetURL string, body any, token ...string) (int, []byte, error) {
	var bodyReader io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return 0, nil, err
		}
		bodyReader = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(context.Background(), http.MethodPost, targetURL, bodyReader)
	if err != nil {
		return 0, nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	if len(token) > 0 && token[0] != "" {
		req.Header.Set("Authorization", authHeader(token[0]))
	}
	resp, err := client.Do(req)
	if err != nil {
		return 0, nil, err
	}
	defer func() { _ = resp.Body.Close() }()
	data, err := io.ReadAll(resp.Body)
	return resp.StatusCode, data, err
}

func getHTTPJSON(client *http.Client, targetURL string, token ...string) (int, []byte, error) {
	req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, targetURL, nil)
	if err != nil {
		return 0, nil, err
	}
	if len(token) > 0 && token[0] != "" {
		req.Header.Set("Authorization", authHeader(token[0]))
	}
	resp, err := client.Do(req)
	if err != nil {
		return 0, nil, err
	}
	defer func() { _ = resp.Body.Close() }()
	data, err := io.ReadAll(resp.Body)
	return resp.StatusCode, data, err
}

func TestRunnerEnrollmentHTTP(t *testing.T) {
	t.Run("needs a signed-in owner, and gives a dwe_ token for 15 minutes", testEnrollNeedsSignedInOwner)
	t.Run("is a step-up operation: an old sign-in must re-authenticate", testEnrollStepUpReauth)
	t.Run("works once per token, and never after it expires", testEnrollWorksOnceAndExpires)
	t.Run("refuses a public key that is not Ed25519, without using up the token", testEnrollRefusesNonEd25519Key)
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
	body := map[string]any{"token": token, "name": "Enrollment retry", "os": "linux", "publicKey": publicKey}
	url := n.url + "/v1/runners"
	if status, _, err := postHTTPJSON(n.http, url, body); err != nil || status != http.StatusInternalServerError {
		t.Fatalf("enroll with failed event write: status %d, error %v", status, err)
	}
	if runners, err := n.store.List(ctx); err != nil || len(runners) != 0 {
		t.Fatal("failed enrollment left a runner registered")
	}
	if _, err := n.pool.Exec(ctx, `ALTER TABLE events DROP CONSTRAINT refuse_runner_update`); err != nil {
		t.Fatal(err)
	}
	if status, _, err := postHTTPJSON(n.http, url, body); err != nil || status != http.StatusCreated {
		t.Fatalf("retry with the same code: status %d, error %v", status, err)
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
	statuses := make(chan int, 2)
	for _, name := range []string{"Runner one", "Runner two"} {
		_, _, publicKey := newRunnerKey()
		go func() {
			<-start
			status, _, err := postHTTPJSON(n.http, n.url+"/v1/runners", map[string]any{
				"token": token, "name": name, "os": "linux", "publicKey": publicKey,
			})
			if err != nil {
				t.Error(err)
			}
			statuses <- status
		}()
	}
	close(start)
	results := map[int]int{<-statuses: 1}
	results[<-statuses]++
	if results[http.StatusCreated] != 1 || results[http.StatusUnauthorized] != 1 {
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
	url := n.url + "/v1/runners"
	for _, tc := range []struct{ name, field, value string }{
		{"blank machine name", "name", "   "},
		{"overlong machine name", "name", strings.Repeat("م", 65)},
		{"unsupported platform", "os", "freebsd"},
		{"unknown input field", "workspace", "Home"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			body := map[string]any{"token": token, "name": "Runner", "os": "linux", "publicKey": publicKey}
			body[tc.field] = tc.value
			if status, _, err := postHTTPJSON(n.http, url, body); err != nil || status != http.StatusBadRequest {
				t.Fatalf("invalid runner details: status %d, error %v", status, err)
			}
		})
	}
	body := map[string]any{"token": token, "name": "  فريق البناء  ", "os": "linux", "publicKey": publicKey}
	encoded, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	request, err := http.NewRequestWithContext(t.Context(), http.MethodPost, url, bytes.NewReader(append(encoded, " {}"...)))
	if err != nil {
		t.Fatal(err)
	}
	request.Header.Set("Content-Type", "application/json")
	if reply := contractDo(t, request); reply.status != http.StatusBadRequest || reply.code() != CodeBadRequest {
		t.Fatalf("runner registration accepted multiple JSON values: status %d", reply.status)
	}
	if runners, err := n.store.List(t.Context()); err != nil || len(runners) != 0 {
		t.Fatal("invalid details left a registered runner")
	}
	status, data, err := postHTTPJSON(n.http, url, body)
	if err != nil || status != http.StatusCreated {
		t.Fatalf("enrollment retry: status %d, error %v", status, err)
	}
	var runner struct{ Name string }
	if err := json.Unmarshal(data, &runner); err != nil || runner.Name != "فريق البناء" {
		t.Fatal("the registered name did not preserve the Arabic text without surrounding spaces")
	}
}

func testEnrollNeedsSignedInOwner(t *testing.T) {
	n := newNode(t)
	// Refused without auth
	statusCode, _, err := postHTTPJSON(n.http, n.url+"/v1/runners/enrollments", nil)
	if err != nil || statusCode != 401 {
		t.Fatalf("expected 401 without auth, got %v (err: %v)", statusCode, err)
	}

	in := n.signUpOwner(t)
	statusCode, data, err := postHTTPJSON(n.http, n.url+"/v1/runners/enrollments", nil, in.GetTokens().GetAccessToken())
	if err != nil || statusCode != 201 {
		t.Fatalf("expected 201, got %v: %s", statusCode, string(data))
	}
	var enrollRes struct {
		Token     string `json:"token"`
		ExpiresAt string `json:"expiresAt"`
	}
	if err := json.Unmarshal(data, &enrollRes); err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(enrollRes.Token, "dwe_") {
		t.Fatalf("expected dwe_ prefix, got %s", enrollRes.Token)
	}
}

func testEnrollStepUpReauth(t *testing.T) {
	n := newNode(t)
	in := n.signUpOwner(t)
	n.clock.Advance(11 * time.Minute)

	statusCode, data, err := postHTTPJSON(n.http, n.url+"/v1/runners/enrollments", nil, in.GetTokens().GetAccessToken())
	if err != nil || statusCode != 401 {
		t.Fatalf("expected 401 reauth, got %v", statusCode)
	}
	var errRes map[string]any
	_ = json.Unmarshal(data, &errRes)
	if errRes["code"] != CodeReauthRequired {
		t.Fatalf("expected code %s, got %v", CodeReauthRequired, errRes["code"])
	}
}

func testEnrollWorksOnceAndExpires(t *testing.T) {
	n := newNode(t)
	in := n.signUpOwner(t)

	// Create token
	statusCode, data, _ := postHTTPJSON(n.http, n.url+"/v1/runners/enrollments", nil, in.GetTokens().GetAccessToken())
	if statusCode != 201 {
		t.Fatal(statusCode)
	}
	var enrollRes struct {
		Token string `json:"token"`
	}
	_ = json.Unmarshal(data, &enrollRes)

	_, _, pubKey := newRunnerKey()

	// First enroll works
	statusCode, data, err := postHTTPJSON(n.http, n.url+"/v1/runners", map[string]any{
		"token":     enrollRes.Token,
		"name":      "MacBook",
		"os":        "macos",
		"publicKey": pubKey,
	})
	if err != nil || statusCode != 201 {
		t.Fatalf("first enroll expected 201, got %v: %s", statusCode, string(data))
	}
	var runnerRes map[string]any
	_ = json.Unmarshal(data, &runnerRes)
	if runnerRes["name"] != "MacBook" || runnerRes["state"] != "offline" {
		t.Fatalf("unexpected runner: %v", runnerRes)
	}

	// Second enroll with same token fails
	statusCode, data, _ = postHTTPJSON(n.http, n.url+"/v1/runners", map[string]any{
		"token":     enrollRes.Token,
		"name":      "MacBook2",
		"os":        "macos",
		"publicKey": pubKey,
	})
	if statusCode != 401 {
		t.Fatalf("reuse token expected 401, got %v", statusCode)
	}
	var errRes map[string]any
	_ = json.Unmarshal(data, &errRes)
	if errRes["code"] != "enrollment_invalid" {
		t.Fatalf("expected enrollment_invalid, got %v", errRes["code"])
	}

	// Expired token
	_, data, _ = postHTTPJSON(n.http, n.url+"/v1/runners/enrollments", nil, in.GetTokens().GetAccessToken())
	_ = json.Unmarshal(data, &enrollRes)
	n.clock.Advance(16 * time.Minute)

	statusCode, _, _ = postHTTPJSON(n.http, n.url+"/v1/runners", map[string]any{
		"token":     enrollRes.Token,
		"name":      "Late MacBook",
		"os":        "macos",
		"publicKey": pubKey,
	})
	if statusCode != 401 {
		t.Fatalf("expired token expected 401, got %v", statusCode)
	}
}

func testEnrollRefusesNonEd25519Key(t *testing.T) {
	n := newNode(t)
	in := n.signUpOwner(t)

	_, data, _ := postHTTPJSON(n.http, n.url+"/v1/runners/enrollments", nil, in.GetTokens().GetAccessToken())
	var enrollRes struct {
		Token string `json:"token"`
	}
	_ = json.Unmarshal(data, &enrollRes)

	// Bad public key
	statusCode, data, _ := postHTTPJSON(n.http, n.url+"/v1/runners", map[string]any{
		"token":     enrollRes.Token,
		"name":      "MacBook",
		"os":        "macos",
		"publicKey": "not-valid-base64",
	})
	if statusCode != 400 {
		t.Fatalf("bad key expected 400, got %v", statusCode)
	}
	var errRes map[string]any
	_ = json.Unmarshal(data, &errRes)
	if errRes["code"] != CodeBadRequest {
		t.Fatalf("expected bad_request, got %v", errRes["code"])
	}

	// Token was not used up: valid enroll succeeds
	_, _, pubKey := newRunnerKey()
	statusCode, _, _ = postHTTPJSON(n.http, n.url+"/v1/runners", map[string]any{
		"token":     enrollRes.Token,
		"name":      "MacBook",
		"os":        "macos",
		"publicKey": pubKey,
	})
	if statusCode != 201 {
		t.Fatalf("valid enroll with same token expected 201, got %v", statusCode)
	}
}

func TestRunnerRevocationAndAccountsHTTP(t *testing.T) {
	n := newNode(t)
	in := n.signUpOwner(t)
	token := in.GetTokens().GetAccessToken()
	runnerID, _ := enrollRunnerIdentity(t, n, token)

	// List runners
	statusCode, data, _ := getHTTPJSON(n.http, n.url+"/v1/runners", token)
	if statusCode != 200 {
		t.Fatalf("list runners expected 200, got %v", statusCode)
	}
	var listRes struct {
		Runners []map[string]any `json:"runners"`
	}
	_ = json.Unmarshal(data, &listRes)
	if len(listRes.Runners) != 1 || listRes.Runners[0]["id"] != runnerID {
		t.Fatalf("unexpected runners list: %v", listRes.Runners)
	}

	// Insert a local account and a started run for this runner.
	account, err := n.store.InsertLocalCliAccount(t.Context(), nil, runnerID, "claude-code", "claude", "local:claude-code@MacBook")
	if err != nil {
		t.Fatal(err)
	}
	runStore := &runs.Store{DB: n.pool}
	runID := createRunnerTestRun(t, runStore, runnerID, account.GetId())

	// List provider accounts
	statusCode, data, _ = getHTTPJSON(n.http, n.url+"/v1/provider-accounts", token)
	if statusCode != 200 {
		t.Fatalf("list accounts expected 200, got %v", statusCode)
	}
	var acctsRes struct {
		Accounts []map[string]any `json:"accounts"`
	}
	_ = json.Unmarshal(data, &acctsRes)
	if len(acctsRes.Accounts) != 1 || acctsRes.Accounts[0]["state"] != "active" {
		t.Fatalf("unexpected accounts: %v", acctsRes.Accounts)
	}
	cursor, err := n.runner.EventLog.Head(t.Context())
	if err != nil {
		t.Fatal(err)
	}

	// Revoke runner while another transaction still holds one of its run rows.
	statusCode, data = revokeWhileRunIsLocked(t, n, token, runnerID, runID)
	if statusCode != 200 {
		t.Fatalf("revoke expected 200, got %v: %s", statusCode, string(data))
	}
	var revokedRes map[string]any
	_ = json.Unmarshal(data, &revokedRes)
	if revokedRes["state"] != "offline" {
		t.Fatalf("expected state offline, got %v", revokedRes["state"])
	}
	checkRevokedRun(t, n, runStore, runID, cursor)

	// List runners now empty
	_, data, _ = getHTTPJSON(n.http, n.url+"/v1/runners", token)
	_ = json.Unmarshal(data, &listRes)
	if len(listRes.Runners) != 0 {
		t.Fatalf("expected 0 runners after revoke, got %d", len(listRes.Runners))
	}

	// Account now disabled
	_, data, _ = getHTTPJSON(n.http, n.url+"/v1/provider-accounts", token)
	_ = json.Unmarshal(data, &acctsRes)
	if len(acctsRes.Accounts) != 1 || acctsRes.Accounts[0]["state"] != "disabled" {
		t.Fatalf("expected account disabled, got %v", acctsRes.Accounts)
	}

	// Revoke unknown runner: 404
	statusCode, data, _ = postHTTPJSON(n.http, n.url+"/v1/runners/"+uuid.NewString()+"/revoke", nil, token)
	if statusCode != 404 {
		t.Fatalf("revoke unknown runner expected 404, got %v: %s", statusCode, string(data))
	}
}

func TestRunnerRevocationRequiresRecentSignIn(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	runnerID, _ := enrollRunnerIdentity(t, n, token)
	revokeURL := n.url + "/v1/runners/" + runnerID + "/revoke"

	n.clock.Advance(11 * time.Minute)
	status, data, err := postHTTPJSON(n.http, revokeURL, nil, token)
	if err != nil || status != http.StatusUnauthorized {
		t.Fatalf("revoke with an older sign-in: status %d, error %v", status, err)
	}
	var problem struct{ Code string }
	if err := json.Unmarshal(data, &problem); err != nil || problem.Code != CodeReauthRequired {
		t.Fatalf("revoke refusal: code %q, error %v", problem.Code, err)
	}
	runner, err := n.store.Find(t.Context(), nil, runnerID, false)
	if err != nil || runner == nil || runner.RevokedAt != nil {
		t.Fatalf("the refused request changed the runner: %v", err)
	}

	fresh, err := n.auth.SignInWithPassword(t.Context(), signInRequest())
	if err != nil {
		t.Fatal(err)
	}
	status, _, err = postHTTPJSON(n.http, revokeURL, nil, fresh.GetSignIn().GetTokens().GetAccessToken())
	if err != nil || status != http.StatusOK {
		t.Fatalf("revoke after signing in again: status %d, error %v", status, err)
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

	revokeURL := n.url + "/v1/runners/" + runnerID + "/revoke"
	if status, _, err := postHTTPJSON(n.http, revokeURL, nil, token); err != nil || status != http.StatusInternalServerError {
		t.Fatalf("revoke with failed event write: status %d, error %v", status, err)
	}
	checkRevocationRolledBack(t, n, runStore, runnerID, runID, cursor)

	if _, err := n.pool.Exec(ctx, `ALTER TABLE events DROP CONSTRAINT reject_account_update`); err != nil {
		t.Fatal(err)
	}
	if status, _, err := postHTTPJSON(n.http, revokeURL, nil, token); err != nil || status != http.StatusOK {
		t.Fatalf("retry revocation: status %d, error %v", status, err)
	}
	checkRevokedRun(t, n, runStore, runID, cursor)

	if status, _, err := postHTTPJSON(n.http, revokeURL, nil, token); err != nil || status != http.StatusOK {
		t.Fatalf("repeat revocation: status %d, error %v", status, err)
	}
	checkRevokedRun(t, n, runStore, runID, cursor)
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
	status, data, err := postHTTPJSON(n.http, n.url+"/v1/runners/enrollments", nil, ownerToken)
	if err != nil || status != http.StatusCreated {
		t.Fatalf("start runner enrollment: status %d, error %v", status, err)
	}
	var enrollment struct {
		Token string `json:"token"`
	}
	if err := json.Unmarshal(data, &enrollment); err != nil || enrollment.Token == "" {
		t.Fatalf("read enrollment response: %v", err)
	}
	return enrollment.Token
}

func enrollRunnerIdentity(t *testing.T, n *node, token string) (string, ed25519.PrivateKey) {
	t.Helper()
	enrollment := issueRunnerEnrollment(t, n, token)
	_, privateKey, publicKey := newRunnerKey()
	status, data, err := postHTTPJSON(n.http, n.url+"/v1/runners", map[string]any{
		"token": enrollment, "name": "MacBook", "os": "macos", "publicKey": publicKey,
	})
	if err != nil || status != http.StatusCreated {
		t.Fatalf("enroll runner: status %d, error %v", status, err)
	}
	var runner struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(data, &runner); err != nil || runner.ID == "" {
		t.Fatalf("read runner response: %v", err)
	}
	return runner.ID, privateKey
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

func revokeWhileRunIsLocked(t *testing.T, n *node, token, runnerID, runID string) (int, []byte) {
	t.Helper()
	type outcome struct {
		status int
		data   []byte
		err    error
	}
	done := make(chan outcome, 1)
	checkEventLogDuringRunUpdate(t, n, runID, func() {
		go func() {
			status, data, err := postHTTPJSON(n.http, n.url+"/v1/runners/"+runnerID+"/revoke", nil, token)
			done <- outcome{status: status, data: data, err: err}
		}()
	})
	select {
	case result := <-done:
		if result.err != nil {
			t.Fatal(result.err)
		}
		return result.status, result.data
	case <-time.After(10 * time.Second):
		t.Fatal("revocation did not finish after releasing the run row")
		return 0, nil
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
	runID := createRunnerTestRun(t, runStore, runnerID, account.GetId())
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
	if err := websocket.JSON.Send(ws, map[string]any{"kind": "scan", "tools": tools}); err != nil {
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

// Leave the first stop unanswered. The HTTP caller must see cancellation even
// while the machine still reports the run on the same connection.
func TestR12TimedOutStopReachesTheMachineAtItsNextHeartbeat(t *testing.T) {
	n := newNode(t, func(o *Options) { o.Guard.AllowedOrigins = []string{"http://127.0.0.1"} })
	c := desktopClient{base: n.url, token: n.signUpOwner(t).GetTokens().GetAccessToken()}
	id, key := enrollRunnerIdentity(t, n, c.token)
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
	stopped := c.request(t, "POST", "/v1/runs/"+runID+"/stop", nil, 200)
	if stopped.body["state"] != "cancelled" {
		t.Fatal("timed out stop did not cancel the run")
	}
	receive := func(kind string) string {
		var msg struct{ Kind, RunID, CommandID string }
		if err := websocket.JSON.Receive(ws, &msg); err != nil {
			t.Fatal(err)
		}
		if msg.Kind != kind || (kind == "run.stop" && (msg.RunID != runID || msg.CommandID == "")) {
			t.Fatalf("expected %s for the selected run, got %s", kind, msg.Kind)
		}
		return msg.CommandID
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
