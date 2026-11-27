package nodekey

import (
	"context"
	"errors"
	"testing"

	"node/internal/runner/keystore"
)

func TestDecodeKeyRejectsAShortValue(t *testing.T) {
	if _, err := decodeKey("YQ=="); err == nil {
		t.Fatal("a short value was accepted as the secret key")
	}
}

func TestOpenIsIdempotentOnAFreshDataFolder(t *testing.T) {
	store := keystore.NewFileStore(t.TempDir())
	key, err := keyFromStore(store)
	if err != nil {
		t.Fatal(err)
	}
	if len(key) != keyBytes {
		t.Fatalf("key length %d, want %d", len(key), keyBytes)
	}
	again, err := keyFromStore(store)
	if err != nil {
		t.Fatal(err)
	}
	if string(key) != string(again) {
		t.Fatal("a second Open returned a different key")
	}
}

type unavailableStore struct {
	keystore.Store
	readErr, writeErr error
	writes            int
}

func (s *unavailableStore) Get(ctx context.Context, key string) (string, bool, error) {
	if s.readErr != nil {
		return "", false, s.readErr
	}
	return s.Store.Get(ctx, key)
}

func (s *unavailableStore) Set(ctx context.Context, key, value string) error {
	s.writes++
	if s.writeErr != nil {
		return s.writeErr
	}
	return s.Store.Set(ctx, key, value)
}

func TestUnavailableStorePreservesTheNodeKey(t *testing.T) {
	cause := errors.New("store unavailable")
	file := keystore.NewFileStore(t.TempDir())
	store := &unavailableStore{Store: file, readErr: cause}
	if _, err := keyFromStore(store); !errors.Is(err, cause) || store.writes != 0 {
		t.Fatal("failed read must stop before a key is written")
	}
	store.readErr = nil
	store.writeErr = cause
	if _, err := keyFromStore(store); !errors.Is(err, cause) || store.writes != 1 {
		t.Fatal("failed write must leave the node stopped")
	}
	if err := file.Set(t.Context(), account, "unusable"); err != nil {
		t.Fatal(err)
	}
	if _, err := keyFromStore(store); err == nil || store.writes != 1 {
		t.Fatal("an unreadable stored key must be preserved")
	}
}
