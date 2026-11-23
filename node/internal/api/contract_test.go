package api

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"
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
	response, err := n.http.Post(n.url+"/v1/owner", "application/json", strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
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
	response, err := client.Get(url)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	var body map[string]any
	if err := json.NewDecoder(response.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if response.StatusCode != http.StatusOK {
		t.Fatalf("%s status %d: %#v", url, response.StatusCode, body)
	}
	return body
}
