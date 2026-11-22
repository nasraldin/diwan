package api

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"

	systemv1 "node/internal/gen/app/system/v1"
	"node/internal/gen/app/system/v1/systemv1connect"
)

// A method whose request is GetHealthResponse, a schema message with rules (status not
// unspecified, version 1–64 characters), behind the API's own interceptors: the rules must
// refuse a bad request before the handler runs, and let a good one through.
func TestSchemaRulesAreEnforcedBeforeTheHandlerRuns(t *testing.T) {
	ran := false
	server := connect.NewServer(Interceptors(discard, nil, nil)...)
	// A public method's descriptor, so the access rule lets the call through to validation.
	spec := connect.Spec{
		Procedure: "/test.v1.Check/Check", StreamType: connect.StreamTypeUnary,
		Schema: systemv1.File_app_system_v1_system_proto.Services().Get(0).Methods().Get(0),
	}
	server.Register(connect.Method{Spec: spec, Handler: func(_ context.Context, _ connect.Spec, stream connect.ServerStream) error {
		var req systemv1.GetHealthResponse
		if err := stream.Receive(&req); err != nil {
			return err
		}
		ran = true
		return stream.Send(&systemv1.GetHealthResponse{})
	}})
	mux := http.NewServeMux()
	connecthttp.Mount(mux, server)
	ts := httptest.NewServer(mux)
	defer ts.Close()
	client := connect.NewClient(connecthttp.NewTransport(ts.Client(), ts.URL))
	call := func(req *systemv1.GetHealthResponse) error {
		var res systemv1.GetHealthResponse
		return client.CallUnary(t.Context(), spec, req, &res)
	}

	err := call(&systemv1.GetHealthResponse{Version: strings.Repeat("x", 65)})
	var cerr *connect.Error
	if !errors.As(err, &cerr) || cerr.Code() != connect.CodeInvalidArgument {
		t.Fatalf("a request that breaks the schema's rules: %v, want invalid_argument", err)
	}
	if ran {
		t.Fatal("the handler ran for a request the schema's rules refuse")
	}
	if err := call(&systemv1.GetHealthResponse{
		Status: systemv1.HealthStatus_HEALTH_STATUS_OK, Database: systemv1.DatabaseState_DATABASE_STATE_UP, Version: "1.0.0",
	}); err != nil || !ran {
		t.Fatalf("a valid request: %v (handler ran: %t)", err, ran)
	}
}

func TestGetHealthOverConnectAndPlainJSON(t *testing.T) {
	for _, tc := range []struct {
		name     string
		migrated bool
		status   systemv1.HealthStatus
		json     string
	}{
		{"database up", true, systemv1.HealthStatus_HEALTH_STATUS_OK, `"status":"HEALTH_STATUS_OK"`},
		{"database down", false, systemv1.HealthStatus_HEALTH_STATUS_UNAVAILABLE, `"status":"HEALTH_STATUS_UNAVAILABLE"`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			ts := httptest.NewServer(NewHandler(Services{System: &System{
				Version: "1.2.3", Migrated: func(context.Context) bool { return tc.migrated },
			}}))
			defer ts.Close()
			client := systemv1connect.NewSystemServiceClient(connect.NewClient(connecthttp.NewTransport(ts.Client(), ts.URL)))
			res, err := client.GetHealth(t.Context(), &systemv1.GetHealthRequest{})
			if err != nil || res.GetStatus() != tc.status || res.GetVersion() != "1.2.3" {
				t.Fatalf("GetHealth = %v, %v", res, err)
			}
			// As curl would call it: plain HTTP with JSON.
			req, _ := http.NewRequestWithContext(t.Context(), http.MethodPost,
				ts.URL+systemv1connect.SystemServiceGetHealthProcedure, strings.NewReader("{}"))
			req.Header.Set("Content-Type", "application/json")
			resp, err := ts.Client().Do(req)
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = resp.Body.Close() }()
			body := new(strings.Builder)
			_, _ = io.Copy(body, resp.Body)
			if resp.StatusCode != http.StatusOK || !strings.Contains(body.String(), tc.json) {
				t.Fatalf("plain JSON: %d %s", resp.StatusCode, body)
			}
		})
	}
}

var discard = slog.New(slog.DiscardHandler)
