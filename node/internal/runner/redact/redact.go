// Package redact keeps secret values out of the runner's log. The caller supplies the function
// that removes them (the registry of provider keys injected into runs); this package applies it
// to every message, attribute and error the log is given, so no call site can bypass it
// (docs/14 §2, R11).
package redact

import (
	"context"
	"fmt"
	"log/slog"
)

// Handler is an slog.Handler that passes everything through redact before the inner handler
// sees it.
type Handler struct {
	inner  slog.Handler
	redact func(string) string
}

// NewHandler wraps inner. With a nil redact it returns inner unchanged.
func NewHandler(inner slog.Handler, redact func(string) string) slog.Handler {
	if redact == nil {
		return inner
	}
	return &Handler{inner: inner, redact: redact}
}

// Logger is l with every record scrubbed through redact, children included.
func Logger(l *slog.Logger, redact func(string) string) *slog.Logger {
	return slog.New(NewHandler(l.Handler(), redact))
}

// Enabled reports whether the inner handler logs at level.
func (h *Handler) Enabled(ctx context.Context, level slog.Level) bool {
	return h.inner.Enabled(ctx, level)
}

// Handle logs a scrubbed copy of the record.
func (h *Handler) Handle(ctx context.Context, record slog.Record) error {
	clean := slog.NewRecord(record.Time, record.Level, h.redact(record.Message), record.PC)
	record.Attrs(func(a slog.Attr) bool {
		clean.AddAttrs(h.scrub(a))
		return true
	})
	return h.inner.Handle(ctx, clean)
}

// WithAttrs returns a handler whose attributes are scrubbed too.
func (h *Handler) WithAttrs(attrs []slog.Attr) slog.Handler {
	clean := make([]slog.Attr, len(attrs))
	for i, a := range attrs {
		clean[i] = h.scrub(a)
	}
	return &Handler{inner: h.inner.WithAttrs(clean), redact: h.redact}
}

// WithGroup returns a handler that opens the group.
func (h *Handler) WithGroup(name string) slog.Handler {
	return &Handler{inner: h.inner.WithGroup(name), redact: h.redact}
}

// scrub returns a with every string inside it redacted. An error becomes its redacted text, and any
// other structured value its redacted text form, because its fields could hold a secret too.
func (h *Handler) scrub(a slog.Attr) slog.Attr {
	v := a.Value.Resolve()
	switch v.Kind() {
	case slog.KindString:
		return slog.String(a.Key, h.redact(v.String()))
	case slog.KindGroup:
		group := v.Group()
		clean := make([]any, len(group))
		for i, member := range group {
			clean[i] = h.scrub(member)
		}
		return slog.Group(a.Key, clean...)
	case slog.KindAny:
		if err, ok := v.Any().(error); ok {
			return slog.String(a.Key, h.redact(err.Error()))
		}
		return slog.String(a.Key, h.redact(fmt.Sprintf("%+v", v.Any())))
	default:
		return slog.Attr{Key: a.Key, Value: v}
	}
}
