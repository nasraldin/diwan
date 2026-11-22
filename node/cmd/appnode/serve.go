package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"node/internal/api"
	"node/internal/store"
	"node/internal/supervisor"
	"node/internal/supervisor/service"
)

// serveCommand runs the node until it is stopped: the configuration's data folder, its services
// (PostgreSQL), the database migrated, and the API on 127.0.0.1. Under Windows' service control
// manager it runs as the service.
func serveCommand(ctx context.Context, args []string, _ io.Writer) error {
	fs := flag.NewFlagSet("serve", flag.ContinueOnError)
	config := fs.String("config", "", "the installation's configuration (node.json)")
	if _, err := parse(fs, args, 0); err != nil {
		return err
	}
	path := *config
	if path == "" {
		in, err := service.Here()
		if err != nil {
			return err
		}
		path = in.Paths.ConfigFile()
	}
	cfg, err := service.ReadConfig(path)
	if err != nil {
		return err
	}
	if ran, err := service.RunAsService(func(ctx context.Context) error { return serve(ctx, cfg) }); ran {
		return err
	}
	return serve(ctx, cfg)
}

// serve is the server role until ctx ends.
func serve(ctx context.Context, cfg service.Config) error {
	// The data folder's layout (owner-only folders) before anything is written there.
	layout := supervisor.NewLayout(cfg.Data)
	if err := layout.Prepare(); err != nil {
		return err
	}
	logs, err := supervisor.OpenRotatingLog(layout.LogsDir, "node.log", 10<<20, 5)
	if err != nil {
		return fmt.Errorf("opening the log: %w", err)
	}
	defer func() { _ = logs.Close() }()
	logger := slog.New(slog.NewJSONHandler(logs, nil)).With("version", version)
	if _, err := service.EnsureNodeID(cfg.Data); err != nil {
		return err
	}
	services := supervisor.NewServices(cfg.Data, logger, "")
	if st := services.Supervisor.Start(); st.Phase != supervisor.PhaseReady {
		services.Supervisor.Stop()
		return fmt.Errorf("the services did not start: %s", describe(st))
	}
	// Stopping the node stops its services (the user, or the service manager, stopped it).
	defer services.Supervisor.Stop()
	dsn := services.Postgres.DSN(supervisor.Database)
	if _, err := store.Prepare(ctx, dsn); err != nil {
		logger.Error("the database could not be migrated", "error", err)
		return err
	}
	var lc net.ListenConfig
	ln, err := lc.Listen(ctx, "tcp", cfg.Listen)
	if err != nil {
		return err
	}
	srv := &http.Server{
		Handler: api.NewHandler(api.Services{System: &api.System{
			Version:  version,
			Migrated: func(ctx context.Context) bool { return services.Postgres.Check(ctx) && migrated(ctx, dsn) },
		}}),
		ReadHeaderTimeout: 10 * time.Second,
	}
	served := make(chan error, 1)
	go func() { served <- srv.Serve(ln) }()
	logger.Info("node serving", "listen", cfg.Listen)
	select {
	case <-ctx.Done():
	case err := <-served:
		return err
	}
	shutdown, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdown); err != nil && !errors.Is(err, http.ErrServerClosed) {
		logger.Warn("the API did not stop cleanly", "error", err)
	}
	logger.Info("node stopping")
	return nil
}

// migrated reports whether the database has every migration of this build.
func migrated(ctx context.Context, dsn string) bool {
	ms, err := store.Migrations()
	if err != nil || len(ms) == 0 {
		return false
	}
	conn, err := pgx.Connect(ctx, dsn)
	if err != nil {
		return false
	}
	defer func() { _ = conn.Close(context.WithoutCancel(ctx)) }()
	v, err := store.Version(ctx, conn)
	return err == nil && v >= ms[len(ms)-1].Version
}

func describe(st supervisor.Status) string {
	if st.Error != nil {
		return string(st.Error.Code)
	}
	return string(st.Phase)
}
