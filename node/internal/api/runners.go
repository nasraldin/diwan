package api

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"golang.org/x/net/websocket"

	"node/internal/auth"
	"node/internal/events"
	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/runner/channel"
	"node/internal/schema"
)

// RunnerServer serves runner HTTP and WebSocket endpoints (apps/server/src/routes/runners.ts).
type RunnerServer struct {
	Store     *channel.Store
	Hub       *channel.Hub
	Auth      *auth.Service
	EventLog  *events.Log
	Now       func() time.Time
	OnRevoked func(ctx context.Context, runnerID string, tx events.Executor) ([]events.Event, error)
}

func (s *RunnerServer) now() time.Time {
	if s.Now != nil {
		return s.Now()
	}
	return time.Now().UTC()
}

func (s *RunnerServer) requireAuth(w http.ResponseWriter, r *http.Request, authn Authenticator, access auth.Access) (Caller, error) {
	if authn == nil {
		w.Header().Set(authenticateHeader, "Bearer")
		writeProblem(w, http.StatusUnauthorized, CodeUnauthorized)
		return Caller{}, errors.New("unauthorised")
	}
	token := BearerToken(r.Header.Get("Authorization"))
	if token == "" {
		w.Header().Set(authenticateHeader, "Bearer")
		writeProblem(w, http.StatusUnauthorized, CodeUnauthorized)
		return Caller{}, errors.New("unauthorised")
	}
	session, userID, err := authn.Authenticate(r.Context(), token)
	if err != nil {
		w.Header().Set(authenticateHeader, "Bearer")
		writeProblem(w, http.StatusUnauthorized, CodeUnauthorized)
		return Caller{}, err
	}
	d := auth.Decide(session, authn.Now(), access)
	if d != auth.DecisionOK {
		w.Header().Set(authenticateHeader, "Bearer")
		writeProblem(w, http.StatusUnauthorized, decisionCode(d))
		return Caller{}, errors.New("unauthorised")
	}
	return Caller{Session: session, UserID: userID}, nil
}

// CreateEnrollment creates a one-time enrollment token for a new runner (step-up operation).
func (s *RunnerServer) CreateEnrollment(w http.ResponseWriter, r *http.Request, authn Authenticator) {
	caller, err := s.requireAuth(w, r, authn, auth.Access{Kind: "owner", StepUp: true})
	if err != nil {
		return
	}
	now := s.now()
	token := auth.NewToken(auth.EnrollmentToken)
	expiresAt := now.Add(channel.RunnerEnrollmentMinutes * time.Minute)
	id := uuid.NewString()
	tokenHash := auth.HashToken(token)

	err = s.Store.WithTx(r.Context(), nil, func(tx channel.Executor) error {
		return s.Store.InsertEnrollment(r.Context(), tx, id, tokenHash, expiresAt, caller.Session.DeviceID, now)
	})
	if err != nil {
		writeProblem(w, http.StatusInternalServerError, CodeInternal)
		return
	}

	w.Header().Set(contentTypeHeader, jsonContentType)
	w.WriteHeader(http.StatusCreated)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"token":     token,
		"expiresAt": timestamp(expiresAt),
	})
}

// EnrollRunner registers this machine as a runner using an enrollment token and Ed25519 public key.
func (s *RunnerServer) EnrollRunner(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Token     string `json:"token"`
		Name      string `json:"name"`
		OS        string `json:"os"`
		PublicKey string `json:"publicKey"`
	}
	if !readBody(w, r, &body) {
		return
	}
	body.Name = strings.TrimSpace(body.Name)
	if body.Name == "" || utf8.RuneCountInString(body.Name) > channel.RunnerNameMax ||
		(body.OS != "macos" && body.OS != "linux" && body.OS != "windows") {
		writeProblem(w, http.StatusBadRequest, CodeBadRequest)
		return
	}
	if !channel.IsEd25519PublicKey(body.PublicKey) {
		w.Header().Set(contentTypeHeader, jsonContentType)
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"code": CodeBadRequest,
			"issues": []map[string]any{
				{"path": []string{"body", "publicKey"}, "message": "validation.runnerPublicKey"},
			},
			"retryAfterSeconds": nil,
		})
		return
	}

	ctx := r.Context()
	now := s.now()
	var runnerJSON []byte
	err := s.Store.WithTx(ctx, nil, func(tx channel.Executor) error {
		runner, err := s.Store.Enroll(ctx, tx, auth.HashToken(body.Token), now, body.Name, body.OS, body.PublicKey)
		if err != nil || runner == nil {
			return err
		}
		view := channel.ToRunner(runner)
		runnerJSON, err = schema.MarshalJSON(view)
		if err != nil || s.EventLog == nil {
			return err
		}
		_, err = s.EventLog.Append(ctx, tx, events.Event{Type: "runner.updated", Payload: view})
		return err
	})
	if err != nil {
		writeProblem(w, http.StatusInternalServerError, CodeInternal)
		return
	}
	if runnerJSON == nil {
		writeProblem(w, http.StatusUnauthorized, "enrollment_invalid")
		return
	}
	w.Header().Set(contentTypeHeader, jsonContentType)
	w.WriteHeader(http.StatusCreated)
	_, _ = w.Write(runnerJSON)
}

