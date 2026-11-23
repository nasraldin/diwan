package auth

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
)

// SecretKeyBytes is the length of the node's secret key (apps/server/src/config.ts).
const SecretKeyBytes = 32

// The purposes a stored secret may have; part of its additional data, so a value cannot be moved
// to another use.
const (
	PurposeTOTP        = "totp"
	PurposeTOTPPending = "totp_pending"
	PurposeCodeHost    = "code_host"
)

// aadPrefix starts every secret's additional data. It is the byte string the TypeScript server
// wrote its secrets with (apps/server/src/auth/secrets.ts): changing it would make every secret
// already stored unreadable, so it is kept as it is.
const aadPrefix = "diwan:"

const nonceBytes = 12

// ErrSecretUnreadable is a secret that is missing or cannot be decrypted with this key.
var ErrSecretUnreadable = errors.New("auth: secret unreadable")

// Secrets are values the node must read back (TOTP secrets, code host tokens), encrypted at rest
// with AES-256-GCM under the node's secret key (docs/14 §3), as the TypeScript server stores
// them: a random 12-byte nonce per value, the 16-byte tag appended to the ciphertext, and the
// additional data `diwan:<purpose>:<id>`.
type Secrets struct {
	// KeyID is the first 16 hex characters of SHA-256(key): which key a row was written with.
	KeyID string
	aead  cipher.AEAD
}

// NewSecrets refuses a key that is not SecretKeyBytes long.
func NewSecrets(key []byte) (*Secrets, error) {
	if len(key) != SecretKeyBytes {
		return nil, fmt.Errorf("auth: the secret key must be %d bytes", SecretKeyBytes)
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	sum := sha256.Sum256(key)
	return &Secrets{KeyID: hex.EncodeToString(sum[:])[:16], aead: aead}, nil
}

func secretAAD(purpose, id string) []byte { return []byte(aadPrefix + purpose + ":" + id) }

// Put encrypts and stores plaintext in the caller's transaction; it returns the secret's id.
func (s *Secrets) Put(ctx context.Context, x Executor, purpose string, plaintext []byte) (string, error) {
	id := newID()
	nonce := make([]byte, nonceBytes)
	if _, err := rand.Read(nonce); err != nil {
		return "", err
	}
	sealed := s.aead.Seal(nil, nonce, plaintext, secretAAD(purpose, id))
	_, err := x.Exec(ctx, `INSERT INTO secrets (id, purpose, key_id, nonce, ciphertext) VALUES ($1, $2, $3, $4, $5)`,
		id, purpose, s.KeyID, nonce, sealed)
	return id, wrap("store secret", err)
}

// Get reads and decrypts a secret; ErrSecretUnreadable when it is missing or another key wrote it.
func (s *Secrets) Get(ctx context.Context, x Executor, id string) ([]byte, error) {
	var purpose, keyID string
	var nonce, sealed []byte
	err := x.QueryRow(ctx, `SELECT purpose, key_id, nonce, ciphertext FROM secrets WHERE id = $1`, id).
		Scan(&purpose, &keyID, &nonce, &sealed)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, fmt.Errorf("%w: %s not found", ErrSecretUnreadable, id)
	}
	if err != nil {
		return nil, err
	}
	plain, err := s.aead.Open(nil, nonce, sealed, secretAAD(purpose, id))
	if err != nil {
		which := ""
		if keyID != s.KeyID {
			which = fmt.Sprintf(" (written with key %s, this key is %s)", keyID, s.KeyID)
		}
		return nil, fmt.Errorf("%w: %s cannot be decrypted%s", ErrSecretUnreadable, id, which)
	}
	return plain, nil
}

// Delete removes a secret.
func (s *Secrets) Delete(ctx context.Context, x Executor, id string) error {
	_, err := x.Exec(ctx, `DELETE FROM secrets WHERE id = $1`, id)
	return wrap("delete secret", err)
}
