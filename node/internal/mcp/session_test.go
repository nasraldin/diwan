package mcp

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"

	"node/internal/api"
	"node/internal/auth"
	"node/internal/cli"
	authv1 "node/internal/gen/app/auth/v1"
	devicesv1 "node/internal/gen/app/devices/v1"
)

func TestATokenIsListedAsTheSessionTheAPIWouldAuthorise(t *testing.T) {
	now := fixedNow()
	cases := []struct {
		name     string
		token    string
		session  *auth.Session
		register bool
	}{
		{name: "no token", register: true},
		{name: "unknown token", token: "other", register: true},
		{name: "locked", token: "tok", session: lockedSession(now), register: true},
		{name: "owner", token: "tok", session: ownerSession(now, false), register: true},
		{name: "recent sign-in", token: "tok", session: ownerSession(now, true), register: true},
		{name: "methods not served", token: "tok", session: ownerSession(now, true), register: false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			addCalls := 0
			ts := startProbeAPI(t, fakeAuthn{now: now, token: "tok", session: tc.session}, tc.register, &addCalls)
			probed := &Server{BaseURL: ts.URL, Token: tc.token, HTTP: ts.Client(), Now: func() time.Time { return now }}
			wantSession := tc.session
			if !tc.register || tc.token != "tok" {
				wantSession = nil
			}
			direct := &Server{Session: wantSession, Now: probed.Now}
			got := names(probed.List(t.Context()))
			want := names(direct.List(t.Context()))
			if !slices.Equal(got, want) {
				t.Fatalf("probed %v\nwant %v", got, want)
			}
			if addCalls != 0 {
				t.Fatalf("AddPasskey handler ran %d times", addCalls)
			}
		})
	}
}

type fakeAuthn struct {
	now     time.Time
	token   string
	session *auth.Session
}

func (f fakeAuthn) Now() time.Time { return f.now }

func startProbeAPI(t *testing.T, authn fakeAuthn, register bool, addCalls *int) *httptest.Server {
	t.Helper()
	server := connect.NewServer(api.Interceptors(nil, probeAuth{fakeAuthn: authn}, nil)...)
	if register {
		registerMethod(server, listDevicesTool, func(_ context.Context, _ connect.Spec, stream connect.ServerStream) error {
			var req devicesv1.ListDevicesRequest
			if err := stream.Receive(&req); err != nil {
				return err
			}
			return stream.Send(&devicesv1.ListDevicesResponse{})
		})
		registerMethod(server, stepUpProbeTool, func(_ context.Context, _ connect.Spec, stream connect.ServerStream) error {
			var req authv1.AddPasskeyRequest
			if err := stream.Receive(&req); err != nil {
				return err
			}
			*addCalls++
			return errors.New("probe delivered a passkey request to the handler")
		})
	}
	mux := http.NewServeMux()
	connecthttp.Mount(mux, server)
	ts := httptest.NewServer(mux)
	t.Cleanup(ts.Close)
	return ts
}

type probeAuth struct{ fakeAuthn }

func (p probeAuth) Authenticate(ctx context.Context, token string) (*auth.Session, string, error) {
	if token != p.token || p.session == nil {
		return nil, "", nil
	}
	return p.session, "user", nil
}

func registerMethod(server *connect.Server, name string, handler func(context.Context, connect.Spec, connect.ServerStream) error) {
	method := cli.MethodByCommand(name)
	server.Register(connect.Method{Spec: connect.Spec{
		Procedure:  procedureOf(method),
		StreamType: connect.StreamTypeUnary,
		Schema:     method,
	}, Handler: handler})
}
