package api

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// The cases of apps/server/src/http/origin.test.ts, carried by name.

func TestHostNames(t *testing.T) {
	for _, name := range []string{"localhost", "127.0.0.1", "127.1.2.3", "::1", "::ffff:127.0.0.1"} {
		t.Run(name+" is loopback", func(t *testing.T) {
			if !IsLoopback(name) {
				t.Fatal("not loopback")
			}
		})
	}
	for _, name := range []string{"128.0.0.1", "localhost.evil.example", "127.0.0.1.evil.example", "::2", "100.64.0.7"} {
		t.Run(name+" is not loopback", func(t *testing.T) {
			if IsLoopback(name) {
				t.Fatal("loopback")
			}
		})
	}
	t.Run("reads the name out of Host headers", func(t *testing.T) {
		for header, want := range map[string]string{
			"LocalHost:4310": "localhost", "[::1]:4310": "::1", "::1": "::1", "diwan.tail.ts.net": "diwan.tail.ts.net",
		} {
			if got := HostName(header); got != want {
				t.Errorf("HostName(%q) = %q, want %q", header, got, want)
			}
		}
	})
}

// status calls the health route with headers set, through Guard.
func status(t *testing.T, h http.Handler, header map[string]string) (int, string) {
	t.Helper()
	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, HealthPath, nil)
	for k, v := range header {
		if k == "Host" {
			req.Host = v
		} else {
			req.Header.Set(k, v)
		}
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	body, _ := io.ReadAll(rec.Body)
	return rec.Code, string(body)
}

func healthOnly(opts GuardOptions) http.Handler {
	return New(Options{Services: Services{System: &System{Version: "1", Migrated: nil}}, Guard: opts})
}

func TestHostCheckWithAllowedHostsAndOrigins(t *testing.T) {
	t.Run("accepts loopback and allowed hosts only", func(t *testing.T) {
		h := healthOnly(GuardOptions{
			Listen: "127.0.0.1", AllowedHosts: []string{"100.64.0.7", "diwan.tail.ts.net"},
			AllowedOrigins: []string{"https://web.tail.ts.net"},
		})
		for host, want := range map[string]int{
			"127.0.0.1:4310": 503, "100.64.0.7:4310": 503, "diwan.tail.ts.net": 503, "web.tail.ts.net": 503,
			"0.0.0.0:4310": 403, "rebind.evil.example": 403,
		} {
			// 503: the guard let it through to the health route (no database here).
			if got, _ := status(t, h, map[string]string{"Host": host}); got != want {
				t.Errorf("Host %s: %d, want %d", host, got, want)
			}
		}
	})
}

func TestRequestGuard(t *testing.T) {
	t.Run("accepts native clients (no Origin) and allowed origins", requestGuardCase1)
	t.Run("refuses HTTP from a foreign origin with a 403 ApiError", requestGuardCase2)
	t.Run("refuses a non-loopback Host while listening on loopback (DNS rebinding)", requestGuardCase3)
	// The WebSocket case of the TypeScript server is the event stream's (DIW-959); its rule is
	// this one for every request, streams included: a Connect call from a web page's origin.
	t.Run("refuses a Connect call from a web page's origin (cross-site request)", requestGuardCase4)
	t.Run("a node listening on every interface accepts only the hosts it was told about", requestGuardCase5)
}

func requestGuardCase1(t *testing.T) {
	h := guarded()
	for _, header := range []map[string]string{{"Host": "127.0.0.1"}, {"Host": "127.0.0.1", "Origin": "https://diwan.tail.ts.net"}} {
		if got, _ := status(t, h, header); got == http.StatusForbidden {
			t.Fatalf("%v refused", header)
		}
	}
}

func requestGuardCase2(t *testing.T) {
	h := guarded()
	got, body := status(t, h, map[string]string{"Host": "127.0.0.1", "Origin": "https://evil.example"})
	var problem struct {
		Code   string `json:"code"`
		Issues []any  `json:"issues"`
	}
	if got != http.StatusForbidden || json.Unmarshal([]byte(body), &problem) != nil || problem.Code != CodeForbidden {
		t.Fatalf("%d %s", got, body)
	}
}

func requestGuardCase3(t *testing.T) {
	h := guarded()
	if got, _ := status(t, h, map[string]string{"Host": "rebind.evil.example:4310"}); got != http.StatusForbidden {
		t.Fatalf("%d", got)
	}
}

func requestGuardCase4(t *testing.T) {
	n := newNode(t)
	req, _ := http.NewRequestWithContext(t.Context(), http.MethodPost, n.url+"/app.auth.v1.AuthService/GetAuthStatus", strings.NewReader("{}"))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Origin", "https://evil.example")
	resp, err := n.http.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("%d", resp.StatusCode)
	}
}

func requestGuardCase5(t *testing.T) {
	wide := healthOnly(GuardOptions{Listen: "0.0.0.0", AllowedHosts: []string{"100.64.0.7"}})
	if got, _ := status(t, wide, map[string]string{"Host": "0.0.0.0"}); got != http.StatusForbidden {
		t.Fatalf("Host 0.0.0.0: %d", got)
	}
	if got, _ := status(t, wide, map[string]string{"Host": "100.64.0.7"}); got == http.StatusForbidden {
		t.Fatal("allowed host refused")
	}
}

// guarded is the health route behind the guard of a loopback node that allows one web origin.
func guarded() http.Handler {
	return healthOnly(GuardOptions{Listen: "127.0.0.1", AllowedOrigins: []string{"https://diwan.tail.ts.net"}})
}
