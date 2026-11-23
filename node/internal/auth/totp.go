package auth

import (
	"crypto"
	"crypto/hmac"
	"crypto/rand"
	"crypto/subtle"
	"encoding/binary"
	"fmt"
	"strings"
	"time"
)

// TOTP as apps/server/src/auth/totp.ts does it: RFC 6238, HMAC-SHA-1, 6 digits, 30-second steps.
const (
	totpPeriod    = 30 * time.Second
	totpDigits    = 6
	totpSecretLen = 20
	base32Chars   = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
)

// Base32Encode is RFC 4648 base32 without padding.
func Base32Encode(b []byte) string {
	var out strings.Builder
	bits, value := 0, 0
	for _, c := range b {
		value = value<<8 | int(c)
		bits += 8
		for bits >= 5 {
			out.WriteByte(base32Chars[(value>>(bits-5))&31])
			bits -= 5
		}
		value &= 1<<bits - 1
	}
	if bits > 0 {
		out.WriteByte(base32Chars[(value<<(5-bits))&31])
	}
	return out.String()
}

// NewTOTPSecret is 20 random bytes.
func NewTOTPSecret() []byte {
	b := make([]byte, totpSecretLen)
	_, _ = rand.Read(b)
	return b
}

// totpHash is SHA-1, which RFC 6238 and every authenticator app use for TOTP (HMAC-SHA-1 is not
// broken by SHA-1's collisions). It comes from the standard library's hash registry, where the
// TLS stack the node links registers it; a test checks it is there.
const totpHash = crypto.SHA1

// TOTPCode is the RFC 6238 code for a 30-second step (steps before 1970 do not occur).
func TOTPCode(secret []byte, step int64) string {
	var counter [8]byte
	if step > 0 {
		binary.BigEndian.PutUint64(counter[:], uint64(step))
	}
	mac := hmac.New(totpHash.New, secret)
	mac.Write(counter[:])
	sum := mac.Sum(nil)
	offset := sum[len(sum)-1] & 0x0f
	binaryCode := binary.BigEndian.Uint32(sum[offset:offset+4]) & 0x7fffffff
	return fmt.Sprintf("%0*d", totpDigits, binaryCode%1_000_000)
}

// totpStep is the 30-second step at t.
func totpStep(t time.Time) int64 { return t.Unix() / int64(totpPeriod/time.Second) }

// VerifyTOTP checks a code against the current step and one either side, in constant time. It
// returns the matched step, or false when nothing matches or the step is not after lastUsed.
func VerifyTOTP(secret []byte, code string, now time.Time, lastUsed *int64) (int64, bool) {
	if len(code) != totpDigits || strings.Trim(code, "0123456789") != "" {
		return 0, false
	}
	current := totpStep(now)
	for _, step := range []int64{current - 1, current, current + 1} {
		if lastUsed != nil && step <= *lastUsed {
			continue
		}
		if subtle.ConstantTimeCompare([]byte(TOTPCode(secret, step)), []byte(code)) == 1 {
			return step, true
		}
	}
	return 0, false
}

// OTPAuthURI is the otpauth:// URI an authenticator app reads, labelled `<issuer>:<address>`.
// The issuer is the product's name, which comes from the brand configuration (ADR-0022).
func OTPAuthURI(secretBase32, issuer, email string) string {
	label := strings.ReplaceAll(encodeURIComponent(issuer+":"+email), "%3A", ":")
	return fmt.Sprintf("otpauth://totp/%s?secret=%s&issuer=%s&algorithm=SHA1&digits=%d&period=%d",
		label, secretBase32, encodeURIComponent(issuer), totpDigits, int(totpPeriod/time.Second))
}

// encodeURIComponent escapes as JavaScript's encodeURIComponent does, which the TypeScript
// server used: everything but A–Z, a–z, 0–9 and - _ . ! ~ * ' ( ) is percent-encoded as UTF-8.
func encodeURIComponent(s string) string {
	var out strings.Builder
	for _, b := range []byte(s) {
		if b < 0x80 && (b >= 'a' && b <= 'z' || b >= 'A' && b <= 'Z' || b >= '0' && b <= '9' || strings.IndexByte("-_.!~*'()", b) >= 0) {
			out.WriteByte(b)
			continue
		}
		fmt.Fprintf(&out, "%%%02X", b)
	}
	return out.String()
}
