package redact

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"reflect"
	"strings"
	"sync"
	"testing"
)

const leaked = "provider-token-logged-0002"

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

// redact.test.ts "Redactor".
func TestRedactor(t *testing.T) {
	// Built in pieces so the credential scan of the repository does not take a test value for a real key.
	key := "sk-" + "ant-" + "api03-very-secret-value"

	t.Run("removes secret values from text and from every string in a payload", func(t *testing.T) {
		redactor := NewRedactor([]string{key})
		if got, want := redactor.Text("using "+key+" now"), "using "+Redacted+" now"; got != want {
			t.Errorf("text: got %q, want %q", got, want)
		}
		payload := map[string]any{
			"type":    "command",
			"payload": map[string]any{"command": `curl -H "x-api-key: ` + key + `"`, "exitCode": json.Number("0"), "args": []any{key, 1.5, nil, true}},
		}
		got := redactor.Value(payload)
		want := map[string]any{
			"type":    "command",
			"payload": map[string]any{"command": `curl -H "x-api-key: ` + Redacted + `"`, "exitCode": json.Number("0"), "args": []any{Redacted, 1.5, nil, true}},
		}
		if !reflect.DeepEqual(got, want) {
			t.Errorf("value: got %v, want %v", got, want)
		}
	})

	t.Run("replaces a longer secret before one it contains, and ignores short values", func(t *testing.T) {
		redactor := NewRedactor([]string{"abcdefgh", "abcdefgh-ijkl", "abc"})
		if got, want := redactor.Text("abcdefgh-ijkl abcdefgh abc"), Redacted+" "+Redacted+" abc"; got != want {
			t.Errorf("got %q, want %q", got, want)
		}
	})

	t.Run("counts characters, not bytes, and never searches its own replacement", func(t *testing.T) {
		// Seven letters of two bytes each is not a secret; "redacted" is one, and the marker
		// it is replaced with must not be altered by it.
		if got := NewRedactor([]string{"ملفاتهم"}).Text("ملفاتهم"); got != "ملفاتهم" {
			t.Errorf("a short Arabic value was redacted: %q", got)
		}
		if got, want := NewRedactor([]string{"redacted", "other-secret"}).Text("other-secret and redacted"), Redacted+" and "+Redacted; got != want {
			t.Errorf("got %q, want %q", got, want)
		}
	})

	t.Run("hides nothing when it holds no secret", func(t *testing.T) {
		if got := NewRedactor(nil).Text("plain text"); got != "plain text" {
			t.Errorf("got %q", got)
		}
	})
}

func TestSecretRegistry(t *testing.T) {
	var registry SecretRegistry
	if got := registry.Text("nothing added: provider-token-0001"); got != "nothing added: provider-token-0001" {
		t.Fatalf("an empty registry changed the text: %q", got)
	}
	registry.Add("provider-token-0001")
	registry.Add("provider-token-0001")
	registry.Add("short")
	registry.Add("provider-token-0001-and-more")
	if got, want := registry.Text("a provider-token-0001 b provider-token-0001-and-more short"), "a "+Redacted+" b "+Redacted+" short"; got != want {
		t.Fatalf("got %q, want %q", got, want)
	}
	// A secret added while others read: every read sees a whole redactor, and the race detector
	// sees no unsynchronised access.
	var wg sync.WaitGroup
	for i := range 8 {
		wg.Add(2)
		go func() {
			defer wg.Done()
			registry.Add(fmt.Sprintf("concurrent-secret-%d", i))
		}()
		go func() {
			defer wg.Done()
			_ = registry.Text("concurrent-secret-0 provider-token-0001")
		}()
	}
	wg.Wait()
	for i := range 8 {
		if got := registry.Text(fmt.Sprintf("concurrent-secret-%d", i)); got != Redacted {
			t.Errorf("secret %d was not added: %q", i, got)
		}
	}
}

func TestTheRegistryRedactsTheLog(t *testing.T) {
	var registry SecretRegistry
	registry.Add(leaked)
	var buffer bytes.Buffer
	log := Logger(slog.New(slog.NewJSONHandler(&buffer, nil)), registry.Text)
	log.Info("started with "+leaked, "err", errors.New("failed "+leaked))
	if strings.Contains(buffer.String(), leaked) {
		t.Fatalf("the log holds the secret: %s", buffer.String())
	}
}
