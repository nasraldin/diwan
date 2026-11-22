package auth

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"fmt"
	"regexp"
	"strconv"
	"unicode/utf8"

	"golang.org/x/crypto/argon2"
	"golang.org/x/text/unicode/norm"
)

// The argon2id parameters of apps/server/src/auth/password.ts: 64 MiB, 3 passes, 4 lanes.
const (
	argonMemoryKiB  = 65536
	argonPasses     = 3
	argonLanes      = 4
	argonSaltBytes  = 16
	argonTagBytes   = 32
	argonPHCVersion = 19
)

// Password length bounds, in Unicode code points after NFC.
const (
	MinPasswordLength = 12
	MaxPasswordLength = 1024
)

var phc = regexp.MustCompile(`^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$`)

func derive(password string, salt []byte) []byte {
	return argon2.IDKey([]byte(norm.NFC.String(password)), salt, argonPasses, argonMemoryKiB, argonLanes, argonTagBytes)
}

// HashPassword hashes the NFC form of the password as an argon2id PHC string, byte for byte the
// format the TypeScript server writes.
func HashPassword(password string) string {
	salt := make([]byte, argonSaltBytes)
	_, _ = rand.Read(salt)
	enc := base64.RawStdEncoding
	return fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s", argonPHCVersion, argonMemoryKiB, argonPasses, argonLanes,
		enc.EncodeToString(salt), enc.EncodeToString(derive(password, salt)))
}

// VerifyPassword recomputes the hash with the stored parameters; false for a wrong password, a
// malformed string, or parameters other than the ones this node writes.
func VerifyPassword(password, stored string) bool {
	m := phc.FindStringSubmatch(stored)
	if m == nil || m[1] != strconv.Itoa(argonMemoryKiB) || m[2] != strconv.Itoa(argonPasses) || m[3] != strconv.Itoa(argonLanes) {
		return false
	}
	salt, err := base64.RawStdEncoding.DecodeString(m[4])
	if err != nil || len(salt) != argonSaltBytes {
		return false
	}
	want, err := base64.RawStdEncoding.DecodeString(m[5])
	if err != nil || len(want) != argonTagBytes {
		return false
	}
	return subtle.ConstantTimeCompare(derive(password, salt), want) == 1
}

// PasswordCheck is why a password is refused, or PasswordOK.
type PasswordCheck string

// The outcomes of CheckPassword, as the TypeScript server names them.
const (
	PasswordOK       PasswordCheck = "ok"
	PasswordTooShort PasswordCheck = "too_short"
	PasswordTooLong  PasswordCheck = "too_long"
	PasswordBreached PasswordCheck = "breached"
)

// CheckPassword counts code points after NFC, then looks the password up in the breached list.
func CheckPassword(password string) PasswordCheck {
	normalised := norm.NFC.String(password)
	switch n := utf8.RuneCountInString(normalised); {
	case n < MinPasswordLength:
		return PasswordTooShort
	case n > MaxPasswordLength:
		return PasswordTooLong
	}
	if IsBreached(normalised) {
		return PasswordBreached
	}
	return PasswordOK
}
