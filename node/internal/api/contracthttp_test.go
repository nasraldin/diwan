package api

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
	"time"

	"node/internal/auth"
	"node/internal/events"
)

var setupCodePattern = regexp.MustCompile(`setup code ([0-9A-Z-]{14})`)

// TestContractRoutesMatchTheDesktopClient is the JSON the desktop still parses
// (packages/contracts AuthStatus, CreateOwnerResult and SignInResult) on a server that listens
// beyond loopback, which is how Compose publishes the API.
func TestContractRoutesMatchTheDesktopClient(t *testing.T) {
	ts, code := publishedServer(t)
	status := contractGet(t, ts.URL+"/v1/auth/status")
	if status["ownerExists"] != false || status["setupCodeRequired"] != true {
		t.Fatalf("status before: %v", status)
	}
	refused := contractPost(t, ts.URL+"/v1/owner", ownerBody(nil))
	if refused.status != http.StatusForbidden || refused.code() != CodeSetupCodeRequired {
		t.Fatalf("missing code: %d %s", refused.status, refused.raw)
	}
	created := contractPost(t, ts.URL+"/v1/owner", ownerBody(&code))
	if created.status != http.StatusCreated {
		t.Fatalf("create: %d %s", created.status, created.raw)
	}
	assertCreatedOwner(t, created.raw)
	after := contractGet(t, ts.URL+"/v1/auth/status")
	if after["ownerExists"] != true || after["setupCodeRequired"] != false {
		t.Fatalf("status after: %v", after)
	}
	recoverWithFirstCode(t, ts.URL, created)
}

func TestPublishedOwnerSetupRejectsAnythingAfterTheJSONDocument(t *testing.T) {
	for _, tc := range []struct {
		name, suffix string
		status       int
	}{
		{"second value", " null", http.StatusBadRequest},
		{"trailing text", " extra", http.StatusBadRequest},
		{"request limit", strings.Repeat(" ", maxBody), http.StatusRequestEntityTooLarge},
	} {
		t.Run(tc.name, func(t *testing.T) {
			ts, code := publishedServer(t)
			valid, err := json.Marshal(ownerBody(&code))
			if err != nil {
				t.Fatal(err)
			}
			body := io.MultiReader(bytes.NewReader(valid), strings.NewReader(tc.suffix))
			request, err := http.NewRequestWithContext(t.Context(), http.MethodPost, ts.URL+"/v1/owner", body)
			if err != nil {
				t.Fatal(err)
			}
			request.Header.Set("Content-Type", "application/json")
			if result := contractDo(t, request); result.status != tc.status || result.code() != CodeBadRequest {
				t.Fatalf("owner setup returned %d, want %d and bad_request", result.status, tc.status)
			}
			if result := contractPost(t, ts.URL+"/v1/owner", ownerBody(&code)); result.status != http.StatusCreated {
				t.Fatalf("a well-formed request could not reuse the setup code: status %d", result.status)
			}
		})
	}
}

// TestALoopbackOnlyServerDoesNotAskLoopbackForTheSetupCode is the other half of the publish
// rule: a server that listens only on loopback trusts a local client and does not ask for the code.
func TestALoopbackOnlyServerDoesNotAskLoopbackForTheSetupCode(t *testing.T) {
	pool := database(t)
	sessions := &auth.Sessions{DB: pool, Streams: noStreams{}, Now: time.Now}
	svc := &auth.Service{DB: pool, Sessions: sessions, Events: noEvents{}, Notify: noNotes{}, SecondFactors: testFactors(t)}
	ts := httptest.NewServer(New(Options{
		Services:       Services{Auth: &AuthServer{Auth: svc, LoopbackOnly: true}},
		ContractRoutes: true,
		Guard:          GuardOptions{Listen: "127.0.0.1:4310"},
	}))
	t.Cleanup(ts.Close)
	status := contractGet(t, ts.URL+"/v1/auth/status")
	if status["ownerExists"] != false || status["setupCodeRequired"] != false {
		t.Fatalf("a loopback client of a loopback-only server needs no code: %v", status)
	}
}

func publishedServer(t *testing.T) (*httptest.Server, string) {
	t.Helper()
	pool := database(t)
	clock := &testClock{at: time.Date(2026, 11, 23, 8, 0, 0, 0, time.UTC)}
	sessions := &auth.Sessions{DB: pool, Streams: noStreams{}, Now: clock.Now}
	svc := &auth.Service{
		DB: pool, Sessions: sessions, Events: AuthEvents{Log: &events.Log{DB: pool}},
		Notify: noNotes{}, SecondFactors: testFactors(t),
	}
	var printed string
	setup := auth.NewSetupCode(clock.Now(), func(plain string, expires time.Time) {
		printed = "diwan-server: setup code " + plain + " (valid until " + expires.UTC().Format("2006-01-02T15:04:05.000Z") + ")\n"
	})
	found := setupCodePattern.FindStringSubmatch(printed)
	if found == nil {
		t.Fatalf("setup line %q", printed)
	}
	ts := httptest.NewServer(New(Options{
		Services: Services{
			System: &System{Version: "test", Migrated: func(context.Context) bool { return true }},
			Auth:   &AuthServer{Auth: svc, Setup: setup, LoopbackOnly: false},
		},
		ContractRoutes: true,
		Guard:          GuardOptions{Listen: "0.0.0.0:4310"},
	}))
	t.Cleanup(ts.Close)
	return ts, found[1]
}

