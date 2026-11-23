package api

import (
	"encoding/json"
	"net/http"
)

// HealthPath is the plain HTTP health route probes, load balancers and `curl` use, as the
// TypeScript server serves it: 200 {"status":"ok","database":"up","version":…} when the database
// is up and migrated, 503 {"status":CodeUnavailable,"database":"down",…} otherwise. It and
// SystemService.GetHealth answer from the same check; the route stays for what cannot speak
// Connect (a load balancer's probe, a container's HEALTHCHECK).
const HealthPath = "/v1/health"

func healthHandler(s *System) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			writeProblem(w, http.StatusMethodNotAllowed, CodeBadRequest)
			return
		}
		up := s.Migrated != nil && s.Migrated(r.Context())
		body := map[string]string{"status": "ok", "database": "up", "version": s.Version}
		status := http.StatusOK
		if !up {
			body = map[string]string{"status": CodeUnavailable, "database": "down", "version": s.Version}
			status = http.StatusServiceUnavailable
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(status)
		_ = json.NewEncoder(w).Encode(body)
	})
}
