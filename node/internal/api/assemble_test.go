package api

import (
	"bytes"
	"context"
	"net/http/httptest"
	"testing"
)

func TestAssembledNodeServesTheDesktop(t *testing.T) {
	cfg := AssembleConfig{Version: "1.2.3", Origins: []string{testOrigin}, Migrated: func(context.Context) bool { return true }}
	assembled, err := assembleWithKey(t.Context(), database(t), cfg, bytes.Repeat([]byte{2}, 32))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(assembled.Close)
	server := httptest.NewServer(assembled.Handler)
	t.Cleanup(server.Close)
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