// ListRunners returns all enrolled runners that were not revoked.
func (s *RunnerServer) ListRunners(w http.ResponseWriter, r *http.Request, authn Authenticator) {
	if _, err := s.requireAuth(w, r, authn, auth.Access{Kind: "owner", StepUp: false}); err != nil {
		return
	}
	list, err := s.Store.List(r.Context())
	if err != nil {
		writeProblem(w, http.StatusInternalServerError, CodeInternal)
		return
	}

	runners := make([]json.RawMessage, len(list))
	for i, rec := range list {
		b, err := schema.MarshalJSON(channel.ToRunner(rec))
		if err != nil {
			writeProblem(w, http.StatusInternalServerError, CodeInternal)
			return
		}
		runners[i] = b
	}
	w.Header().Set(contentTypeHeader, jsonContentType)
	w.WriteHeader(http.StatusOK)
	_ = json.NewEncoder(w).Encode(map[string]any{"runners": runners})
}

var errNotFound = errors.New("not found")

func parseRunnerIDPath(r *http.Request) string {
	runnerID := r.PathValue("runnerId")
	if runnerID != "" {
		return runnerID
	}
	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) >= 3 && parts[0] == "v1" && parts[1] == "runners" {
		return parts[2]
	}
	return ""
}

func (s *RunnerServer) disableRunnerLocalAccounts(ctx context.Context, tx channel.Executor, runnerID string) ([]*domainv1.ProviderAccount, error) {
	accounts, err := s.Store.ListLocalCliAccounts(ctx, tx, runnerID, true)
	if err != nil {
		return nil, err
	}
	var disabled []*domainv1.ProviderAccount
	disabledState := "disabled"
	for _, acct := range accounts {
		if acct.Account.State != "disabled" {
			up, err := s.Store.UpdateAccount(ctx, tx, acct.Account.Id, &disabledState, nil)
			if err != nil {
				return nil, err
			}
			disabled = append(disabled, up)
		}
	}
	return disabled, nil
}

func (s *RunnerServer) logRevokeEvents(ctx context.Context, tx channel.Executor, updated *channel.RunnerRecord, disabled []*domainv1.ProviderAccount, updates []events.Event) error {
	if s.EventLog == nil {
		return nil
	}
	domainEvents := []events.Event{
		{Type: "runner.updated", Payload: channel.ToRunner(updated)},
	}
	for _, acct := range disabled {
		domainEvents = append(domainEvents, events.Event{Type: "provider_account.updated", Payload: acct})
	}
	domainEvents = append(domainEvents, updates...)
	_, err := s.EventLog.Append(ctx, tx, domainEvents...)
	return err
}

func (s *RunnerServer) revokeRunnerTx(ctx context.Context, tx channel.Executor, runnerID string, now time.Time) (*channel.RunnerRecord, error) {
	current, err := s.Store.Find(ctx, tx, runnerID, true)
	if err != nil {
		return nil, err
	}
	if current == nil {
		return nil, errNotFound
	}
	if current.RevokedAt != nil {
		return current, nil
	}
	offline := "offline"
	updated, err := s.Store.Update(ctx, tx, current.Runner.Id, channel.RunnerUpdates{
		RevokedAt: &now,
		State:     &offline,
	})
	if err != nil {
		return nil, err
	}
	disabled, err := s.disableRunnerLocalAccounts(ctx, tx, current.Runner.Id)
	if err != nil {
		return nil, err
	}
	var updates []events.Event
	if s.OnRevoked != nil {
		updates, err = s.OnRevoked(ctx, current.Runner.Id, tx)
		if err != nil {
			return nil, err
		}
	}
	if err := s.logRevokeEvents(ctx, tx, updated, disabled, updates); err != nil {
		return nil, err
	}
	return updated, nil
}

