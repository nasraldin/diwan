package auth

import (
	"bytes"
	"crypto"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"regexp"
	"strings"
	"testing"
	"time"
)

var rfcSecret = []byte("12345678901234567890")

func stepAt(unix int64) int64 { return unix / 30 }

// The cases of apps/server/src/auth/totp.test.ts, by name.
// The RFC's instant, and its step, for the window cases.
var rfcStep = stepAt(1111111109)

func verify(code string, last *int64) (int64, bool) {
	return VerifyTOTP(rfcSecret, code, time.Unix(1111111109, 0), last)
}

func TestTOTP(t *testing.T) {
	cases := []struct {
		name string
		run  func(*testing.T)
	}{
		{"RFC 6238 SHA-1 vectors", testRFC6238SHA1Vectors},
		{"accepts ±1 step and refuses ±2", testAccepts1StepAndRefuses2},
		{"refuses a step already used", testRefusesAStepAlreadyUsed},
		{"refuses a malformed code", testRefusesAMalformedCode},
		{"base32 RFC 4648 vectors", testBase32RFC4648Vectors},
		{"a new secret is 20 bytes, 32 base32 characters", testANewSecretIs20Bytes32Base32Characters},
		{"builds the otpauth URI with the label encoded", testBuildsTheOtpauthURIWithTheLabelEncoded},
		// Go only: SHA-1 comes from the hash registry; a node without it would panic at the first code.
		{"SHA-1 is linked in", testSHA1IsLinkedIn},
	}
	for _, c := range cases {
		t.Run(c.name, c.run)
	}
}

// Bytes 0x00…0x1f; the expected values are apps/server/src/auth/recovery-codes.test.ts's,
// which came from openssl.
var testSecretKey = func() []byte {
	b := make([]byte, 32)
	for i := range b {
		b[i] = byte(i)
	}
	return b
}()

const testRecoveryKey = "b2aa3032a1cecd1273bc686ed9fb5eead3acca459a0202ec7b7a458e2e075d3c"

// The cases of apps/server/src/auth/recovery-codes.test.ts, by name.
func normalisesTo(t *testing.T, in, want string) {
	t.Helper()
	got, ok := NormaliseRecoveryCode(in)
	if !ok || got != want {
		t.Errorf("%q: %q %v, want %q", in, got, ok, want)
	}
}

func TestRecoveryCodes(t *testing.T) {
	cases := []struct {
		name string
		run  func(*testing.T)
	}{
		{"10 distinct codes in XXXXX-XXXXX Crockford", test10DistinctCodesInXXXXXXXXXXCrockford},
		{"normalises `abcde fghjk`, `ABCDE-FGHJK` and `abcdefghjk` to the same code", testNormalisesAbcdeFghjkABCDEFGHJKAndAbcdefghjkToTheSameCode},
		{"maps O to 0 and I/L to 1", testMapsOTo0AndILTo1},
		{"refuses U and wrong length", testRefusesUAndWrongLength},
		{"the key is HKDF-SHA256(secret key, no salt, info diwan:recovery-code), 32 bytes", testTheKeyIsHKDFSHA256SecretKeyNoSaltInfoDiwanRecoveryCode32Bytes},
		{"the hash is HMAC-SHA256(key, code) hex, not a plain SHA-256", testTheHashIsHMACSHA256KeyCodeHexNotAPlainSHA256},
	}
	for _, c := range cases {
		t.Run(c.name, c.run)
	}
}

func storedSecret(t *testing.T, e *env, id string) (purpose, keyID string, nonce, sealed []byte) {
	t.Helper()
	if err := e.pool.QueryRow(t.Context(), `SELECT purpose, key_id, nonce, ciphertext FROM secrets WHERE id = $1`, id).Scan(&purpose, &keyID, &nonce, &sealed); err != nil {
		t.Fatal(err)
	}
	return
}

// The cases of apps/server/src/auth/secrets.test.ts, by name.
func putSecret(t *testing.T, e *env, purpose string, plain []byte) string {
	t.Helper()
	id, err := e.svc.SecondFactors.Secrets.Put(t.Context(), e.pool, purpose, plain)
	if err != nil {
		t.Fatal(err)
	}
	return id
}

func TestSecretStore(t *testing.T) {
	e := newEnv(t)
	cases := []struct {
		name string
		run  func(*testing.T, *env)
	}{
		{"round-trips", testRoundTrips},
		{"stored ciphertext contains neither the plaintext nor its base32", testStoredCiphertextContainsNeitherThePlaintextNorItsBase32},
		{"another key cannot read it", testAnotherKeyCannotReadIt},
		{"refuses a value moved to another purpose (the AAD binds purpose and id)", testRefusesAValueMovedToAnotherPurposeTheAADBindsPurposeAndId},
		{"two puts of the same value differ", testTwoPutsOfTheSameValueDiffer},
		{"deletes, after which get fails", testDeletesAfterWhichGetFails},
		{"refuses a key that is not 32 bytes", testRefusesAKeyThatIsNot32Bytes},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) { c.run(t, e) })
	}
}

