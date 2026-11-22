// Command temporald is Temporal as a separate program, for the comparison with the embedded
// node: the same server code and configuration, against the node's PostgreSQL.
package main

import (
	"context"
	"flag"
	"log/slog"
	"os"
	"os/signal"

	"spikes/node-temporal/internal/engine"
	"spikes/node-temporal/internal/node"
)

func main() {
	data := flag.String("data", "", "the node's data folder")
	flag.Parse()
	logger := slog.New(slog.NewJSONHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelInfo}))
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()
	if err := node.RunTemporald(ctx, *data, logger, engine.Start); err != nil {
		logger.Error("temporald failed", "error", err)
		os.Exit(1)
	}
}
