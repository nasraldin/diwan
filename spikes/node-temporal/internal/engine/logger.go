package engine

import (
	"log/slog"

	"go.temporal.io/server/common/log"
)

// newLogger is the server's logger: warnings and errors only, as JSON on stderr (the node's
// log file). The node's own lines go through slog.
func newLogger(_ *slog.Logger) log.Logger {
	return log.NewZapLogger(log.BuildZapLogger(log.Config{Level: "warn", Format: "json"}))
}
