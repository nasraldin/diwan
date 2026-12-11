package api

import (
	"bytes"
	"context"
	"net/http/httptest"
	"testing"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"github.com/jackc/pgx/v5/pgxpool"

	"node/internal/gen/app/auth/v1/authv1connect"
)

func serveAssembledNode(t *testing.T, pool *pgxpool.Pool, cfg AssembleConfig, key []byte) *httptest.Server {
	t.Helper()
	assembled, err := assembleWithKey(t.Context(), pool, cfg, key)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(assembled.Close)
	server := httptest.NewServer(assembled.Handler)
	t.Cleanup(server.Close)
	return server
}

func TestAssembledNodeServesTheDesktop(t *testing.T) {
	cfg := AssembleConfig{Version: "1.2.3", Origins: []string{testOrigin}, Migrated: func(context.Context) bool { return true }}
	server := serveAssembledNode(t, database(t), cfg, bytes.Repeat([]byte{2}, 32))
	client := desktopClient{base: server.URL}
	status := client.request(t, "GET", "/v1/auth/status", nil, 200)
	if status.body["ownerExists"] != false {
		t.Fatal("fresh node already has an owner")
	}
	owner := client.request(t, "POST", "/v1/owner", ownerBody(nil), 201)
	client.token = owner.nestedString("tokens", "accessToken")
	client.request(t, "POST", "/v1/workspaces", homeRequest(), 201)
	events := client.request(t, "GET", "/v1/events?after=0", nil, 200)
	rows, ok := events.body["events"].([]any)
	if !ok || len(rows) == 0 {
		t.Fatal("assembled event log missed the workspace change")
	}
}

func TestAssembledNodePreservesRecoveryCodesAndRedemptionsAcrossRestarts(t *testing.T) {
	pool := database(t)
	key := bytes.Repeat([]byte{2}, 32)
	start := func(t *testing.T) *node {
		t.Helper()
		server := serveAssembledNode(t, pool, AssembleConfig{Origins: []string{testOrigin}}, key)
		client := connect.NewClient(connecthttp.NewTransport(server.Client(), server.URL))
		return &node{auth: authv1connect.NewAuthServiceClient(client)}
	}
	var codes []string
	if !t.Run("create the owner", func(t *testing.T) {
		codes = start(t).signUpOwner(t).GetRecoveryCodes()
		if len(codes) != 10 {
			t.Fatalf("created %d recovery codes, want 10", len(codes))
		}
	}) {
		return
	}
	if !t.Run("redeem a code after restarting", func(t *testing.T) {
		n := start(t)
		response, err := n.recover(t, codes[0])
		if err != nil {
			t.Fatal(err)
		}
		if response.GetRecoveryCodesLeft() != 9 || !response.GetSignIn().GetNewDevice() {
			t.Fatal("recovery did not create a new session and consume the code")
		}
	}) {
		return
	}
	t.Run("reject reuse after restarting again", func(t *testing.T) {
		n := start(t)
		_, err := n.recover(t, codes[0])
		refusal(t, err, connect.CodeUnauthenticated, CodeUnauthorized)
		response, err := n.recover(t, codes[1])
		if err != nil {
			t.Fatal(err)
		}
		if response.GetRecoveryCodesLeft() != 8 || response.GetSignIn().GetTokens().GetAccessToken() == "" {
			t.Fatal("recovery did not preserve the remaining codes")
		}
	})
}
