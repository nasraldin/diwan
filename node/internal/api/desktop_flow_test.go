package api

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"golang.org/x/net/websocket"

	"google.golang.org/protobuf/types/known/structpb"
)

type desktopClient struct {
	base  string
	token string
}

func (c desktopClient) request(t *testing.T, method, path string, body any, want int) jsonReply {
	t.Helper()
	var payload bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&payload).Encode(body); err != nil {
			t.Fatal(err)
		}
	}
	req, err := http.NewRequestWithContext(t.Context(), method, c.base+path, &payload)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	if c.token != "" {
		req.Header.Set("Authorization", authHeader(c.token))
	}
	response := contractDo(t, req)
	if response.status != want {
		t.Fatalf("%s %s returned %d (%s), want %d", method, path, response.status, response.code(), want)
	}
	return response
}

func TestDesktopFirstRunOverHTTP(t *testing.T) {
	n := newNode(t)
	client := desktopClient{base: n.url}
	owner := client.request(t, "POST", "/v1/owner", ownerBody(nil), 201)
	client.token = owner.nestedString("tokens", "accessToken")
	profile := client.request(t, "PATCH", "/v1/owner", map[string]string{"timezone": "Europe/London"}, 200)
	if profile.body["timezone"] != "Europe/London" {
		t.Fatal("profile update did not return the new timezone")
	}
	if got := client.request(t, "GET", "/v1/owner", nil, 200); got.body["timezone"] != profile.body["timezone"] {
		t.Fatal("owner update was not saved")
	}
	workspace := client.request(t, "POST", "/v1/workspaces", homeRequest(), 201)
	list := client.request(t, "GET", "/v1/workspaces", nil, 200)
	items, ok := list.body["workspaces"].([]any)
	if !ok || len(items) != 1 || workspace.body["name"] != "Home" {
		t.Fatal("created workspace missing from list")
	}
	client.request(t, "GET", "/v1/usage?period=today", nil, 200)
	client.request(t, "GET", "/v1/usage?period=unknown", nil, 400)
	client.request(t, "GET", "/v1/runs?scope=recent", nil, 200)
	client.request(t, "GET", "/v1/events?after=0&limit=1", nil, 200)
	client.request(t, "GET", "/v1/devices", nil, 200)
	recoverWithFirstCode(t, n.url, owner)
}

func (c desktopClient) challenge(t *testing.T, path string) (string, *structpb.Struct) {
	t.Helper()
	reply := c.request(t, "POST", path, nil, 200)
	id, ok := reply.body["challengeId"].(string)
	fields, hasOptions := reply.body["options"].(map[string]any)
	if !ok || id == "" || !hasOptions {
		t.Fatal("passkey challenge missing id or options")
	}
	options, err := structpb.NewStruct(fields)
	if err != nil {
		t.Fatal(err)
	}
	return id, options
}

func TestDesktopPasskeyDeviceLifecycleOverHTTP(t *testing.T) {
	n := newNode(t)
	owner := n.signUpOwner(t)
	client := desktopClient{base: n.url, token: owner.GetTokens().GetAccessToken()}
	key := newPasskeyDevice(t)
	id, options := client.challenge(t, "/v1/auth/passkeys/options")
	client.request(t, "POST", "/v1/auth/passkeys", map[string]any{
		"name": "MacBook", "challengeId": id, "response": key.register(t, options),
	}, 201)
	newDevice := desktopClient{base: n.url}
	id, options = newDevice.challenge(t, "/v1/auth/sign-in/passkey/options")
	login := newDevice.request(t, "POST", "/v1/auth/sign-in/passkey", map[string]any{
		"challengeId": id, "response": key.assert(t, options), "device": imac,
	}, 200)
	newDevice.token = login.nestedString("tokens", "accessToken")
	newDevice.request(t, "GET", "/v1/owner", nil, 200)
	devicePath := "/v1/devices/" + login.nestedString("device", "id")
	client.request(t, "POST", devicePath+"/confirm", nil, 200)
	client.request(t, "POST", devicePath+"/revoke", nil, 200)
	newDevice.request(t, "GET", "/v1/owner", nil, 401)
}

