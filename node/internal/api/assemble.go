package api

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"node/internal/auth"
	"node/internal/auth/nodekey"
	"node/internal/events"
	"node/internal/runner/channel"
	"node/internal/runs"
	"node/internal/usage"
	"node/internal/workspaces"
)

// AssembleConfig is what the running node knows about itself.
type AssembleConfig struct {
	Version  string
	DataDir  string
	RPID     string
	Origins  []string
	Migrated func(context.Context) bool
	Log      *slog.Logger
}

// Assembled is the API the node serves, and the background work that feeds it.
type Assembled struct {
	Handler http.Handler
	close   func()
}

// Close stops the event notifier and the runner hub. The caller closes the database pool after.
func (a *Assembled) Close() {
	if a != nil && a.close != nil {
		a.close()
	}
}

// Assemble wires the services the desktop and the command line call onto one handler.
func Assemble(ctx context.Context, pool *pgxpool.Pool, cfg AssembleConfig) (*Assembled, error) {
	key, err := nodekey.Open(cfg.DataDir)
	if err != nil {
		return nil, err
	}
	return assembleWithKey(ctx, pool, cfg, key)
}

func assembleWithKey(ctx context.Context, pool *pgxpool.Pool, cfg AssembleConfig, key []byte) (*Assembled, error) {
	rpID := cfg.RPID
	if rpID == "" {
		rpID = "localhost"
	}
	factors, err := auth.NewSecondFactors(key, auth.WebAuthnConfig{
		RPID: rpID, RPName: "Diwan", Origins: cfg.Origins,
	}, "Diwan")
	if err != nil {
		return nil, fmt.Errorf("webauthn: %w", err)
	}
	logger := cfg.Log
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	streams := &StreamRegistry{}
	log := &events.Log{DB: pool}
	authEvents := AuthEvents{Log: log}
	service := &auth.Service{
		DB: pool, Sessions: &auth.Sessions{DB: pool, Streams: streams, Now: time.Now},
		Events: authEvents, SecondFactors: factors,
	}
	notifier := &events.Notifier{Connect: events.ListenOn(pool), Log: logger}
	runnerServer, runService := AssembleRuns(pool, service, log, logger)
	hub := runnerServer.Hub
	workspacesStore := &workspaces.Store{DB: pool, Auth: service, Events: authEvents, Now: time.Now}
	services := Services{
		System:     &System{Version: cfg.Version, Migrated: cfg.Migrated},
		Auth:       &AuthServer{Auth: service, LoopbackOnly: true},
		Owner:      &OwnerServer{Auth: service},
		Workspaces: &WorkspaceServer{Store: workspacesStore},
		Usage:      &UsageServer{Auth: service, Store: &usage.Store{DB: pool}, Now: time.Now},
		Events:     &EventServer{Log: log, Notifier: notifier, Sessions: service.Sessions, Streams: streams},
		Devices:    &DeviceServer{Auth: service},
		People:     &PeopleServer{Auth: service},
		Runner:     runnerServer,
		Runs:       runService,
	}
	handler := New(Options{
		Services: services,
		Authn:    NewAuthenticator(service),
		Guard:    GuardOptions{Listen: "localhost"},
		Limits:   DefaultLimits(time.Now),
		Log:      logger,
	})
	nctx, stop := context.WithCancel(context.Background())
	go func() { _ = notifier.Run(nctx) }()
	select {
	case <-notifier.Ready():
	case <-time.After(5 * time.Second):
		logger.Warn("the event listener did not become ready; the API is serving")
	}
	if err := hub.Start(ctx); err != nil {
		stop()
		return nil, err
	}
	return &Assembled{
		Handler: handler,
		close: func() {
			stop()
			hub.Stop()
		},
	}, nil
}

// AssembleRuns connects the run projection and machine channel for both server modes.
// The caller starts and stops the returned runner hub.
func AssembleRuns(pool *pgxpool.Pool, service *auth.Service, log *events.Log, logger *slog.Logger) (*RunnerServer, *runs.Service) {
	runnerStore := &channel.Store{DB: pool}
	runStore := &runs.Store{DB: pool}
	hubOpts := channel.HubOptions{Store: runnerStore, EventLog: log, Logger: logger, Now: time.Now}
	runs.Wire(&hubOpts, runStore)
	hub := channel.NewHub(hubOpts)
	runService := &runs.Service{Store: runStore, Runners: runnerStore, Hub: hub, Events: log, Now: time.Now}
	return &RunnerServer{
		Store: runnerStore, Hub: hub, Auth: service, EventLog: log, Now: time.Now,
		OnRevoked: runStore.PauseRevoked,
	}, runService
}