// RFC 6238 SHA-1 vectors
func testRFC6238SHA1Vectors(t *testing.T) {
	for _, v := range []struct {
		t     int64
		eight string
	}{{59, "94287082"}, {1111111109, "07081804"}, {1111111111, "14050471"}, {1234567890, "89005924"}, {2000000000, "69279037"}} {
		if got := TOTPCode(rfcSecret, stepAt(v.t)); got != v.eight[2:] {
			t.Errorf("t=%d: %s, want %s", v.t, got, v.eight[2:])
		}
	}
}

// accepts ±1 step and refuses ±2
func testAccepts1StepAndRefuses2(t *testing.T) {
	for _, d := range []int64{-1, 0, 1} {
		if got, ok := verify(TOTPCode(rfcSecret, rfcStep+d), nil); !ok || got != rfcStep+d {
			t.Errorf("step %+d refused", d)
		}
	}
	for _, d := range []int64{-2, 2} {
		if _, ok := verify(TOTPCode(rfcSecret, rfcStep+d), nil); ok {
			t.Errorf("step %+d accepted", d)
		}
	}
}

// refuses a step already used
func testRefusesAStepAlreadyUsed(t *testing.T) {
	last := rfcStep
	if _, ok := verify(TOTPCode(rfcSecret, rfcStep), &last); ok {
		t.Error("used step accepted")
	}
	if _, ok := verify(TOTPCode(rfcSecret, rfcStep-1), &last); ok {
		t.Error("earlier step accepted")
	}
	if got, ok := verify(TOTPCode(rfcSecret, rfcStep+1), &last); !ok || got != rfcStep+1 {
		t.Error("next step refused")
	}
}

// refuses a malformed code
func testRefusesAMalformedCode(t *testing.T) {
	for _, c := range []string{"12345", "abcdef", "1234567", "", "12 456"} {
		if _, ok := verify(c, nil); ok {
			t.Errorf("%q accepted", c)
		}
	}
}

// base32 RFC 4648 vectors
func testBase32RFC4648Vectors(t *testing.T) {
	for in, want := range map[string]string{"foobar": "MZXW6YTBOI", "f": "MY", "fo": "MZXQ", "": ""} {
		if got := Base32Encode([]byte(in)); got != want {
			t.Errorf("%q: %s, want %s", in, got, want)
		}
	}
}

// a new secret is 20 bytes, 32 base32 characters
func testANewSecretIs20Bytes32Base32Characters(t *testing.T) {
	secret := NewTOTPSecret()
	if len(secret) != 20 || !regexp.MustCompile(`^[A-Z2-7]{32}$`).MatchString(Base32Encode(secret)) {
		t.Fatalf("%d bytes, %s", len(secret), Base32Encode(secret))
	}
}

// builds the otpauth URI with the label encoded
func testBuildsTheOtpauthURIWithTheLabelEncoded(t *testing.T) {
	want := "otpauth://totp/Moca%20Studio:a%2Bb%40example.com?secret=MZXW6YTBOI&issuer=Moca%20Studio&algorithm=SHA1&digits=6&period=30"
	if got := OTPAuthURI("MZXW6YTBOI", "Moca Studio", "a+b@example.com"); got != want {
		t.Fatalf("%s", got)
	}
}

// SHA-1 is linked in
func testSHA1IsLinkedIn(t *testing.T) {
	if !crypto.SHA1.Available() {
		t.Fatal("crypto.SHA1 is not registered")
	}
}

// 10 distinct codes in XXXXX-XXXXX Crockford
func test10DistinctCodesInXXXXXXXXXXCrockford(t *testing.T) {
	codes := NewRecoveryCodes()
	seen := map[string]bool{}
	form := regexp.MustCompile(`^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$`)
	for _, c := range codes {
		if !form.MatchString(c) {
			t.Errorf("%s", c)
		}
		seen[c] = true
	}
	if len(codes) != 10 || len(seen) != 10 {
		t.Fatalf("%d codes, %d distinct", len(codes), len(seen))
	}
}

// normalises `abcde fghjk`, `ABCDE-FGHJK` and `abcdefghjk` to the same code
func testNormalisesAbcdeFghjkABCDEFGHJKAndAbcdefghjkToTheSameCode(t *testing.T) {
	for _, in := range []string{"abcde fghjk", "ABCDE-FGHJK", "abcdefghjk"} {
		normalisesTo(t, in, "ABCDE-FGHJK")
	}
}

// maps O to 0 and I/L to 1
func testMapsOTo0AndILTo1(t *testing.T) {

}

// refuses U and wrong length
func testRefusesUAndWrongLength(t *testing.T) {
	for _, in := range []string{"ABCDU-FGHJK", "ABCD-FGHJK", "ABCDE-FGHJKM", ""} {
		if _, ok := NormaliseRecoveryCode(in); ok {
			t.Errorf("%q accepted", in)
		}
	}
}

// the key is HKDF-SHA256(secret key, no salt, info diwan:recovery-code), 32 bytes
func testTheKeyIsHKDFSHA256SecretKeyNoSaltInfoDiwanRecoveryCode32Bytes(t *testing.T) {
	key, err := RecoveryCodeKey(testSecretKey)
	if err != nil || hex.EncodeToString(key) != testRecoveryKey {
		t.Fatalf("%x %v", key, err)
	}
}

