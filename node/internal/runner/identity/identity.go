// Package identity is who a runner is: an Ed25519 key pair made when the machine enrols. The
// public half goes to the server, the private half stays in the machine's key store, and the
// private half signs the server's challenge each time the runner connects (ADR-0015, docs/14 §3c).
package identity

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/hex"
	"fmt"

	"node/internal/runner/channel"
	"node/internal/runner/keystore"
)

// KeyPair is a runner's new identity.
type KeyPair struct {
	// PublicKey is the SPKI DER of the public half, base64url: what enrolment sends.
	PublicKey string
	Private   ed25519.PrivateKey
	// KeyID names the key in the key store. It is derived from the public half, so it reveals
	// nothing.
	KeyID string
}

// NewKeyPair makes a new Ed25519 key pair.
func NewKeyPair() (KeyPair, error) {
	public, private, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		return KeyPair{}, err
	}
	der, err := x509.MarshalPKIXPublicKey(public)
	if err != nil {
		return KeyPair{}, err
	}
	sum := sha256.Sum256(der)
	return KeyPair{
		PublicKey: channel.EncodeEd25519PublicKey(public),
		Private:   private,
		KeyID:     "key-" + hex.EncodeToString(sum[:])[:32],
	}, nil
}

// Store keeps the private half in store under keyID, as base64 PKCS#8.
func Store(ctx context.Context, store keystore.Store, keyID string, private ed25519.PrivateKey) error {
	der, err := x509.MarshalPKCS8PrivateKey(private)
	if err != nil {
		return err
	}
	return store.Set(ctx, keyID, base64.StdEncoding.EncodeToString(der))
}

// Load reads the private half back. It fails when the key is not in the store, which means the
// machine has to enrol again.
func Load(ctx context.Context, store keystore.Store, keyID string) (ed25519.PrivateKey, error) {
	value, found, err := store.Get(ctx, keyID)
	if err != nil {
		return nil, err
	}
	if !found {
		return nil, fmt.Errorf("this machine's key %s is not in its %s; enrol the machine again", keyID, store.Kind())
	}
	der, err := base64.StdEncoding.DecodeString(value)
	if err != nil {
		return nil, fmt.Errorf("this machine's key %s is damaged: %w", keyID, err)
	}
	parsed, err := x509.ParsePKCS8PrivateKey(der)
	if err != nil {
		return nil, fmt.Errorf("this machine's key %s is damaged: %w", keyID, err)
	}
	private, ok := parsed.(ed25519.PrivateKey)
	if !ok {
		return nil, fmt.Errorf("this machine's key %s is not an Ed25519 key", keyID)
	}
	return private, nil
}

// SignChallenge answers the server's challenge on the runner channel: the signature, base64url,
// over the text for this runner and this socket's nonce.
func SignChallenge(runnerID string, private ed25519.PrivateKey, nonce string) string {
	signature := ed25519.Sign(private, []byte(channel.RunnerConnectMessage(runnerID, nonce)))
	return base64.RawURLEncoding.EncodeToString(signature)
}
