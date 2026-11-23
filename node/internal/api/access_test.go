package api

import (
	"bytes"
	"context"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/reflect/protoregistry"

	"node/internal/auth"
	authv1 "node/internal/gen/app/auth/v1"
	optionsv1 "node/internal/gen/app/options/v1"
	systemv1 "node/internal/gen/app/system/v1"
)

// schemaMethods are every method of every service in the node's schema (app.*).
func schemaMethods() []protoreflect.MethodDescriptor {
	var methods []protoreflect.MethodDescriptor
	protoregistry.GlobalFiles.RangeFiles(func(f protoreflect.FileDescriptor) bool {
		if !strings.HasPrefix(string(f.Package()), SchemaPackage) {
			return true
		}
		for i := range f.Services().Len() {
			s := f.Services().Get(i)
			for j := range s.Methods().Len() {
				methods = append(methods, s.Methods().Get(j))
			}
		}
		return true
	})
	return methods
}

// Every method declares who may call it; one that does not would be refused to everyone.
func TestEveryMethodDeclaresAnAccessRule(t *testing.T) {
	methods := schemaMethods()
	if len(methods) < 13 {
		t.Fatalf("only %d methods registered: the services' generated code is not linked", len(methods))
	}
	for _, m := range methods {
		if AccessOf(m) == nil {
			t.Errorf("%s declares no (app.options.v1.access) rule", m.FullName())
		}
	}
}

// A method the schema does not describe, or one with no rule, is refused to everyone.
func TestAMethodWithoutARuleIsRefused(t *testing.T) {
	server := connect.NewServer(Interceptors(discard, nil, nil)...)
	ran := false
	spec := connect.Spec{Procedure: "/test.v1.Open/Open", StreamType: connect.StreamTypeUnary}
	server.Register(connect.Method{Spec: spec, Handler: func(_ context.Context, _ connect.Spec, stream connect.ServerStream) error {
		ran = true
		var req systemv1.GetHealthRequest
		if err := stream.Receive(&req); err != nil {
			return err
		}
		return stream.Send(&systemv1.GetHealthResponse{})
	}})
	mux := http.NewServeMux()
	connecthttp.Mount(mux, server)
	ts := newServer(t, mux)
	client := connect.NewClient(connecthttp.NewTransport(ts.Client(), ts.URL))
	err := client.CallUnary(t.Context(), spec, &systemv1.GetHealthRequest{}, &systemv1.GetHealthResponse{})
	if connect.CodeOf(err) != connect.CodePermissionDenied || codeOf(err) != CodeForbidden || ran {
		t.Fatalf("a method with no rule: %v (code %q, ran %t)", err, codeOf(err), ran)
	}
}

// An unauthenticated call to every method that is not public is refused, as the TypeScript
// server's hook refuses one: 401, CodeUnauthorized, with the Bearer challenge. The methods come from
// the schema, so a new method is covered without editing this test.
func TestAnUnauthenticatedCallToAnyMethodButThePublicOnesIsRefused(t *testing.T) {
	n := newNode(t)
	refused := 0
	for _, m := range schemaMethods() {
		if AccessOf(m).GetKind() == optionsv1.AccessKind_ACCESS_KIND_PUBLIC {
			continue
		}
		path := "/" + string(m.Parent().FullName()) + "/" + string(m.Name())
		for _, token := range []string{"", "Bearer not-a-token", "Bearer da_" + strings.Repeat("x", 43)} {
			if m.IsStreamingServer() {
				streamRefusedWithout(t, n, path, token)
			} else {
				refusedWithout(t, n, path, token)
			}
		}
		refused++
	}
	if refused == 0 {
		t.Fatal("no method that needs a session")
	}
}

// The decisions of auth.Decide reach the caller as the TypeScript server's codes.
func TestAccessDecisionsAnswerAsToday(t *testing.T) {
	n := newNode(t)
	n.signUpOwner(t)
	phone, err := n.auth.SignInWithPassword(t.Context(), &authv1.SignInWithPasswordRequest{
		Password: ownerPassword, Device: &authv1.DeviceInfo{Name: "A test phone", Platform: "ios", Locale: "en"},
	})
	if err != nil {
		t.Fatal(err)
	}
	token := phone.GetSignIn().GetTokens().GetAccessToken()
	if _, err := n.devices.ListDevices(as(t.Context(), token), nil); err != nil {
		t.Fatalf("a live session: %v", err)
	}
	// Idle past the phone's lock (5 minutes; the access token lives longer): an `owner` method
	// answers session_locked, a `session` one still works.
	n.clock.Advance(time.Duration(auth.IdleLockMinutes["ios"]+1) * time.Minute)
	if _, err := n.devices.ListDevices(as(t.Context(), token), nil); codeOf(err) != CodeSessionLocked {
		t.Fatalf("locked session on an owner method: %v", err)
	}
	if _, err := n.auth.SignOut(as(t.Context(), token), nil); err != nil {
		t.Fatalf("locked session on a session method: %v", err)
	}
	if _, err := n.auth.SignOut(as(t.Context(), token), nil); codeOf(err) != CodeUnauthorized {
		t.Fatalf("signed out: %v", err)
	}
}

// A node built with no authenticator serves public methods only and refuses the rest.
func TestWithNoAuthenticatorOnlyPublicMethodsAnswer(t *testing.T) {
	n := newNode(t, func(o *Options) { o.Authn = nil })
	if _, err := n.auth.GetAuthStatus(t.Context(), nil); err != nil {
		t.Fatalf("a public method: %v", err)
	}
	if _, err := n.devices.ListDevices(t.Context(), nil); codeOf(err) != CodeUnauthorized {
		t.Fatalf("a session method: %v", err)
	}
}

// refusedWithout checks one call to path with only the given Authorization header is a 401
// CodeUnauthorized with the Bearer challenge.
// streamRefusedWithout is refusedWithout for a server-streaming method: the Connect protocol
// answers a stream with 200 and ends it with the error (an end-of-stream message, flag 2), which
// carries the code, with the Bearer challenge in the response headers.
func streamRefusedWithout(t *testing.T, n *node, path, authorization string) {
	t.Helper()
	envelope := append([]byte{0, 0, 0, 0, 2}, "{}"...)
	req, _ := http.NewRequestWithContext(t.Context(), http.MethodPost, n.url+path, bytes.NewReader(envelope))
	req.Header.Set("Content-Type", "application/connect+json")
	if authorization != "" {
		req.Header.Set("Authorization", authorization)
	}
	resp, err := n.http.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusOK || resp.Header.Get("WWW-Authenticate") != "Bearer" || len(body) < 5 || body[0]&2 == 0 ||
		!strings.Contains(string(body), `"unauthenticated"`) || !strings.Contains(string(body), `"`+CodeUnauthorized+`"`) {
		t.Errorf("%s with %q: %d %q", path, authorization, resp.StatusCode, body)
	}
}

func refusedWithout(t *testing.T, n *node, path, authorization string) {
	t.Helper()
	req, _ := http.NewRequestWithContext(t.Context(), http.MethodPost, n.url+path, strings.NewReader("{}"))
	req.Header.Set("Content-Type", "application/json")
	if authorization != "" {
		req.Header.Set("Authorization", authorization)
	}
	resp, err := n.http.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized || resp.Header.Get("WWW-Authenticate") != "Bearer" ||
		!strings.Contains(string(body), `"`+CodeUnauthorized+`"`) {
		t.Errorf("%s with %q: %d %s", path, authorization, resp.StatusCode, body)
	}
}