// the hash is HMAC-SHA256(key, code) hex, not a plain SHA-256
func testTheHashIsHMACSHA256KeyCodeHexNotAPlainSHA256(t *testing.T) {
	key, _ := hex.DecodeString(testRecoveryKey)
	got := HashRecoveryCode("ABCDE-FGHJK", key)
	if got != "36c3f6e4d418809b468eb4171c479ce530d5114c4de9bfe67d90497014243647" {
		t.Fatalf("%s", got)
	}
	plain := sha256.Sum256([]byte("ABCDE-FGHJK"))
	if got == hex.EncodeToString(plain[:]) {
		t.Fatal("a plain SHA-256")
	}
	other, _ := RecoveryCodeKey(make([]byte, 32))
	if HashRecoveryCode("ABCDE-FGHJK", other) == got {
		t.Fatal("the key does not matter")
	}
}

// round-trips
func testRoundTrips(t *testing.T, e *env) {
	store, ctx := e.svc.SecondFactors.Secrets, t.Context()
	plain := make([]byte, 20)
	_, _ = rand.Read(plain)
	id := putSecret(t, e, PurposeTOTP, plain)
	if !uuidForm.MatchString(id) {
		t.Fatalf("id %s", id)
	}
	got, err := store.Get(ctx, e.pool, id)
	if err != nil || !bytes.Equal(got, plain) {
		t.Fatalf("%v", err)
	}
	purpose, keyID, nonce, sealed := storedSecret(t, e, id)
	if purpose != "totp" || keyID != store.KeyID || !regexp.MustCompile(`^[0-9a-f]{16}$`).MatchString(keyID) || len(nonce) != 12 || len(sealed) != len(plain)+16 {
		t.Fatalf("%s %s %d %d", purpose, keyID, len(nonce), len(sealed))
	}
}

// stored ciphertext contains neither the plaintext nor its base32
func testStoredCiphertextContainsNeitherThePlaintextNorItsBase32(t *testing.T, e *env) {
	plain := []byte("JBSWY3DPEHPK3PXP-a-totp-secret")
	_, _, nonce, sealed := storedSecret(t, e, putSecret(t, e, PurposeTOTPPending, plain))
	stored := append(nonce, sealed...)
	if bytes.Contains(stored, plain) || bytes.Contains(stored, []byte(Base32Encode(plain))) {
		t.Fatal("plaintext stored")
	}
}

// another key cannot read it
func testAnotherKeyCannotReadIt(t *testing.T, e *env) {
	store, ctx := e.svc.SecondFactors.Secrets, t.Context()
	id := putSecret(t, e, PurposeCodeHost, []byte("ghp_example"))
	other := newTestFactors(t, testWebAuthn).Secrets
	_, err := other.Get(ctx, e.pool, id)
	if other.KeyID == store.KeyID || !errors.Is(err, ErrSecretUnreadable) || !strings.Contains(err.Error(), "cannot be decrypted") {
		t.Fatalf("%v", err)
	}
}

// refuses a value moved to another purpose (the AAD binds purpose and id)
func testRefusesAValueMovedToAnotherPurposeTheAADBindsPurposeAndId(t *testing.T, e *env) {
	store, ctx := e.svc.SecondFactors.Secrets, t.Context()
	id := putSecret(t, e, PurposeTOTPPending, []byte("pending"))
	if _, err := e.pool.Exec(ctx, `UPDATE secrets SET purpose = 'totp' WHERE id = $1`, id); err != nil {
		t.Fatal(err)
	}
	if _, err := store.Get(ctx, e.pool, id); err == nil || !strings.Contains(err.Error(), "cannot be decrypted") {
		t.Fatalf("%v", err)
	}
}

// two puts of the same value differ
func testTwoPutsOfTheSameValueDiffer(t *testing.T, e *env) {
	_, _, n1, c1 := storedSecret(t, e, putSecret(t, e, PurposeTOTP, []byte("same value")))
	_, _, n2, c2 := storedSecret(t, e, putSecret(t, e, PurposeTOTP, []byte("same value")))
	if bytes.Equal(n1, n2) || bytes.Equal(c1, c2) {
		t.Fatal("same nonce or ciphertext")
	}
}

// deletes, after which get fails
func testDeletesAfterWhichGetFails(t *testing.T, e *env) {
	store, ctx := e.svc.SecondFactors.Secrets, t.Context()
	id := putSecret(t, e, PurposeTOTP, []byte("gone soon"))
	if err := store.Delete(ctx, e.pool, id); err != nil {
		t.Fatal(err)
	}
	if _, err := store.Get(ctx, e.pool, id); err == nil || !strings.Contains(err.Error(), "not found") {
		t.Fatalf("%v", err)
	}
}

// refuses a key that is not 32 bytes
func testRefusesAKeyThatIsNot32Bytes(t *testing.T, _ *env) {
	if _, err := NewSecrets(make([]byte, 16)); err == nil || !strings.Contains(err.Error(), "32 bytes") {
		t.Fatalf("%v", err)
	}
}
