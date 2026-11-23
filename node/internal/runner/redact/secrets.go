package redact

import (
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"unicode/utf8"
)

// Redacted is what a secret value is replaced with in logs and events.
const Redacted = "[redacted]"

// minSecretLength is the shortest value treated as a secret: redacting a shorter one would
// mangle normal text.
const minSecretLength = 8

// Redactor removes known secret values (the provider keys injected into a run) from text before
// it is written to a log or sent as an event (docs/14 §2: "log redaction of known secret
// values"). It is safe for concurrent use.
type Redactor struct {
	replacer *strings.Replacer // nil when there is no secret to hide
}

// NewRedactor hides each of secrets. Values shorter than eight characters are ignored, and a
// secret that contains another is replaced whole.
func NewRedactor(secrets []string) *Redactor {
	var kept []string
	for _, secret := range secrets {
		if utf8.RuneCountInString(secret) >= minSecretLength && !slices.Contains(kept, secret) {
			kept = append(kept, secret)
		}
	}
	if len(kept) == 0 {
		return &Redactor{}
	}
	// The replacer tries its pairs in order at each position, so the longest comes first. It
	// reads the text once: a replacement is never searched again for another secret.
	slices.SortStableFunc(kept, func(a, b string) int { return len(b) - len(a) })
	pairs := make([]string, 0, 2*len(kept))
	for _, secret := range kept {
		pairs = append(pairs, secret, Redacted)
	}
	return &Redactor{replacer: strings.NewReplacer(pairs...)}
}

// Text is value without any secret.
func (r *Redactor) Text(value string) string {
	if r.replacer == nil {
		return value
	}
	return r.replacer.Replace(value)
}

// Value is a JSON-like value (strings, []any, map[string]any) with every string inside it
// redacted. The slices and maps are changed in place.
func (r *Redactor) Value(value any) any { return Value(value, r.Text) }

// Value is a JSON-like value (strings, []any, map[string]any) with every string inside it passed
// through redact. The slices and maps are changed in place.
func Value(value any, redact func(string) string) any {
	switch v := value.(type) {
	case string:
		return redact(v)
	case []any:
		for i, item := range v {
			v[i] = Value(item, redact)
		}
	case map[string]any:
		for key, item := range v {
			v[key] = Value(item, redact)
		}
	}
	return value
}

// SecretRegistry holds every secret value this runner process has injected into a run. Anything
// that leaves the process, which is the messages to the server and the runner's own log, is
// scrubbed against it. The zero value is an empty registry. It is safe for concurrent use; Text is
// the redact function the connection and the log take.
type SecretRegistry struct {
	mu       sync.Mutex
	values   []string
	redactor atomic.Pointer[Redactor]
}

// Add makes value one of the secrets to hide. Adding it again changes nothing.
func (r *SecretRegistry) Add(value string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if slices.Contains(r.values, value) {
		return
	}
	r.values = append(r.values, value)
	r.redactor.Store(NewRedactor(r.values))
}

// Text is value without any secret added so far.
func (r *SecretRegistry) Text(value string) string {
	if redactor := r.redactor.Load(); redactor != nil {
		return redactor.Text(value)
	}
	return value
}
