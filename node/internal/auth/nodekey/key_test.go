package nodekey

import (
	"bytes"
	"context"
	"encoding/base64"
	"errors"
	"strings"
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

func TestMacKeyReconcilesStoresWithoutChangingExistingKeys(t *testing.T) {
	first := base64.StdEncoding.EncodeToString(bytes.Repeat([]byte{1}, keyBytes))
	second := base64.StdEncoding.EncodeToString(bytes.Repeat([]byte{2}, keyBytes))
	for _, tc := range []macKeyCase{
		{"both missing", "", "", true}, {"keychain only", first, "", true},
		{"matching", first, first, true}, {"different", first, second, false},
		{"legacy only", "", first, false}, {"invalid legacy", first, "bad-data", false},
		{"invalid keychain", "bad-data", first, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			checkMacKeyCase(t, tc)
		})
	}
}

func seededStore(t *testing.T, value string) *unavailableStore {
	t.Helper()
	file := keystore.NewFileStore(t.TempDir())
	if value != "" {
		if err := file.Set(t.Context(), account, value); err != nil {
			t.Fatal(err)
		}
	}
	return &unavailableStore{Store: file}
}

func checkStoredKey(t *testing.T, store keystore.Store, expected string) {
	t.Helper()
	got, present, err := store.Get(t.Context(), account)
	if err != nil || present != (expected != "") || got != expected {
		t.Fatal("stored credential changed")
	}
}

type macKeyCase struct {
	name, primary, legacy string
	allowed               bool
}

func checkMacKeyCase(t *testing.T, tc macKeyCase) {
	t.Helper()
	primary := seededStore(t, tc.primary)
	legacy := seededStore(t, tc.legacy)
	key, err := macKey(primary, legacy)
	if (err == nil) != tc.allowed {
		t.Fatal("unexpected startup decision")
	}
	if err != nil && (!strings.Contains(err.Error(), recoveryGuide) || containsCredential(err.Error(), tc.primary, tc.legacy)) {
		t.Fatal("unsafe or unactionable recovery message")
	}
	if tc.allowed && len(key) != keyBytes {
		t.Fatal("invalid returned key")
	}
	wantWrites := 0
	if tc.primary == "" && tc.legacy == "" {
		wantWrites = 1
	}
	if primary.writes != wantWrites || legacy.writes != 0 {
		t.Fatal("unexpected credential write")
	}
	checkStoredKey(t, legacy, tc.legacy)
	if wantWrites == 0 {
		checkStoredKey(t, primary, tc.primary)
	}
}

func containsCredential(message string, values ...string) bool {
	for _, value := range values {
		if value != "" && strings.Contains(message, value) {
			return true
		}
	}
	return false
}

func TestMacKeyReadFailuresLeaveBothStoresAlone(t *testing.T) {
	for _, source := range []string{"legacy", "keychain"} {
		t.Run(source, func(t *testing.T) {
			primary := seededStore(t, "")
			legacy := seededStore(t, "")
			failed := primary
			if source == "legacy" {
				failed = legacy
			}
			failed.readErr = errors.New("sensitive backend diagnostic")
			_, err := macKey(primary, legacy)
			if err == nil || !strings.Contains(err.Error(), recoveryGuide) || strings.Contains(err.Error(), failed.readErr.Error()) {
				t.Fatal("backend failure missing safe recovery instructions")
			}
			if primary.writes != 0 || legacy.writes != 0 {
				t.Fatal("startup wrote a key after a failed read")
			}
		})
	}
}
