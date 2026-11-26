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
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"golang.org/x/net/websocket"

	"node/internal/runner/channel"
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
		"homeFolder":     "/Users/layla/Moca Studio",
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

	// Enroll runner
	_, data, _ := postHTTPJSON(n.http, n.url+"/v1/runners/enrollments", nil, token)
	var enrollRes struct {
		Token string `json:"token"`
	}
	_ = json.Unmarshal(data, &enrollRes)
	_, _, pubKey := newRunnerKey()
	statusCode, data, _ := postHTTPJSON(n.http, n.url+"/v1/runners", map[string]any{
		"token":     enrollRes.Token,
		"name":      "MacBook",
		"os":        "macos",
		"publicKey": pubKey,
	})
	if statusCode != 201 {
		t.Fatal(statusCode)
	}
	var runnerRes map[string]any
	_ = json.Unmarshal(data, &runnerRes)
	runnerID := runnerRes["id"].(string)

	// List runners
	statusCode, data, _ = getHTTPJSON(n.http, n.url+"/v1/runners", token)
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

	// Insert local account for this runner
	_, _ = n.store.InsertLocalCliAccount(t.Context(), nil, runnerID, "claude-code", "claude", "local:claude-code@MacBook")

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

	// Revoke runner
	statusCode, data, _ = postHTTPJSON(n.http, n.url+"/v1/runners/"+runnerID+"/revoke", nil, token)
	if statusCode != 200 {
		t.Fatalf("revoke expected 200, got %v: %s", statusCode, string(data))
	}
	var revokedRes map[string]any
	_ = json.Unmarshal(data, &revokedRes)
	if revokedRes["state"] != "offline" {
		t.Fatalf("expected state offline, got %v", revokedRes["state"])
	}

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

func TestRunnerChannelWebSocket(t *testing.T) {
	n := newNode(t, func(o *Options) {
		o.Guard.AllowedOrigins = []string{"http://127.0.0.1"}
	})
	in := n.signUpOwner(t)
	token := in.GetTokens().GetAccessToken()

	// Enroll runner
	_, data, _ := postHTTPJSON(n.http, n.url+"/v1/runners/enrollments", nil, token)
	var enrollRes struct {
		Token string `json:"token"`
	}
	_ = json.Unmarshal(data, &enrollRes)
	_, privKey, pubKey := newRunnerKey()
	statusCode, data, _ := postHTTPJSON(n.http, n.url+"/v1/runners", map[string]any{
		"token":     enrollRes.Token,
		"name":      "MacBook",
		"os":        "macos",
		"publicKey": pubKey,
	})
	if statusCode != 201 {
		t.Fatal(statusCode)
	}
	var runnerRes map[string]any
	_ = json.Unmarshal(data, &runnerRes)
	runnerID := runnerRes["id"].(string)

	// Dial WebSocket
	u, _ := url.Parse(n.url)
	wsURL := fmt.Sprintf("ws://%s/v1/runners/connect", u.Host)
	// Runners send no Origin (native clients); Guard refuses forged browser Origins.
	ws, err := websocket.Dial(wsURL, "", "http://127.0.0.1")
	if err != nil {
		t.Fatalf("websocket.Dial failed: %v", err)
	}
	defer func() { _ = ws.Close() }()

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

	// Send hello
	if err := websocket.JSON.Send(ws, helloMsg()); err != nil {
		t.Fatalf("failed to send hello: %v", err)
	}

	// Check runner goes online
	deadline := time.Now().Add(3 * time.Second)
	online := false
	for time.Now().Before(deadline) {
		r, _ := n.store.Find(t.Context(), nil, runnerID, false)
		if r != nil && r.Runner.State == "online" {
			online = true
			break
		}
		time.Sleep(20 * time.Millisecond)
	}
	if !online {
		t.Fatal("runner did not go online over websocket")
	}
}
