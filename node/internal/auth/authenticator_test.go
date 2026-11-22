package auth

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"testing"

	"github.com/fxamacker/cbor/v2"
)

// credentialIDLength is the test passkey's credential id length, in bytes.
const credentialIDLength = 32

// The flags of authenticator data (WebAuthn §6.1).
const (
	flagUP = 0x01
	flagUV = 0x04
	flagAT = 0x40
)

// softwareAuthenticator is a passkey for tests, as apps/server/test/webauthn.ts makes one: one EC
// P-256 (ES256) credential, `none` attestation, user presence and verification set unless
// assertionFlags says otherwise. origin goes in clientDataJSON and rpID is hashed into the
// authenticator data; change either to test the node's checks. It reads the options as JSON,
// as a browser receives them.
type softwareAuthenticator struct {
	origin, rpID string
	counter      uint32
	credentialID []byte
	key          *ecdsa.PrivateKey
	// userHandle is what the registration options gave; returned in each assertion. Set it to
	// test the node's check, or to "" to leave it out.
	userHandle     string
	assertionFlags byte
}

func newSoftwareAuthenticator(t *testing.T, origin, rpID string) *softwareAuthenticator {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	id := make([]byte, credentialIDLength)
	_, _ = rand.Read(id)
	return &softwareAuthenticator{origin: origin, rpID: rpID, credentialID: id, key: key, assertionFlags: flagUP | flagUV}
}

func b64(b []byte) string { return base64.RawURLEncoding.EncodeToString(b) }

func (a *softwareAuthenticator) id() string { return b64(a.credentialID) }

// options reads the challenge (and user handle) of a ceremony's options as JSON.
func options(t *testing.T, o any) (challenge, userHandle string) {
	t.Helper()
	raw, err := json.Marshal(o)
	if err != nil {
		t.Fatal(err)
	}
	var v struct {
		Challenge string `json:"challenge"`
		User      struct {
			ID string `json:"id"`
		} `json:"user"`
	}
	if err := json.Unmarshal(raw, &v); err != nil {
		t.Fatal(err)
	}
	return v.Challenge, v.User.ID
}

func (a *softwareAuthenticator) clientData(t *testing.T, kind, challenge string) []byte {
	t.Helper()
	data, err := json.Marshal(map[string]any{"type": kind, "challenge": challenge, "origin": a.origin, "crossOrigin": false})
	if err != nil {
		t.Fatal(err)
	}
	return data
}

// authDataHead is rpIdHash ‖ flags ‖ signCount (big-endian).
func (a *softwareAuthenticator) authDataHead(flags byte) []byte {
	sum := sha256.Sum256([]byte(a.rpID))
	out := append(sum[:], flags)
	return binary.BigEndian.AppendUint32(out, a.counter)
}

// register is navigator.credentials.create() for these options.
func (a *softwareAuthenticator) register(t *testing.T, o any) []byte {
	t.Helper()
	challenge, handle := options(t, o)
	a.userHandle = handle
	point, err := a.key.PublicKey.Bytes() // 0x04 ‖ X ‖ Y
	if err != nil {
		t.Fatal(err)
	}
	x, y := point[1:33], point[33:65]
	// COSE_Key: kty EC2 (2), alg ES256 (-7), crv P-256 (1), x, y.
	coseKey, err := cbor.Marshal(map[int]any{1: 2, 3: -7, -1: 1, -2: x, -3: y})
	if err != nil {
		t.Fatal(err)
	}
	authData := a.authDataHead(flagUP | flagUV | flagAT)
	authData = append(authData, make([]byte, 16)...) // AAGUID: none
	authData = binary.BigEndian.AppendUint16(authData, credentialIDLength)
	authData = append(authData, a.credentialID...)
	authData = append(authData, coseKey...)
	attestation, err := cbor.Marshal(map[string]any{"fmt": "none", "attStmt": map[string]any{}, "authData": authData})
	if err != nil {
		t.Fatal(err)
	}
	return mustJSON(t, map[string]any{
		"id": a.id(), "rawId": a.id(), "type": "public-key", "authenticatorAttachment": "platform",
		"clientExtensionResults": map[string]any{},
		"response": map[string]any{
			"clientDataJSON":    b64(a.clientData(t, "webauthn.create", challenge)),
			"attestationObject": b64(attestation),
			"transports":        []string{"hybrid", "internal"},
		},
	})
}

// assert is navigator.credentials.get() for these options: it signs authData ‖ SHA-256(clientDataJSON).
func (a *softwareAuthenticator) assert(t *testing.T, o any) []byte {
	t.Helper()
	a.counter++
	challenge, _ := options(t, o)
	clientData := a.clientData(t, "webauthn.get", challenge)
	authData := a.authDataHead(a.assertionFlags)
	digest := sha256.Sum256(append(append([]byte{}, authData...), sha256Of(clientData)...))
	sig, err := ecdsa.SignASN1(rand.Reader, a.key, digest[:])
	if err != nil {
		t.Fatal(err)
	}
	response := map[string]any{"clientDataJSON": b64(clientData), "authenticatorData": b64(authData), "signature": b64(sig)}
	if a.userHandle != "" {
		response["userHandle"] = a.userHandle
	}
	return mustJSON(t, map[string]any{
		"id": a.id(), "rawId": a.id(), "type": "public-key", "authenticatorAttachment": "platform",
		"clientExtensionResults": map[string]any{}, "response": response,
	})
}

func sha256Of(b []byte) []byte { s := sha256.Sum256(b); return s[:] }

func mustJSON(t *testing.T, v any) []byte {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return b
}
