package auth

import (
	"crypto/hkdf"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"strings"
)

// Recovery codes as apps/server/src/auth/recovery-codes.ts makes them: ten distinct codes of
// ten Crockford base32 characters (50 bits), shown as XXXXX-XXXXX.
const (
	recoveryAlphabet  = "0123456789ABCDEFGHJKMNPQRSTVWXYZ" // Crockford: no I, L, O or U
	RecoveryCodeCount = 10
	recoveryCodeChars = 10
)

// recoveryKeyInfo is the HKDF info the TypeScript server derived the recovery-code key with;
// changing it would make every stored code unusable, so it is kept as it is.
const recoveryKeyInfo = "diwan:recovery-code"

func newRecoveryCode() string {
	b := make([]byte, recoveryCodeChars)
	_, _ = rand.Read(b)
	chars := make([]byte, recoveryCodeChars)
	for i, v := range b {
		chars[i] = recoveryAlphabet[v&31]
	}
	return string(chars[:5]) + "-" + string(chars[5:])
}

// NewRecoveryCodes is ten distinct codes.
func NewRecoveryCodes() []string {
	seen := map[string]bool{}
	codes := make([]string, 0, RecoveryCodeCount)
	for len(codes) < RecoveryCodeCount {
		if c := newRecoveryCode(); !seen[c] {
			seen[c] = true
			codes = append(codes, c)
		}
	}
	return codes
}

// NormaliseRecoveryCode accepts any case, spaces and hyphens; O reads as 0 and I or L as 1. It
// returns the code as XXXXX-XXXXX, or false when it is not one.
func NormaliseRecoveryCode(input string) (string, bool) {
	r := strings.NewReplacer(" ", "", "\t", "", "\n", "", "\r", "", "-", "", "O", "0", "I", "1", "L", "1")
	chars := r.Replace(strings.ToUpper(input))
	if len(chars) != recoveryCodeChars || strings.Trim(chars, recoveryAlphabet) != "" {
		return "", false
	}
	return chars[:5] + "-" + chars[5:], true
}

// RecoveryCodeKey is the key recovery codes are hashed under: HKDF-SHA256 of the node's secret
// key, no salt, info `diwan:recovery-code`, 32 bytes (docs/14 §3).
func RecoveryCodeKey(secretKey []byte) ([]byte, error) {
	return hkdf.Key(sha256.New, secretKey, nil, recoveryKeyInfo, 32)
}

// HashRecoveryCode is HMAC-SHA256 of a normalised code under RecoveryCodeKey, as hex: keyed, so
// the stored hashes of 50-bit codes cannot be searched without the node's secret key.
func HashRecoveryCode(normalised string, key []byte) string {
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte(normalised))
	return hex.EncodeToString(mac.Sum(nil))
}
