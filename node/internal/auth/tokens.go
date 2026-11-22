package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
)

// TokenKind is what a token is for; its prefix says so.
type TokenKind string

// The token kinds, as apps/server/src/auth/tokens.ts names them.
const (
	AccessToken     TokenKind = "dwa_"
	RefreshToken    TokenKind = "dwr_"
	DeviceToken     TokenKind = "dwd_"
	EnrollmentToken TokenKind = "dwe_"
	// InvitationToken is new in the Go node: the one-time token an invited person accepts with.
	InvitationToken TokenKind = "dwi_"
)

// NewToken is 32 random bytes as base64url with the kind's prefix: 47 characters in all.
func NewToken(kind TokenKind) string {
	b := make([]byte, 32)
	_, _ = rand.Read(b) // crypto/rand.Read never fails (Go 1.24+)
	return string(kind) + base64.RawURLEncoding.EncodeToString(b)
}

// HashToken is how tokens are stored: the SHA-256 of the token, in lowercase hex.
func HashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}
