package api

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestDesktopOwnerRoutesRequireASession(t *testing.T) {
	client := desktopClient{base: newNode(t).url}
	for _, route := range []string{
		"GET /v1/owner", "PATCH /v1/owner", "POST /v1/auth/sign-out",
		"POST /v1/auth/passkeys/options", "POST /v1/auth/passkeys", "POST /v1/auth/recovery-codes",
		"GET /v1/workspaces", "POST /v1/workspaces", "GET /v1/usage",
		"GET /v1/events", "GET /v1/events/stream", "GET /v1/devices",
		"POST /v1/devices/absent/confirm", "POST /v1/devices/absent/revoke", "GET /v1/runs",
		"POST /v1/runs", "GET /v1/runs/absent", "GET /v1/runs/absent/events",
		"POST /v1/runs/absent/pause", "POST /v1/runs/absent/resume", "POST /v1/runs/absent/stop",
	} {
		t.Run(route, func(t *testing.T) {
			method, path, _ := strings.Cut(route, " ")
			reply := client.request(t, method, path, nil, 401)
			if reply.code() != CodeUnauthorized {
				t.Fatalf("expected sign-in refusal, got %s", reply.code())
			}
		})
	}
}

func TestDesktopRejectsInvalidRequestBodies(t *testing.T) {
	client := desktopClient{base: newNode(t).url}
	for _, path := range []string{"/v1/owner", "/v1/auth/sign-in/password", "/v1/auth/sign-in/passkey", "/v1/auth/sign-in/recovery-code", "/v1/auth/refresh"} {
		t.Run(path, func(t *testing.T) {
			client.request(t, "POST", path, "expected an object", 400)
		})
	}
	client.request(t, "POST", "/v1/auth/refresh", map[string]string{}, 400)
	owner := client.request(t, "POST", "/v1/owner", ownerBody(nil), 201)
	client.token = owner.nestedString("tokens", "accessToken")
	for _, route := range []string{"PATCH /v1/owner", "POST /v1/auth/passkeys", "POST /v1/workspaces", "POST /v1/runs"} {
		t.Run(route, func(t *testing.T) {
			method, path, _ := strings.Cut(route, " ")
			client.request(t, method, path, "expected an object", 400)
		})
	}
	client.request(t, "GET", "/v1/events/stream?after=-1", nil, 400)
}

func TestDesktopEventPageBounds(t *testing.T) {
	n := newNode(t)
	client := desktopClient{base: n.url, token: n.signUpOwner(t).GetTokens().GetAccessToken()}
	for _, query := range []string{"after=-1", "after=invalid", "limit=invalid", "limit=0", "limit=501", "limit=4294967296"} {
		client.request(t, "GET", "/v1/events?"+query, nil, 400)
	}
	for _, query := range []string{"", "after=0&limit=1", "limit=500"} {
		client.request(t, "GET", "/v1/events?"+query, nil, 200)
	}
}

func TestDesktopSignInEndpointsShareRetryAfter(t *testing.T) {
	n := newNode(t, func(o *Options) { o.Limits.Burst = 1 })
	client := desktopClient{base: n.url}
	// Consume the single attempt; malformed sign-in input also consumes budget.
	client.request(t, "POST", "/v1/auth/refresh", "invalid", 400)
	for _, path := range []string{"/v1/owner", "/v1/auth/sign-in/password", "/v1/auth/sign-in/recovery-code", "/v1/auth/sign-in/passkey/options", "/v1/auth/sign-in/passkey", "/v1/auth/refresh"} {
		req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, n.url+path, nil)
		if err != nil {
			t.Fatal(err)
		}
		res, err := n.http.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		var body struct {
			Code              string
			RetryAfterSeconds int
		}
		err = json.NewDecoder(res.Body).Decode(&body)
		_ = res.Body.Close()
		if err != nil || res.StatusCode != http.StatusTooManyRequests || body.Code != CodeRateLimited || body.RetryAfterSeconds <= 0 || res.Header.Get("Retry-After") != strconv.Itoa(body.RetryAfterSeconds) {
			t.Fatalf("invalid rate-limit response for %s: status %d, code %s", path, res.StatusCode, body.Code)
		}
	}
	n.clock.Advance(time.Minute)
	client.request(t, "POST", "/v1/auth/refresh", "invalid", 400)
}

