package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"regexp"
	"strings"
	"sync"
	"time"
)

// SetupCodeTTL is how long a setup code is accepted after the node prints it.
const SetupCodeTTL = 60 * time.Minute

// Crockford base32: no I, L, O or U. 32 symbols, so `byte & 31` is uniform.
const setupAlphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

var setupCodeForm = regexp.MustCompile(`^[0-9A-HJKMNP-TV-Z]{12}$`)

func grouped(chars string) string { return chars[0:4] + "-" + chars[4:8] + "-" + chars[8:12] }

// NormaliseSetupCode accepts any case, spaces and hyphens; O reads as 0 and I or L as 1. It
// returns XXXX-XXXX-XXXX, or "" when the input cannot be a setup code.
func NormaliseSetupCode(input string) string {
	chars := strings.NewReplacer(" ", "", "\t", "", "\n", "", "\r", "", "-", "", "O", "0", "I", "1", "L", "1").
		Replace(strings.ToUpper(input))
	if !setupCodeForm.MatchString(chars) {
		return ""
	}
	return grouped(chars)
}

// SetupCode is the first-run setup code (docs/14): proof that whoever creates the first account
// from a client that is not local can read the node's output. One per start, made only while
// there is no account, valid for 60 minutes and once. Only its hash is kept, in memory.
type SetupCode struct {
	ExpiresAt time.Time
	hash      [32]byte
	mu        sync.Mutex
	used      bool
}

// NewSetupCode makes a code and hands it to show, once; the plain code is not kept.
func NewSetupCode(now time.Time, show func(code string, expiresAt time.Time)) *SetupCode {
	b := make([]byte, 12)
	_, _ = rand.Read(b)
	chars := make([]byte, 12)
	for i, v := range b {
		chars[i] = setupAlphabet[v&31]
	}
	code := grouped(string(chars))
	s := &SetupCode{ExpiresAt: now.Add(SetupCodeTTL), hash: sha256.Sum256([]byte(code))}
	if show != nil {
		show(code, s.ExpiresAt)
	}
	return s
}

// Active is true when the code is unused and not expired.
func (s *SetupCode) Active(now time.Time) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.activeLocked(now)
}

func (s *SetupCode) activeLocked(now time.Time) bool { return !s.used && now.Before(s.ExpiresAt) }

func (s *SetupCode) matchesLocked(input string, now time.Time) bool {
	if !s.activeLocked(now) {
		return false
	}
	normalised := NormaliseSetupCode(input)
	if normalised == "" {
		return false
	}
	sum := sha256.Sum256([]byte(normalised))
	return subtle.ConstantTimeCompare(sum[:], s.hash[:]) == 1
}

// Matches is true when the input is this code and it is still active; it is not used up.
func (s *SetupCode) Matches(input string, now time.Time) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.matchesLocked(input, now)
}

// Consume is Matches, and uses the code up when it matches.
func (s *SetupCode) Consume(input string, now time.Time) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.matchesLocked(input, now) {
		return false
	}
	s.used = true
	return true
}

// String keeps the hash out of any formatting.
func (s *SetupCode) String() string {
	return "SetupCode{expiresAt: " + s.ExpiresAt.UTC().Format(time.RFC3339Nano) + "}"
}

// MarshalJSON keeps the hash out of any serialisation, as the TypeScript toJSON does.
func (s *SetupCode) MarshalJSON() ([]byte, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	used := "false"
	if s.used {
		used = "true"
	}
	return []byte(`{"expiresAt":"` + s.ExpiresAt.UTC().Format("2006-01-02T15:04:05.000Z") + `","used":` + used + `}`), nil
}
