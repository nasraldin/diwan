package redact

import (
	"bytes"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"testing"
)

const leaked = "sk-ant-api03-logged-key-value"

func scrubbed(text string) string { return strings.ReplaceAll(text, leaked, "[redacted]") }

func logTo(buffer *bytes.Buffer) *slog.Logger {
	return Logger(slog.New(slog.NewJSONHandler(buffer, &slog.HandlerOptions{Level: slog.LevelDebug})), scrubbed)
}

type credentials struct{ Key string }

func TestNoSecretReachesTheLogInAnyForm(t *testing.T) {
	var buffer bytes.Buffer
	log := logTo(&buffer)

	log.Info("message with "+leaked, "field", "value "+leaked)
	log.Error("failed", "err", errors.New("provider said no to "+leaked))
	log.Error("wrapped", "err", fmt.Errorf("outer: %w", errors.New("inner "+leaked)))
	log.Warn("grouped", slog.Group("outer", slog.String("inner", leaked), slog.Group("deeper", "key", leaked)))
	log.Debug("structured", "value", credentials{Key: leaked}, "list", []string{leaked})
	log.With("bound", leaked).WithGroup("g").Info("child", "again", leaked)
	log.With(slog.Group("bound", "key", leaked)).Info("child group")

	if got := buffer.String(); strings.Contains(got, leaked) {
		t.Fatalf("the log holds the leaked:\n%s", got)
	}
	for _, want := range []string{"message with [redacted]", "provider said no to [redacted]", "inner [redacted]"} {
		if !strings.Contains(buffer.String(), want) {
			t.Errorf("the log lacks %q:\n%s", want, buffer.String())
		}
	}
}

func TestValuesThatAreNotTextPassUnchanged(t *testing.T) {
	var buffer bytes.Buffer
	logTo(&buffer).Info("counts", "n", 42, "ok", true, "ratio", 0.5)
	for _, want := range []string{`"n":42`, `"ok":true`, `"ratio":0.5`} {
		if !strings.Contains(buffer.String(), want) {
			t.Errorf("the log lacks %s: %s", want, buffer.String())
		}
	}
}

func TestLevelsStillFilter(t *testing.T) {
	var buffer bytes.Buffer
	log := Logger(slog.New(slog.NewJSONHandler(&buffer, &slog.HandlerOptions{Level: slog.LevelWarn})), scrubbed)
	log.Info("hidden")
	if buffer.Len() != 0 {
		t.Errorf("an info line was written at the warn level: %s", buffer.String())
	}
}

func TestWithoutARedactFunctionTheHandlerIsUnchanged(t *testing.T) {
	inner := slog.NewJSONHandler(&bytes.Buffer{}, nil)
	if NewHandler(inner, nil) != slog.Handler(inner) {
		t.Error("a nil redact function wrapped the handler")
	}
}
