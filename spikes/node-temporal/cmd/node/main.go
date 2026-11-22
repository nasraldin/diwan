// Command node is the spike's node with the Temporal server built in: PostgreSQL, Temporal in
// this process (or, with --mode external, the separate temporald program) and a workflow
// worker. Everything listens on 127.0.0.1.
package main

import (
	"context"
	"flag"
	"log/slog"
	"os"
	"os/signal"
	"path/filepath"

	"spikes/node-temporal/internal/engine"
	"spikes/node-temporal/internal/node"
)

func main() {
	var cfg node.Config
	flag.StringVar(&cfg.Data, "data", "", "the node's data folder")
	flag.StringVar(&cfg.Cache, "cache", "", "folder for downloaded archives (default: <data>/cache)")
	flag.StringVar(&cfg.Mode, "mode", "embedded", "embedded: Temporal in this process; external: the temporald program")
	flag.StringVar(&cfg.Temporald, "temporald", "", "path to temporald (external mode)")
	flag.Parse()
	logger := slog.New(slog.NewJSONHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelInfo}))
	if cfg.Data == "" {
		logger.Error("--data is required")
		os.Exit(2)
	}
	if cfg.Cache == "" {
		cfg.Cache = filepath.Join(cfg.Data, "cache")
	}
	if err := os.MkdirAll(cfg.Data, 0o700); err != nil {
		logger.Error("data folder", "error", err)
		os.Exit(1)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()
	if err := node.Run(ctx, cfg, logger, engine.Start); err != nil {
		logger.Error("node failed", "error", err)
		os.Exit(1)
	}
}
