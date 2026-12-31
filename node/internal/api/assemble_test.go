package api

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"github.com/jackc/pgx/v5/pgxpool"

	authv1 "node/internal/gen/app/auth/v1"
	"node/internal/gen/app/auth/v1/authv1connect"
	eventsv1 "node/internal/gen/app/events/v1"
	"node/internal/gen/app/events/v1/eventsv1connect"
	"node/internal/gen/app/workspaces/v1/workspacesv1connect"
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
	rpc := connect.NewClient(connecthttp.NewTransport(server.Client(), server.URL))
	n := &node{auth: authv1connect.NewAuthServiceClient(rpc)}
	status, err := n.auth.GetAuthStatus(t.Context(), &authv1.GetAuthStatusRequest{})
	if err != nil || status.HasOwner {
		t.Fatalf("fresh node status: %v, %v", status, err)
	}
	ctx := as(t.Context(), n.signUpOwner(t).GetTokens().GetAccessToken())
	if _, err := workspacesv1connect.NewWorkspaceServiceClient(rpc).CreateWorkspace(ctx, homeRequest()); err != nil {
		t.Fatal(err)
	}
	page, err := eventsv1connect.NewEventServiceClient(rpc).ListEvents(ctx, &eventsv1.ListEventsRequest{})
	if err != nil || len(page.GetEvents()) == 0 {
		t.Fatalf("assembled event log missed the workspace change: %v", err)
	}
}

func TestRetiredDesktopAndRunnerJSONRoutesAreAbsent(t *testing.T) {
	n := newNode(t)
	for _, route := range []string{
		"GET /v1/auth/status",
		"POST /v1/owner",
		"GET /v1/owner",
		"PATCH /v1/owner",
		"POST /v1/auth/sign-in/password",
		"POST /v1/auth/sign-in/recovery-code",
		"POST /v1/auth/sign-in/passkey/options",
		"POST /v1/auth/sign-in/passkey",
		"POST /v1/auth/refresh",
		"POST /v1/auth/sign-out",
		"POST /v1/auth/passkeys/options",
		"POST /v1/auth/passkeys",
		"POST /v1/auth/recovery-codes",
		"GET /v1/workspaces",
		"POST /v1/workspaces",
		"GET /v1/usage",
		"GET /v1/events",
		"GET /v1/events/stream",
		"GET /v1/devices",
		"POST /v1/devices/absent/revoke",
		"POST /v1/devices/absent/confirm",
		"GET /v1/runs",
		"GET /v1/runs/absent",
		"GET /v1/runs/absent/events",
		"POST /v1/runs",
		"POST /v1/runs/absent/pause",
		"POST /v1/runs/absent/resume",
		"POST /v1/runs/absent/stop",
		"POST /v1/runners/enrollments",
		"POST /v1/runners",
		"GET /v1/runners",
		"POST /v1/runners/absent/revoke",
		"GET /v1/provider-accounts",
	} {
		method, path, _ := strings.Cut(route, " ")
		req, err := http.NewRequestWithContext(t.Context(), method, n.url+path, nil)
		if err != nil {
			t.Fatal(err)
		}
		resp, err := n.http.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusNotFound {
			t.Errorf("%s is still mounted (%d)", route, resp.StatusCode)
		}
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