// RevokeRunner marks a runner as revoked, disables its localCli accounts, and cuts its connection.
func (s *RunnerServer) RevokeRunner(w http.ResponseWriter, r *http.Request, authn Authenticator) {
	if _, err := s.requireAuth(w, r, authn, auth.Access{Kind: "owner", StepUp: true}); err != nil {
		return
	}
	runnerID := parseRunnerIDPath(r)
	now := s.now()
	var updated *channel.RunnerRecord
	err := s.Store.WithTx(r.Context(), nil, func(tx channel.Executor) error {
		var txErr error
		updated, txErr = s.revokeRunnerTx(r.Context(), tx, runnerID, now)
		return txErr
	})
	if errors.Is(err, errNotFound) {
		writeProblem(w, http.StatusNotFound, CodeNotFound)
		return
	}
	if err != nil {
		writeProblem(w, http.StatusInternalServerError, CodeInternal)
		return
	}

	if s.Hub != nil {
		s.Hub.Revoked(updated.Runner.Id)
	}

	runnerJSON, err := schema.MarshalJSON(channel.ToRunner(updated))
	if err != nil {
		writeProblem(w, http.StatusInternalServerError, CodeInternal)
		return
	}
	w.Header().Set(contentTypeHeader, jsonContentType)
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(runnerJSON)
}

// ListProviderAccounts returns all provider accounts including implicit localCli accounts.
func (s *RunnerServer) ListProviderAccounts(w http.ResponseWriter, r *http.Request, authn Authenticator) {
	if _, err := s.requireAuth(w, r, authn, auth.Access{Kind: "owner", StepUp: false}); err != nil {
		return
	}
	accounts, err := s.Store.ListAccounts(r.Context())
	if err != nil {
		writeProblem(w, http.StatusInternalServerError, CodeInternal)
		return
	}

	rawAccounts := make([]json.RawMessage, len(accounts))
	for i, acct := range accounts {
		b, err := schema.MarshalJSON(acct)
		if err != nil {
			writeProblem(w, http.StatusInternalServerError, CodeInternal)
			return
		}
		rawAccounts[i] = b
	}
	w.Header().Set(contentTypeHeader, jsonContentType)
	w.WriteHeader(http.StatusOK)
	_ = json.NewEncoder(w).Encode(map[string]any{"accounts": rawAccounts})
}

// Mount registers runner HTTP routes and the WebSocket runner channel on mux.
func (s *RunnerServer) Mount(mux *http.ServeMux, authn Authenticator, log *slog.Logger) {
	mux.HandleFunc("POST /v1/runners/enrollments", func(w http.ResponseWriter, r *http.Request) {
		s.CreateEnrollment(w, r, authn)
	})
	mux.HandleFunc("POST /v1/runners", func(w http.ResponseWriter, r *http.Request) {
		s.EnrollRunner(w, r)
	})
	mux.HandleFunc("GET /v1/runners", func(w http.ResponseWriter, r *http.Request) {
		s.ListRunners(w, r, authn)
	})
	mux.HandleFunc("POST /v1/runners/{runnerId}/revoke", func(w http.ResponseWriter, r *http.Request) {
		s.RevokeRunner(w, r, authn)
	})
	mux.HandleFunc("GET /v1/provider-accounts", func(w http.ResponseWriter, r *http.Request) {
		s.ListProviderAccounts(w, r, authn)
	})

	wsServer := websocket.Server{
		Handshake: func(cfg *websocket.Config, req *http.Request) error {
			// Accept any Origin: runners are daemons, not browsers (ADR-0015).
			if cfg.Origin == nil {
				cfg.Origin = &url.URL{Scheme: "http", Host: req.Host}
			}
			return nil
		},
		Handler: func(ws *websocket.Conn) {
			addr := reqClientAddress(ws.Request())
			s.Hub.AcceptWebsocket(ws, addr)
		},
	}
	// No method prefix: the Upgrade request must reach websocket.Server intact.
	mux.Handle("/v1/runners/connect", wsServer)
}

func reqClientAddress(r *http.Request) string {
	if r == nil {
		return "unknown"
	}
	if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		return host
	}
	return r.RemoteAddr
}
