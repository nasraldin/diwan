package api

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"

	systemv1 "node/internal/gen/app/system/v1"
	"node/internal/policy"
)

func TestAGatedMethodCalledWithoutADecisionFailsClosed(t *testing.T) {
	const procedure = "/test.v1.Gated/Act"
	SetGatedProcedure(procedure, true)
	t.Cleanup(func() { SetGatedProcedure(procedure, false) })

	ran := false
	server := connect.NewServer(Interceptors(discard, nil, nil)...)
	spec := connect.Spec{
		Procedure: procedure, StreamType: connect.StreamTypeUnary,
		Schema: systemv1.File_app_system_v1_system_proto.Services().Get(0).Methods().Get(0),
	}
	server.Register(connect.Method{Spec: spec, Handler: func(ctx context.Context, _ connect.Spec, stream connect.ServerStream) error {
		ran = true
		var req systemv1.GetHealthRequest
		if err := stream.Receive(&req); err != nil {
			return err
		}
		// Deliberately no RecordAuthorisation — must fail closed.
		return stream.Send(&systemv1.GetHealthResponse{
			Status: systemv1.HealthStatus_HEALTH_STATUS_OK, Database: systemv1.DatabaseState_DATABASE_STATE_UP, Version: "1",
		})
	}})
	mux := http.NewServeMux()
	connecthttp.Mount(mux, server)
	ts := httptest.NewServer(mux)
	defer ts.Close()
	client := connect.NewClient(connecthttp.NewTransport(ts.Client(), ts.URL))
	err := client.CallUnary(t.Context(), spec, &systemv1.GetHealthRequest{}, &systemv1.GetHealthResponse{})
	if connect.CodeOf(err) != connect.CodePermissionDenied || codeOf(err) != CodeForbidden {
		t.Fatalf("without decision: %v (code %q)", err, codeOf(err))
	}
	if !ran {
		t.Fatal("handler should have run; Send is what the gate refuses")
	}
}

func TestAGatedMethodWithAnAllowedDecisionSucceeds(t *testing.T) {
	const procedure = "/test.v1.Gated/Allowed"
	SetGatedProcedure(procedure, true)
	t.Cleanup(func() { SetGatedProcedure(procedure, false) })

	server := connect.NewServer(Interceptors(discard, nil, nil)...)
	spec := connect.Spec{
		Procedure: procedure, StreamType: connect.StreamTypeUnary,
		Schema: systemv1.File_app_system_v1_system_proto.Services().Get(0).Methods().Get(0),
	}
	server.Register(connect.Method{Spec: spec, Handler: func(ctx context.Context, _ connect.Spec, stream connect.ServerStream) error {
		var req systemv1.GetHealthRequest
		if err := stream.Receive(&req); err != nil {
			return err
		}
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
		var err error
		ctx, err = RecordAuthorisation(ctx, result)
		if err != nil {
			return err
		}
		_ = ctx
		return stream.Send(&systemv1.GetHealthResponse{
			Status: systemv1.HealthStatus_HEALTH_STATUS_OK, Database: systemv1.DatabaseState_DATABASE_STATE_UP, Version: "1",
		})
	}})
	mux := http.NewServeMux()
	connecthttp.Mount(mux, server)
	ts := httptest.NewServer(mux)
	defer ts.Close()
	client := connect.NewClient(connecthttp.NewTransport(ts.Client(), ts.URL))
	if err := client.CallUnary(t.Context(), spec, &systemv1.GetHealthRequest{}, &systemv1.GetHealthResponse{}); err != nil {
		t.Fatalf("with decision: %v", err)
	}
}

func TestRequireAuthorisationFailsClosed(t *testing.T) {
	_, err := RequireAuthorisation(context.Background())
	if connect.CodeOf(err) != connect.CodePermissionDenied || codeOf(err) != CodeForbidden {
		t.Fatalf("%v", err)
	}
}