func recoverWithFirstCode(t *testing.T, base string, created jsonReply) {
	t.Helper()
	codes := created.stringList("recoveryCodes", "codes")
	if len(codes) != 10 {
		t.Fatalf("recovery codes: %s", created.raw)
	}
	signedIn := contractPost(t, base+"/v1/auth/sign-in/recovery-code", map[string]any{
		"recoveryCode": codes[0],
		"device":       map[string]string{"name": "Layla’s iPhone", "platform": "ios", "locale": "en"},
		"credential":   nil,
	})
	if signedIn.status != http.StatusOK {
		t.Fatalf("recovery: %d %s", signedIn.status, signedIn.raw)
	}
	if signedIn.nestedString("device", "platform") != "ios" || signedIn.number("recoveryCodesLeft") != 9 {
		t.Fatalf("sign-in: %s", signedIn.raw)
	}
	if strings.Contains(signedIn.raw, `"recoveryCodes"`) {
		t.Fatal("a recovery sign-in must not hand out codes again")
	}
}

func ownerBody(code *string) map[string]any {
	return map[string]any{
		"fullName": "Layla Haddad", "preferredName": "Layla", "email": "layla@example.com",
		"password": ownerPassword, "timezone": "Asia/Dubai", "setupCode": code,
		"device":     map[string]string{"name": "Layla’s MacBook", "platform": "macos", "locale": "en"},
		"credential": nil,
	}
}

type jsonReply struct {
	status int
	raw    string
	body   map[string]any
}

func (r jsonReply) code() string {
	code, _ := r.body["code"].(string)
	return code
}

func (r jsonReply) number(key string) float64 {
	n, _ := r.body[key].(float64)
	return n
}

func (r jsonReply) nestedString(objectKey, key string) string {
	obj, _ := r.body[objectKey].(map[string]any)
	value, _ := obj[key].(string)
	return value
}

func (r jsonReply) stringList(objectKey, key string) []string {
	obj, _ := r.body[objectKey].(map[string]any)
	items, _ := obj[key].([]any)
	out := make([]string, 0, len(items))
	for _, item := range items {
		text, _ := item.(string)
		out = append(out, text)
	}
	return out
}

func contractGet(t *testing.T, url string) map[string]any {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), http.MethodGet, url, nil)
	if err != nil {
		t.Fatal(err)
	}
	return contractDo(t, req).body
}

func contractPost(t *testing.T, url string, body any) jsonReply {
	t.Helper()
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, url, bytes.NewReader(raw))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	return contractDo(t, req)
}

func contractDo(t *testing.T, req *http.Request) jsonReply {
	t.Helper()
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = res.Body.Close() }()
	text, err := io.ReadAll(res.Body)
	if err != nil {
		t.Fatal(err)
	}
	var body map[string]any
	if err := json.Unmarshal(text, &body); err != nil {
		t.Fatalf("status %d body %s", res.StatusCode, text)
	}
	return jsonReply{status: res.StatusCode, raw: string(text), body: body}
}

func assertCreatedOwner(t *testing.T, raw string) {
	t.Helper()
	var body map[string]any
	if err := json.Unmarshal([]byte(raw), &body); err != nil {
		t.Fatal(err)
	}
	owner := mapField(t, body, "owner")
	if _, ok := owner["passkeys"].([]any); !ok || owner["twoStepEnabled"] != false {
		t.Fatalf("owner %s", raw)
	}
	hours := mapField(t, owner, "workingHours")
	if _, ok := hours["days"].([]any); !ok || hours["start"] != "09:00" {
		t.Fatalf("working hours %v", hours)
	}
	device := mapField(t, body, "device")
	if device["platform"] != "macos" || device["revokedAt"] != nil {
		t.Fatalf("device %v", device)
	}
	if _, ok := device["confirmedAt"].(string); !ok {
		t.Fatalf("confirmedAt %v", device["confirmedAt"])
	}
	session := mapField(t, body, "session")
	if session["idleLockMinutes"] != float64(30) || !strings.Contains(raw, `"idleLockMinutes":30`) {
		t.Fatalf("idle lock %s", raw)
	}
	tokens := mapField(t, body, "tokens")
	access, _ := tokens["accessToken"].(string)
	refresh, _ := tokens["refreshToken"].(string)
	key, _ := body["deviceKey"].(string)
	if !strings.HasPrefix(access, "dwa_") || !strings.HasPrefix(refresh, "dwr_") || !strings.HasPrefix(key, "dwd_") {
		t.Fatalf("tokens %s", raw)
	}
	if body["recoveryCodesLeft"] != float64(10) {
		t.Fatalf("recoveryCodesLeft %v", body["recoveryCodesLeft"])
	}
}

func mapField(t *testing.T, body map[string]any, key string) map[string]any {
	t.Helper()
	obj, ok := body[key].(map[string]any)
	if !ok {
		t.Fatalf("%s is %T", key, body[key])
	}
	return obj
}