func TestDesktopEventStreamAndSessionRefresh(t *testing.T) {
	n := newEventNode(t)
	client := desktopClient{base: n.url}
	owner := client.request(t, "POST", "/v1/owner", ownerBody(nil), 201)
	credential := map[string]any{"deviceId": owner.nestedString("device", "id"), "deviceKey": owner.body["deviceKey"]}
	pair := client.request(t, "POST", "/v1/auth/refresh", map[string]any{"refreshToken": owner.nestedString("tokens", "refreshToken"), "credential": credential}, 200)
	client.token, _ = pair.body["accessToken"].(string)
	client.request(t, "POST", "/v1/auth/recovery-codes", nil, 200)
	n.appendDevices(t, 1, "Previously connected")
	config, err := websocket.NewConfig("ws"+strings.TrimPrefix(n.url, "http")+"/v1/events/stream?after=0", testOrigin)
	if err != nil {
		t.Fatal(err)
	}
	config.Protocol = []string{"diwan", "diwan.bearer." + client.token}
	ws, err := config.DialContext(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = ws.Close() })
	if err := ws.SetDeadline(time.Now().Add(15 * time.Second)); err != nil {
		t.Fatal(err)
	}
	last := replayCursor(t, ws)
	var frame desktopStreamFrame
	n.appendDevices(t, 1, "Newly connected")
	if err := websocket.JSON.Receive(ws, &frame); err != nil || frame.Kind != "event" || frame.Event.Seq <= last {
		t.Fatalf("live device update missing: %v", err)
	}
	client.request(t, "POST", "/v1/auth/sign-out", nil, 200)
	if err := websocket.JSON.Receive(ws, &frame); !errors.Is(err, io.EOF) {
		t.Fatalf("expected the server to close the stream after sign-out, got %v", err)
	}
}

func TestDesktopRunControlsWhenMachineDisconnects(t *testing.T) {
	f := newUsageFixture(t, "2026-11-22T10:00:00Z")
	client := desktopClient{base: f.url}
	login := client.request(t, "POST", "/v1/auth/sign-in/password", map[string]any{
		"password": ownerPassword, "device": mac,
	}, 200)
	client.token = login.nestedString("tokens", "accessToken")
	runID := f.start(t, f.claude, "Interrupted run")
	path := "/v1/runs/" + runID
	run := client.request(t, "GET", path, nil, 200)
	if run.body["id"] != runID || run.body["state"] != "running" {
		t.Fatal("expected the active run")
	}
	client.request(t, "GET", "/v1/runs?scope=unknown", nil, 400)
	paused := client.request(t, "POST", path+"/pause", nil, 200)
	if paused.body["state"] != "paused" {
		t.Fatal("disconnected run did not pause")
	}
	client.request(t, "POST", path+"/pause", nil, 409)
	client.request(t, "POST", path+"/stop", nil, 200)
	client.request(t, "POST", path+"/resume", nil, 409)
	missing := "00000000-0000-4000-8000-000000000099"
	client.request(t, "POST", "/v1/runs", map[string]string{
		"runnerId": missing, "providerAccountId": f.claude, "folder": "/project", "title": "Offline", "prompt": "Inspect",
	}, 404)
}

type desktopStreamFrame struct {
	Kind    string
	LastSeq int64
	Event   struct{ Seq int64 }
}

func replayCursor(t *testing.T, ws *websocket.Conn) int64 {
	t.Helper()
	var frame desktopStreamFrame
	var last int64
	for {
		if err := websocket.JSON.Receive(ws, &frame); err != nil {
			t.Fatal(err)
		}
		if frame.Kind == "caught_up" {
			break
		}
		if frame.Kind != "event" || frame.Event.Seq <= last {
			t.Fatalf("unexpected replay frame %s at %d", frame.Kind, frame.Event.Seq)
		}
		last = frame.Event.Seq
	}
	if last == 0 || frame.LastSeq != last {
		t.Fatalf("stream cursor %d did not match replay %d", frame.LastSeq, last)
	}
	return last
}
