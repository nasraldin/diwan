package mcp

import (
	"errors"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"node/internal/auth"
)

func fixedNow() time.Time {
	return time.Date(2026, 11, 23, 8, 0, 0, 0, time.UTC)
}

func names(tools []Tool) []string {
	out := make([]string, len(tools))
	for i, tool := range tools {
		out[i] = tool.Name
	}
	return out
}

func at(now time.Time, session *auth.Session) *Server {
	return &Server{Session: session, Now: func() time.Time { return now }}
}

func TestAToolForAMethodTheCallerMayNotUseIsNotListed(t *testing.T) {
	now := fixedNow()
	if MayUse(nil, ownerSession(now, true), now) {
		t.Fatal("a method with no descriptor is usable")
	}
	assertListed(t, nil, "system.get-health", "device.list-devices")
	assertListed(t, nil, "system.get-health", "auth.sign-out")
	assertListed(t, lockedSession(now), "auth.sign-out", "device.list-devices")
	assertListed(t, ownerSession(now, false), "device.list-devices", "auth.add-passkey")
	assertListed(t, ownerSession(now, true), "auth.add-passkey", "event.stream-events")
	got := names(at(now, ownerSession(now, true)).List(t.Context()))
	if !slices.Contains(got, "people.invite") || !slices.Contains(got, "usage.get-usage") {
		t.Fatalf("owner list missing an owner method: %v", got)
	}
}

func assertListed(t *testing.T, session *auth.Session, present, absent string) {
	t.Helper()
	got := names(at(fixedNow(), session).List(t.Context()))
	if !slices.Contains(got, present) {
		t.Errorf("missing %s in %v", present, got)
	}
	if slices.Contains(got, absent) {
		t.Errorf("%s is listed for this caller", absent)
	}
}

type roundTripper func(*http.Request) (*http.Response, error)

func (f roundTripper) RoundTrip(req *http.Request) (*http.Response, error) { return f(req) }

func TestARefusedToolDoesNotCallTheMethod(t *testing.T) {
	var calls int
	server := &Server{
		BaseURL: "http://127.0.0.1:9",
		Now:     func() time.Time { return fixedNow() },
		HTTP: &http.Client{Transport: roundTripper(func(*http.Request) (*http.Response, error) {
			calls++
			return nil, errors.New("dialled")
		})},
	}
	res, err := server.Call(t.Context(), "auth.sign-out", []byte(`{"password":"s3cret"}`))
	if err != nil || !res.IsError || res.Content != "not allowed" || calls != 0 {
		t.Fatalf("res=%+v err=%v calls=%d", res, err, calls)
	}
	if strings.Contains(res.Content, "s3cret") {
		t.Fatal("refusal included the argument")
	}
}
