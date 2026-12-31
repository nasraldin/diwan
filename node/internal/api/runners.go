package api

import (
	"context"
	"errors"
	"net"
	"net/http"
	"net/url"
	"time"

	"golang.org/x/net/websocket"

	"node/internal/events"
	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/runner/channel"
)

// RunnerServer serves runner RPCs and the authenticated runner channel.
type RunnerServer struct {
	Store     *channel.Store
	Hub       *channel.Hub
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

var errNotFound = errors.New("not found")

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

// Runner commands and events use a dedicated authenticated WebSocket.
func (s *RunnerServer) mountChannel(mux *http.ServeMux) {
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
