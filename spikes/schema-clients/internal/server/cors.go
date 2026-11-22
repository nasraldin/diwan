package server

import (
	"net/http"
	"slices"
	"strings"
)

// The headers a Connect, gRPC or gRPC-Web browser client sends and must be able to read
// (the lists published in connectrpc.com/cors, written out to avoid a dependency).
var (
	allowedMethods = []string{http.MethodGet, http.MethodPost}
	allowedHeaders = []string{
		"Content-Type", "Connect-Protocol-Version", "Connect-Timeout-Ms", "Connect-Accept-Encoding",
		"Connect-Content-Encoding", "Grpc-Timeout", "X-Grpc-Web", "X-User-Agent",
	}
	exposedHeaders = []string{
		"Grpc-Status", "Grpc-Message", "Grpc-Status-Details-Bin", "Connect-Accept-Encoding",
		"Connect-Content-Encoding", "Content-Encoding",
	}
)

// withCORS lets the listed origins call the API from a browser. A request with any other
// Origin is refused with 403 before it reaches a handler; one with no Origin (curl, the
// Electron main process, iOS) is not a browser's cross-origin request and passes.
func withCORS(next http.Handler, allowed []string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin == "" {
			next.ServeHTTP(w, r)
			return
		}
		if !slices.Contains(allowed, origin) {
			http.Error(w, "origin not allowed", http.StatusForbidden)
			return
		}
		h := w.Header()
		h.Set("Access-Control-Allow-Origin", origin)
		h.Add("Vary", "Origin")
		h.Set("Access-Control-Expose-Headers", strings.Join(exposedHeaders, ", "))
		if r.Method == http.MethodOptions && r.Header.Get("Access-Control-Request-Method") != "" {
			h.Set("Access-Control-Allow-Methods", strings.Join(allowedMethods, ", "))
			h.Set("Access-Control-Allow-Headers", strings.Join(allowedHeaders, ", "))
			h.Set("Access-Control-Max-Age", "7200")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
