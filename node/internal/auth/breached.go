package auth

import (
	"crypto/sha256"
	_ "embed"
	"encoding/hex"
	"strings"
	"sync"

	"golang.org/x/text/unicode/norm"
)

// breachedList is apps/server/data/breached-passwords.sha256.txt, the same file (a test keeps
// the copies equal while the TypeScript server exists): uppercase SHA-256 of the NCSC list's
// passwords of 12 code points or more. The check is local; nothing is sent anywhere.
//
//go:embed data/breached-passwords.sha256.txt
var breachedList string

var breached = sync.OnceValue(func() map[string]struct{} {
	set := map[string]struct{}{}
	for line := range strings.Lines(breachedList) {
		line = strings.TrimSpace(line)
		if line != "" && !strings.HasPrefix(line, "#") {
			set[line] = struct{}{}
		}
	}
	return set
})

// IsBreached is true when the NFC form of the password is on the bundled breached list.
func IsBreached(password string) bool {
	sum := sha256.Sum256([]byte(norm.NFC.String(password)))
	_, ok := breached()[strings.ToUpper(hex.EncodeToString(sum[:]))]
	return ok
}
