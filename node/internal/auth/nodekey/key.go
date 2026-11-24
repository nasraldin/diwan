// Package nodekey keeps the node's secret key (the key that encrypts TOTP secrets and derives
// recovery-code hashes). It is created once. A key that exists but cannot be read is never
// replaced: replacing it would make every stored secret unreadable.
package nodekey

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"runtime"

	"node/internal/runner/keystore"
)

const (
	serviceName = "appnode"
	account     = "api.secret"
	keyBytes    = 32
)

// Open returns the node's secret key, creating it the first time. macOS keeps it in the
// Keychain; Linux and Windows keep it in the owner-only data folder (a systemd user unit often
// has no unlocked Secret Service session).
func Open(dataDir string) ([]byte, error) {
	store, err := openStore(dataDir)
	if err != nil {
		return nil, err
	}
	ctx := context.Background()
	stored, ok, err := store.Get(ctx, account)
	if err != nil && store.Kind() == keystore.Keychain {
		store, err = keystore.Open(keystore.File, serviceName, dataDir, runtime.GOOS)
		if err != nil {
			return nil, err
		}
		stored, ok, err = store.Get(ctx, account)
	}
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
		if store.Kind() != keystore.Keychain {
			return nil, fmt.Errorf("nodekey: storing the secret key: %w", err)
		}
		// systemd --user often has no unlocked Secret Service; the data folder is owner-only.
		fileStore, fileErr := keystore.Open(keystore.File, serviceName, dataDir, runtime.GOOS)
		if fileErr != nil {
			return nil, fmt.Errorf("nodekey: storing the secret key: %w", err)
		}
		if err := fileStore.Set(ctx, account, encoded); err != nil {
			return nil, fmt.Errorf("nodekey: storing the secret key: %w", err)
		}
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

func openStore(dataDir string) (keystore.Store, error) {
	// The node runs as a launchd/systemd/Windows service. Its secret belongs in the owner-only
	// data folder, not the login keyring: a Linux user unit often has no unlocked Secret Service
	// session, and Windows has no keychain. macOS Keychain is available to the LaunchAgent.
	if runtime.GOOS != "darwin" {
		return keystore.Open(keystore.File, serviceName, dataDir, runtime.GOOS)
	}
	store, err := keystore.Open(keystore.Keychain, serviceName, dataDir, runtime.GOOS)
	if err == nil {
		return store, nil
	}
	return keystore.Open(keystore.File, serviceName, dataDir, runtime.GOOS)
}
