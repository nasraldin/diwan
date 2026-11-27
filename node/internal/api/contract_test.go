package api

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"node/internal/auth"
	authv1 "node/internal/gen/app/auth/v1"
)

func TestCreateOwnerOverHTTPNeedsNoSetupCode(t *testing.T) {
	n := newNode(t)
	before := getJSON(t, n.http, n.url+"/v1/auth/status")
	if before["ownerExists"] != false || before["setupCodeRequired"] != false {
		t.Fatalf("status before create: %#v", before)
	}
	body := `{
		"fullName": "Layla Hassan",
		"preferredName": "Layla",
		"email": "layla@example.com",
		"timezone": "Asia/Dubai",
		"password": "` + ownerPassword + `",
		"device": {"name": "Layla's Mac", "platform": "macos", "locale": "en"},
		"credential": null,
		"setupCode": null
	}`
	req, err := http.NewRequestWithContext(context.Background(), http.MethodPost, n.url+"/v1/owner", strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	response, err := n.http.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = response.Body.Close() }()
	raw, _ := io.ReadAll(response.Body)
	if response.StatusCode != http.StatusCreated {
		t.Fatalf("create status %d: %s", response.StatusCode, raw)
	}
	var created map[string]any
	if err := json.Unmarshal(raw, &created); err != nil {
		t.Fatal(err)
	}
	tokens, _ := created["tokens"].(map[string]any)
	access, _ := tokens["accessToken"].(string)
	if !strings.HasPrefix(access, "dwa_") {
		t.Fatalf("access token %q", access)
	}
	codes, _ := created["recoveryCodes"].(map[string]any)
	list, _ := codes["codes"].([]any)
	if len(list) != 10 {
		t.Fatalf("recovery codes: %#v", codes)
	}
	owner, _ := created["owner"].(map[string]any)
	if owner["preferredName"] != "Layla" {
		t.Fatalf("owner: %#v", owner)
	}
	device, _ := created["device"].(map[string]any)
	if device["id"] == "" {
		t.Fatalf("device: %#v", device)
	}
	after := getJSON(t, n.http, n.url+"/v1/auth/status")
	if after["ownerExists"] != true || after["setupCodeRequired"] != false {
		t.Fatalf("status after create: %#v", after)
	}
}

func getJSON(t *testing.T, client *http.Client, url string) map[string]any {
	t.Helper()
	req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, url, nil)
	if err != nil {
		t.Fatal(err)
	}
	response, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = response.Body.Close() }()
	var body map[string]any
	if err := json.NewDecoder(response.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if response.StatusCode != http.StatusOK {
		t.Fatalf("%s status %d: %#v", url, response.StatusCode, body)
	}
	return body
}

func TestLockedSessionSignsOutOverHTTP(t *testing.T) {
	n := newNode(t)
	n.signUpOwner(t)
	phone, err := n.auth.SignInWithPassword(t.Context(), &authv1.SignInWithPasswordRequest{
		Password: ownerPassword, Device: &authv1.DeviceInfo{Name: "Test phone", Platform: "ios", Locale: "en"},
	})
	if err != nil {
		t.Fatal(err)
	}
	token := phone.GetSignIn().GetTokens().GetAccessToken()
	n.clock.Advance(time.Duration(auth.IdleLockMinutes["ios"]+1) * time.Minute)
	status, body, err := postHTTPJSON(n.http, n.url+"/v1/auth/sign-out", nil, token)
	if err != nil || status != http.StatusOK {
		t.Fatalf("sign-out status %d: %s (%v)", status, body, err)
	}
	var ended struct{ DeviceID string }
	if err := json.Unmarshal(body, &ended); err != nil || ended.DeviceID != phone.GetSignIn().GetDeviceId() {
		t.Fatalf("unexpected session %s", body)
	}
	if _, err := n.devices.ListDevices(as(t.Context(), token), nil); codeOf(err) != CodeUnauthorized {
		t.Fatalf("token after sign-out: %v", err)
	}
}

func TestHTTPAuthBackendFailure(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	n.pool.Close()
	status, _, err := getHTTPJSON(n.http, n.url+"/v1/owner", token)
	if err != nil || status != http.StatusInternalServerError {
		t.Fatalf("backend failure status %d (%v)", status, err)
	}
}

func TestHTTPRunEventPages(t *testing.T) {
	f := newUsageFixture(t, "2026-11-22T10:00:00Z")
	signed, err := f.auth.SignInWithPassword(t.Context(), &authv1.SignInWithPasswordRequest{Password: ownerPassword, Device: mac})
	if err != nil {
		t.Fatal(err)
	}
	token := signed.GetSignIn().GetTokens().GetAccessToken()
	runID := f.start(t, f.claude, "Empty timeline")
	for _, tc := range []struct {
		id, query string
		status    int
	}{
		{runID, "?limit=1&after=-1", 200}, {runID, "?limit=500", 200},
		{runID, "?limit=501", 400}, {runID, "?limit=0", 400}, {runID, "?after=-2", 400},
		{"fed8b051-8335-41ac-8280-dab4a83bb1ee", "", 404},
	} {
		status, body, err := getHTTPJSON(f.http, f.url+"/v1/runs/"+tc.id+"/events"+tc.query, token)
		if err != nil || status != tc.status {
			t.Fatalf("events %s%s: %d %s (%v)", tc.id, tc.query, status, body, err)
		}
		if status == 200 {
			var page struct {
				Events  []json.RawMessage
				LastSeq int64
				HasMore bool
			}
			if err := json.Unmarshal(body, &page); err != nil || page.Events == nil || len(page.Events) != 0 || page.HasMore || page.LastSeq != -1 {
				t.Fatalf("unexpected empty timeline %s", body)
			}
		}
	}
}
