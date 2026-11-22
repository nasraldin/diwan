package cli

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"

	"node/internal/api"
	authv1 "node/internal/gen/app/auth/v1"
	"node/internal/gen/app/auth/v1/authv1connect"
	systemv1 "node/internal/gen/app/system/v1"
	"node/internal/gen/app/system/v1/systemv1connect"
	"node/internal/schema"
)

func TestJSONOutputValidatesAgainstTheSchema(t *testing.T) {
	mux := http.NewServeMux()
	server := connect.NewServer()
	systemv1connect.RegisterSystemServiceHandler(server, &api.System{
		Version:  "1.2.3",
		Migrated: func(context.Context) bool { return true },
	})
	connecthttp.Mount(mux, server)
	ts := httptest.NewServer(mux)
	t.Cleanup(ts.Close)

	m := MethodByCommand("system.get-health")
	if m == nil {
		t.Fatal("system.get-health missing")
	}
	raw, err := Call(t.Context(), m, CallOptions{BaseURL: ts.URL, HTTP: ts.Client()})
	if err != nil {
		t.Fatal(err)
	}
	var body map[string]any
	if err := json.Unmarshal(raw, &body); err != nil {
		t.Fatal(err)
	}
	if body["version"] != "1.2.3" {
		t.Fatalf("body %s", raw)
	}
	if err := validateJSON(m.Output(), raw); err != nil {
		t.Fatal(err)
	}
	// Round-trip through the schema's JSON shape.
	var res systemv1.GetHealthResponse
	if err := schema.UnmarshalJSON(raw, &res); err != nil {
		t.Fatal(err)
	}
	if res.GetVersion() != "1.2.3" || res.GetStatus() != systemv1.HealthStatus_HEALTH_STATUS_OK {
		t.Fatalf("%+v", &res)
	}
}

func TestInvalidJSONOutputIsRefused(t *testing.T) {
	m := MethodByCommand("system.get-health")
	err := validateJSON(m.Output(), []byte(`{"status":"HEALTH_STATUS_OK"}`))
	if err == nil {
		t.Fatal("expected validation failure for a response missing required fields")
	}
}

func TestMethodCommandJSONRoundTrip(t *testing.T) {
	mux := http.NewServeMux()
	server := connect.NewServer()
	systemv1connect.RegisterSystemServiceHandler(server, &api.System{
		Version: "9.9.9", Migrated: func(context.Context) bool { return true },
	})
	connecthttp.Mount(mux, server)
	ts := httptest.NewServer(mux)
	t.Cleanup(ts.Close)

	var stdout, stderr strings.Builder
	code := Run(t.Context(), []string{"system.get-health", "--json", "--addr", ts.URL}, Env{
		Stdout: &stdout, Stderr: &stderr, BaseURL: ts.URL,
	})
	if code != 0 {
		t.Fatalf("exit %d stderr %q", code, stderr.String())
	}
	if !strings.Contains(stdout.String(), `"version":"9.9.9"`) && !strings.Contains(stdout.String(), `"version": "9.9.9"`) {
		t.Fatalf("stdout %q", stdout.String())
	}
}

// recoveryAuth answers SignInWithRecoveryCode with a schema-valid sign-in (no browser).
type recoveryAuth struct {
	authv1connect.UnimplementedAuthServiceHandler
}

func (recoveryAuth) SignInWithRecoveryCode(_ context.Context, req *authv1.SignInWithRecoveryCodeRequest) (*authv1.SignInWithRecoveryCodeResponse, error) {
	if req.GetRecoveryCode() == "" || req.GetDevice() == nil {
		return nil, connect.NewError(connect.CodeInvalidArgument, "missing fields")
	}
	return &authv1.SignInWithRecoveryCodeResponse{
		SignIn: &authv1.SignIn{
			DeviceId:  "11111111-1111-1111-1111-111111111111",
			DeviceKey: "device-key-shown-once",
			NewDevice: true,
			Tokens: &authv1.Tokens{
				AccessToken:      "da_" + strings.Repeat("a", 43),
				AccessExpiresAt:  "2026-11-22T12:00:00Z",
				RefreshToken:     "dr_" + strings.Repeat("b", 43),
				RefreshExpiresAt: "2026-12-22T12:00:00Z",
			},
		},
		RecoveryCodesLeft: 9,
	}, nil
}

func TestSignInWithRecoveryCodeWorksWithoutABrowser(t *testing.T) {
	mux := http.NewServeMux()
	server := connect.NewServer()
	authv1connect.RegisterAuthServiceHandler(server, recoveryAuth{})
	connecthttp.Mount(mux, server)
	ts := httptest.NewServer(mux)
	t.Cleanup(ts.Close)

	m := MethodByCommand("auth.sign-in-with-recovery-code")
	input := []byte(`{"email":"","recoveryCode":"abcdefghij","device":{"name":"a headless box","platform":"cli","locale":"en"}}`)

	raw, err := Call(t.Context(), m, CallOptions{BaseURL: ts.URL, HTTP: ts.Client(), Input: input})
	if err != nil {
		t.Fatal(err)
	}
	if err := validateJSON(m.Output(), raw); err != nil {
		t.Fatal(err)
	}
	var res authv1.SignInWithRecoveryCodeResponse
	if err := schema.UnmarshalJSON(raw, &res); err != nil {
		t.Fatal(err)
	}
	if res.GetSignIn().GetDeviceId() == "" || res.GetSignIn().GetTokens().GetAccessToken() == "" {
		t.Fatalf("incomplete sign-in: %s", raw)
	}
	if res.GetRecoveryCodesLeft() != 9 {
		t.Fatalf("left %d", res.GetRecoveryCodesLeft())
	}
}

func TestMethodCommandRequiresJSONFlag(t *testing.T) {
	var stdout, stderr strings.Builder
	code := Run(t.Context(), []string{"system.get-health"}, Env{Stdout: &stdout, Stderr: &stderr, BaseURL: "http://127.0.0.1:1"})
	if code != 2 || !strings.Contains(stderr.String(), "--json") {
		t.Fatalf("code %d stderr %q", code, stderr.String())
	}
}