func TestUnconfiguredDesktopServicesReturnNotFound(t *testing.T) {
	n := newNode(t, func(o *Options) {
		o.Services.Owner = nil
		o.Services.Workspaces = nil
		o.Services.Usage = nil
		o.Services.Events = nil
		o.Services.Runs = nil
		o.Services.Devices = nil
	})
	client := desktopClient{base: n.url, token: n.signUpOwner(t).GetTokens().GetAccessToken()}
	for _, route := range []string{"GET /v1/owner", "PATCH /v1/owner", "GET /v1/workspaces", "POST /v1/workspaces", "GET /v1/usage", "GET /v1/events", "GET /v1/events/stream", "GET /v1/devices", "POST /v1/devices/absent/confirm", "GET /v1/runs", "GET /v1/runs/absent", "GET /v1/runs/absent/events", "POST /v1/runs"} {
		t.Run(route, func(t *testing.T) {
			method, path, _ := strings.Cut(route, " ")
			if got := client.request(t, method, path, nil, http.StatusNotFound).code(); got != CodeNotFound {
				t.Fatalf("expected not-found response, got %s", got)
			}
		})
	}
}

func TestDesktopDataReadsReportStorageOutages(t *testing.T) {
	// Keep session authentication online while the stores behind the routes are unavailable.
	offline := database(t)
	offline.Close()
	n := newNode(t, func(o *Options) {
		services := &o.Services
		ownerStore := *services.Owner.Auth
		ownerStore.DB = offline
		services.Owner.Auth = &ownerStore
		services.Devices.Auth = &ownerStore
		services.Events.Log.DB = offline
		services.Workspaces.Store.DB = offline
		services.Runs.Store.DB = offline
		services.Usage.Store.DB = offline
	})
	client := desktopClient{base: n.url, token: n.signUpOwner(t).GetTokens().GetAccessToken()}
	for _, path := range []string{"/v1/owner", "/v1/workspaces", "/v1/usage", "/v1/events", "/v1/devices", "/v1/runs", "/v1/runs/00000000-0000-4000-8000-000000000001"} {
		t.Run(path, func(t *testing.T) {
			if got := client.request(t, "GET", path, nil, http.StatusInternalServerError).code(); got != CodeInternal {
				t.Fatalf("expected internal error, got %s", got)
			}
		})
	}
}

func TestDesktopRequiresOneCompleteBodyWithinTheRequestLimit(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	workspace, err := json.Marshal(homeRequest())
	if err != nil {
		t.Fatal(err)
	}
	requests := map[string]string{
		"/v1/workspaces": string(workspace),
		"/v1/runs":       `{"runnerId":"00000000-0000-4000-8000-000000000001","providerAccountId":"00000000-0000-4000-8000-000000000002","folder":"/repo","title":"Example","prompt":"Example"}`,
	}
	for route, valid := range requests {
		for name, suffix := range map[string]string{"two objects": " {}", "trailing text": " extra", "too large": strings.Repeat(" ", maxBody)} {
			t.Run(route+"/"+name, func(t *testing.T) {
				req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, n.url+route, strings.NewReader(valid+suffix))
				if err != nil {
					t.Fatal(err)
				}
				req.Header.Set("Content-Type", "application/json")
				req.Header.Set("Authorization", authHeader(token))
				reply := contractDo(t, req)
				if reply.status != http.StatusBadRequest || reply.code() != CodeBadRequest {
					t.Fatalf("expected bad_request, got %d %q", reply.status, reply.code())
				}
			})
		}
	}
}
