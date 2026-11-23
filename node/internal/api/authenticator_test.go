package api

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
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/types/known/structpb"
)

// credentialIDLength is the test passkey's credential id length, in bytes.
const credentialIDLength = 32

// passkeyDevice is a passkey for the API tests, as apps/server/test/webauthn.ts makes one: one
// EC P-256 (ES256) credential, `none` attestation, user presence and verification set. It reads
// the options the API sends and answers as a browser's toJSON() does, over the wire.
type passkeyDevice struct {
	counter    uint32
	id         []byte
	key        *ecdsa.PrivateKey
	userHandle string
}

func newPasskeyDevice(t *testing.T) *passkeyDevice {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	id := make([]byte, credentialIDLength)
	_, _ = rand.Read(id)
	return &passkeyDevice{id: id, key: key}
}

func b64(b []byte) string { return base64.RawURLEncoding.EncodeToString(b) }

func (p *passkeyDevice) credentialID() string { return b64(p.id) }

func clientData(t *testing.T, kind string, options *structpb.Struct) []byte {
	t.Helper()
	data, err := json.Marshal(map[string]any{
		"type": kind, "challenge": options.GetFields()["challenge"].GetStringValue(), "origin": testOrigin, "crossOrigin": false,
	})
	if err != nil {
		t.Fatal(err)
	}
	return data
}

// authData is rpIdHash ‖ flags (UP, UV, and AT when attested) ‖ signCount.
func (p *passkeyDevice) authData(attested bool) []byte {
	sum := sha256.Sum256([]byte(testRPID))
	flags := byte(0x01 | 0x04)
	if attested {
		flags |= 0x40
	}
	return binary.BigEndian.AppendUint32(append(sum[:], flags), p.counter)
}

// register is navigator.credentials.create() for these options.
func (p *passkeyDevice) register(t *testing.T, options *structpb.Struct) *structpb.Struct {
	t.Helper()
	p.userHandle = options.GetFields()["user"].GetStructValue().GetFields()["id"].GetStringValue()
	point, err := p.key.PublicKey.Bytes() // 0x04 ‖ X ‖ Y
	if err != nil {
		t.Fatal(err)
	}
	coseKey, err := cbor.Marshal(map[int]any{1: 2, 3: -7, -1: 1, -2: point[1:33], -3: point[33:65]})
	if err != nil {
		t.Fatal(err)
	}
	data := append(p.authData(true), make([]byte, 16)...) // AAGUID: none
	data = binary.BigEndian.AppendUint16(data, credentialIDLength)
	data = append(append(data, p.id...), coseKey...)
	attestation, err := cbor.Marshal(map[string]any{"fmt": "none", "attStmt": map[string]any{}, "authData": data})
	if err != nil {
		t.Fatal(err)
	}
	return wire(t, map[string]any{
		"id": p.credentialID(), "rawId": p.credentialID(), "type": "public-key", "authenticatorAttachment": "platform",
		"clientExtensionResults": map[string]any{},
		"response": map[string]any{
			"clientDataJSON":    b64(clientData(t, "webauthn.create", options)),
			"attestationObject": b64(attestation),
			"transports":        []string{"hybrid", "internal"},
		},
	})
}

// assert is navigator.credentials.get() for these options.
func (p *passkeyDevice) assert(t *testing.T, options *structpb.Struct) *structpb.Struct {
	t.Helper()
	p.counter++
	data := clientData(t, "webauthn.get", options)
	auth := p.authData(false)
	dataHash := sha256.Sum256(data)
	digest := sha256.Sum256(append(append([]byte{}, auth...), dataHash[:]...))
	sig, err := ecdsa.SignASN1(rand.Reader, p.key, digest[:])
	if err != nil {
		t.Fatal(err)
	}
	return wire(t, map[string]any{
		"id": p.credentialID(), "rawId": p.credentialID(), "type": "public-key", "authenticatorAttachment": "platform",
		"clientExtensionResults": map[string]any{},
		"response": map[string]any{
			"clientDataJSON": b64(data), "authenticatorData": b64(auth), "signature": b64(sig), "userHandle": p.userHandle,
		},
	})
}

// wire is v as the JSON object a client sends.
func wire(t *testing.T, v any) *structpb.Struct {
	t.Helper()
	raw, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	s := &structpb.Struct{}
	if err := protojson.Unmarshal(raw, s); err != nil {
		t.Fatal(err)
	}
	return s
}
