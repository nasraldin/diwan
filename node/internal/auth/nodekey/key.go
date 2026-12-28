// Package nodekey keeps the node's secret key (the key that encrypts TOTP secrets and derives
// recovery-code hashes). It is created once. A key that exists but cannot be read is never
// replaced: replacing it would make every stored secret unreadable.
package nodekey

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"runtime"

	"node/internal/brand"
	"node/internal/runner/keystore"
)

const (
	serviceName = brand.ServiceName
	account     = "api.secret"
	keyBytes    = 32
)

// Open returns the node's secret key, creating it the first time. macOS keeps it in the
// Keychain; Linux and Windows keep it in the owner-only data folder (a systemd user unit often
// has no unlocked Secret Service session).
func Open(dataDir string) ([]byte, error) {
	file, err := keystore.Open(keystore.File, serviceName, dataDir, runtime.GOOS)
	if err != nil {
		return nil, err
	}
	if runtime.GOOS != "darwin" {
		return keyFromStore(file)
	}
	return macKey(keystore.NewMacKeychain(serviceName, ""), file)
}

const recoveryGuide = "see docs/platform/node-key-recovery.md"

func macKey(primary, legacy keystore.Store) ([]byte, error) {
	ctx := context.Background()
	old, exists, err := legacy.Get(ctx, account)
	if err != nil {
		return nil, errors.New("cannot read the legacy node key; " + recoveryGuide)
	}
	if !exists {
		key, err := keyFromStore(primary)
		if err != nil {
			return nil, errors.New("cannot access the node key in Keychain; " + recoveryGuide)
		}
		return key, nil
	}
	current, found, err := primary.Get(ctx, account)
	if err != nil || !found {
		return nil, errors.New("legacy node key present but Keychain key unavailable; " + recoveryGuide)
	}
	oldKey, oldErr := decodeKey(old)
	currentKey, currentErr := decodeKey(current)
	if oldErr != nil || currentErr != nil || subtle.ConstantTimeCompare(oldKey, currentKey) != 1 {
		return nil, errors.New("node authentication keys conflict or are unreadable; " + recoveryGuide)
	}
	return currentKey, nil
}

func keyFromStore(store keystore.Store) ([]byte, error) {
	ctx := context.Background()
	stored, ok, err := store.Get(ctx, account)
	if err != nil {
		return nil, fmt.Errorf("nodekey: reading the secret key: %w", err)
	}
	if ok {
		return decodeKey(stored)
	}
	buf := make([]byte, keyBytes)
	if _, err := rand.Read(buf); err != nil {
		return nil, err
	}
	encoded := base64.StdEncoding.EncodeToString(buf)
	if err := store.Set(ctx, account, encoded); err != nil {
		return nil, fmt.Errorf("nodekey: storing the secret key: %w", err)
	}
	return buf, nil
}

func decodeKey(stored string) ([]byte, error) {
	raw, err := base64.StdEncoding.DecodeString(stored)
	if err != nil || len(raw) != keyBytes {
		return nil, fmt.Errorf("nodekey: the stored secret key is not usable")
	}
	return raw, nil
}
