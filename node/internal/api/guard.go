package api

import (
	"encoding/json"
	"log/slog"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
)

// GuardOptions say which callers a web page could not forge (apps/server/src/http/origin.ts).
type GuardOptions struct {
	// Listen is the address the node listens on.
	Listen string
	// AllowedOrigins are web origins allowed to call the API (`Origin`), e.g. the web app.
	// Native clients send none.
	AllowedOrigins []string
	// AllowedHosts are extra names clients may use in `Host`, e.g. a Tailscale address.
	AllowedHosts []string
}

// wildcard listen addresses mean "every interface": they name no host a client would use.
var wildcard = map[string]bool{"0.0.0.0": true, "::": true, "[::]": true}

// HostName is the lower-cased host name of a `Host` header or URL host, brackets and port
// removed (`[::1]:4310` → `::1`).
func HostName(header string) string {
	value := strings.ToLower(strings.TrimSpace(header))
	if strings.HasPrefix(value, "[") {
		if end := strings.Index(value, "]"); end > 0 {
			return value[1:end]
		}
		return ""
	}
	if addr, err := netip.ParseAddr(value); err == nil && addr.Is6() {
		return value // a bare IPv6 address has several colons and no port
	}
	name, _, _ := strings.Cut(value, ":")
	return name
}

// IsLoopback is `localhost`, any 127.0.0.0/8 address, `::1`, or an IPv4-mapped loopback.
func IsLoopback(name string) bool {
	if name == "localhost" || name == "::1" {
		return true
	}
	v4 := strings.TrimPrefix(name, "::ffff:")
	addr, err := netip.ParseAddr(v4)
	return err == nil && addr.Is4() && addr.IsLoopback()
}

// Guard refuses requests a web page could make behind the user's back (docs/14): an `Origin`
// that is not allowed (browsers send it on every cross-site request, which CORS does not
// protect, so a page cannot read the event stream), and a `Host` the node was not told about
// (DNS rebinding). Loopback names always pass; so do the listen address (unless it is a
// wildcard), the hosts of allowed origins and AllowedHosts. Refusals are 403 ApiError `forbidden`.
func Guard(next http.Handler, opts GuardOptions, log *slog.Logger) http.Handler {
	origins := map[string]bool{}
	hosts := map[string]bool{}
	for _, h := range opts.AllowedHosts {
		hosts[HostName(h)] = true
	}
	listenHost := opts.Listen
	if h, _, err := net.SplitHostPort(opts.Listen); err == nil {
		listenHost = h
	}
	if listen := HostName(listenHost); !wildcard[opts.Listen] && !wildcard[listenHost] && !wildcard[listen] && listen != "" {
		hosts[listen] = true
	}
	for _, o := range opts.AllowedOrigins {
		origins[o] = true
		if u, err := url.Parse(o); err == nil {
			hosts[HostName(u.Host)] = true
		}
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if origin := r.Header.Get("Origin"); origin != "" && !origins[origin] {
			log.WarnContext(r.Context(), "refused request from a web origin", "origin", origin)
			writeProblem(w, http.StatusForbidden, CodeForbidden)
			return
		}
		if name := HostName(r.Host); !IsLoopback(name) && !hosts[name] {
			log.WarnContext(r.Context(), "refused request for a host name the node does not serve", "host", r.Host)
			writeProblem(w, http.StatusForbidden, CodeForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// writeProblem answers a plain HTTP request with an ApiError body, as the TypeScript server does.
func writeProblem(w http.ResponseWriter, status int, code string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{"code": code, "issues": []any{}, "retryAfterSeconds": nil})
}
