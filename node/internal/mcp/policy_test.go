package mcp

import (
	"context"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"

	"node/internal/api"
	"node/internal/cli"
	systemv1 "node/internal/gen/app/system/v1"
	"node/internal/gen/app/system/v1/systemv1connect"
	"node/internal/policy"
)

func TestAToolPassesPolicyAsItsMethodDoes(t *testing.T) {
	t.Run("without a decision", func(t *testing.T) { assertSamePolicy(t, false) })
	t.Run("with an allowed decision", func(t *testing.T) { assertSamePolicy(t, true) })
}

func assertSamePolicy(t *testing.T, allow bool) {
	t.Helper()
	procedure := gateHealth(t)
	decision := allowGitPush(t)
	assertGateListing(t, procedure, decision)
	tool, calls, direct := callHealth(t, procedure, decision, allow)
	if calls != 2 {
		t.Fatalf("the method ran %d times, want 2", calls)
	}
	if allow {
		assertAllowed(t, tool, direct)
		return
	}
	assertRefused(t, tool, direct)
}

func gateHealth(t *testing.T) string {
	t.Helper()
	procedure := systemv1connect.SystemServiceGetHealthProcedure
	if procedureOf(cli.MethodByCommand("system.get-health")) != procedure {
		t.Fatalf("tool procedure %s", procedureOf(cli.MethodByCommand("system.get-health")))
	}
	api.SetGatedProcedure(procedure, true)
	t.Cleanup(func() { api.SetGatedProcedure(procedure, false) })
	return procedure
}

func assertGateListing(t *testing.T, procedure string, decision policy.AuthorisationResult) {
	t.Helper()
	now := fixedNow()
	if slices.Contains(names(at(now, nil).List(t.Context())), "system.get-health") {
		t.Fatal("a gated method is listed with no authorisation")
	}
	opened := &Server{Now: func() time.Time { return now }, Gate: func(got string) (policy.AuthorisationResult, bool) {
		if got != procedure {
			return policy.AuthorisationResult{}, false
		}
		return decision, true
	}}
	if !slices.Contains(names(opened.List(t.Context())), "system.get-health") {
		t.Fatal("a gated method stays hidden when the caller has an allow")
	}
}

func callHealth(t *testing.T, procedure string, decision policy.AuthorisationResult, allow bool) (Result, int, error) {
	t.Helper()
	var calls int
	ts := startHealth(t, func(ctx context.Context, _ connect.Spec, stream connect.ServerStream) error {
		calls++
		var req systemv1.GetHealthRequest
		if err := stream.Receive(&req); err != nil {
			return err
		}
		if allow {
			if _, err := api.RecordAuthorisation(ctx, decision); err != nil {
				return err
			}
		}
		return stream.Send(&systemv1.GetHealthResponse{
			Status: systemv1.HealthStatus_HEALTH_STATUS_OK, Database: systemv1.DatabaseState_DATABASE_STATE_UP, Version: "1",
		})
	})
	now := fixedNow()
	tool, err := (&Server{BaseURL: ts.URL, HTTP: ts.Client(), Now: func() time.Time { return now }}).Call(
		t.Context(), "system.get-health", []byte("{}"),
	)
	if err != nil {
		t.Fatal(err)
	}
	spec := connect.Spec{
		Procedure: procedure, StreamType: connect.StreamTypeUnary, Schema: cli.MethodByCommand("system.get-health"),
	}
	direct := connect.NewClient(connecthttp.NewTransport(ts.Client(), ts.URL)).CallUnary(
		t.Context(), spec, &systemv1.GetHealthRequest{}, &systemv1.GetHealthResponse{},
	)
	return tool, calls, direct
}

func assertAllowed(t *testing.T, tool Result, direct error) {
	t.Helper()
	if tool.IsError || direct != nil || !strings.Contains(tool.Content, `"version"`) {
		t.Fatalf("tool %+v direct %v", tool, direct)
	}
}

func assertRefused(t *testing.T, tool Result, direct error) {
	t.Helper()
	if !tool.IsError || !strings.Contains(tool.Content, api.CodeForbidden) {
		t.Fatalf("tool %+v", tool)
	}
	if connect.CodeOf(direct) != connect.CodePermissionDenied || !strings.Contains(direct.Error(), api.CodeForbidden) {
		t.Fatalf("direct %v", direct)
	}
}

func allowGitPush(t *testing.T) policy.AuthorisationResult {
	t.Helper()
	result := policy.Authorise(policy.ActionRequest{
		Action: "git.push", PrincipalID: "p", ProjectID: "00000000-0000-4000-8000-0000000000b1",
		InputDigest: policy.DigestInputs([]byte(`{}`)), SourceRevision: "abc1234",
		PolicyVersion: "1", AuthorityEpoch: 1, Expiry: time.Now().Add(time.Hour), Nonce: "n",
	}, policy.MandatoryConstraints{}, map[string]any{
		"scope": map[string]any{
			"workspaceId": "00000000-0000-4000-8000-0000000000a1",
			"projectId":   "00000000-0000-4000-8000-0000000000b1",
		},
		"now": "2026-11-09T10:00:00Z", "timeZone": "Asia/Dubai",
	}, []any{})
	if !policy.Allowed(result) {
		t.Fatalf("catalog did not allow git.push: %+v", result)
	}
	return result
}

func startHealth(t *testing.T, handler func(context.Context, connect.Spec, connect.ServerStream) error) *httptest.Server {
	t.Helper()
	method := cli.MethodByCommand("system.get-health")
	server := connect.NewServer(api.Interceptors(nil, nil, nil)...)
	server.Register(connect.Method{Spec: connect.Spec{
		Procedure: systemv1connect.SystemServiceGetHealthProcedure, StreamType: connect.StreamTypeUnary, Schema: method,
	}, Handler: handler})
	mux := http.NewServeMux()
	connecthttp.Mount(mux, server)
	ts := httptest.NewServer(mux)
	t.Cleanup(ts.Close)
	return ts
}
