package keystore

import (
	"context"
	"crypto/rand"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"testing"
	"time"
)

// roundTrip is keystore.test.ts's round trip, run against every store.
func roundTrip(t *testing.T, store Store) {
	t.Helper()
	ctx := t.Context()
	value := "MC4CAQAwBQYDK2VwBCIEI+secret/value=\"quoted\" \nnext"
	if _, ok, err := store.Get(ctx, "key-test"); err != nil || ok {
		t.Fatalf("a missing key: found %v, error %v", ok, err)
	}
	if err := store.Set(ctx, "key-test", value); err != nil {
		t.Fatal(err)
	}
	if got, ok, err := store.Get(ctx, "key-test"); err != nil || !ok || got != value {
		t.Fatalf("got %q, %v, %v", got, ok, err)
	}
	if err := store.Set(ctx, "key-test", "replaced"); err != nil {
		t.Fatal(err)
	}
	if got, _, _ := store.Get(ctx, "key-test"); got != "replaced" {
		t.Fatalf("a replaced key reads %q", got)
	}
	if err := store.Delete(ctx, "key-test"); err != nil {
		t.Fatal(err)
	}
	if _, ok, _ := store.Get(ctx, "key-test"); ok {
		t.Fatal("a deleted key is still there")
	}
	var ke *Error
	if err := store.Set(ctx, "bad name; rm -rf", "x"); !errors.As(err, &ke) {
		t.Fatalf("a bad name is refused with a keystore error, got %v", err)
	}
}

func TestFileStoreStoresValuesInFilesOnlyTheUserCanRead(t *testing.T) {
	folder := filepath.Join(t.TempDir(), "keys")
	store := NewFileStore(folder)
	roundTrip(t, store)
	if err := store.Set(t.Context(), "key-test", "value"); err != nil {
		t.Fatal(err)
	}
	entries, err := os.ReadDir(folder)
	if err != nil || len(entries) != 1 {
		t.Fatalf("want one file, got %v, %v", entries, err)
	}
	if runtime.GOOS == "windows" {
		return
	}
	info, _ := entries[0].Info()
	dir, _ := os.Stat(folder)
	if info.Mode().Perm() != 0o600 || dir.Mode().Perm() != 0o700 {
		t.Fatalf("file %v in folder %v", info.Mode().Perm(), dir.Mode().Perm())
	}
}

func TestFileStoreLeavesNoTemporaryFileAfterAWrite(t *testing.T) {
	folder := filepath.Join(t.TempDir(), "keys")
	store := NewFileStore(folder)
	if err := store.Set(t.Context(), "a", "1"); err != nil {
		t.Fatal(err)
	}
	entries, _ := os.ReadDir(folder)
	if len(entries) != 1 {
		t.Fatalf("a finished write leaves only the key: %v", entries)
	}
}

func TestMacKeychainRoundTripsThroughARealThrowawayKeychainTheSecretNeverInArguments(t *testing.T) {
	if runtime.GOOS != "darwin" {
		t.Skip("the macOS Keychain")
	}
	path := filepath.Join(t.TempDir(), "test.keychain-db")
	security := func(ctx context.Context, args ...string) ([]byte, error) {
		cmd := exec.CommandContext(ctx, "security")
		cmd.Args = append(cmd.Args, args...)
		return cmd.CombinedOutput()
	}
	if out, err := security(t.Context(), "create-keychain", "-p", "test", path); err != nil {
		t.Fatalf("create-keychain: %v: %s", err, out)
	}
	t.Cleanup(func() { _, _ = security(context.Background(), "delete-keychain", path) })
	if out, err := security(t.Context(), "unlock-keychain", "-p", "test", path); err != nil {
		t.Fatalf("unlock-keychain: %v: %s", err, out)
	}
	roundTrip(t, NewMacKeychain("test.runner", path))
}

func TestLinuxKeyringRoundTripInTheDesktopSession(t *testing.T) {
	if runtime.GOOS != "linux" || os.Getenv("APP_TEST_SECRET_SERVICE") != "1" {
		t.Skip("requires the Linux desktop session's Secret Service")
	}
	store := NewSecretService("diwan-ci-probe-" + rand.Text())
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_ = store.Delete(ctx, "key-test")
	})
	roundTrip(t, store)
	if err := store.Set(t.Context(), "key-test", ""); err != nil {
		t.Fatal(err)
	}
	if value, found, err := store.Get(t.Context(), "key-test"); err != nil || !found || value != "" {
		t.Errorf("the saved empty value should exist, found = %v, error = %v", found, err)
	}
	t.Run("the session bus is unavailable", func(t *testing.T) {
		t.Setenv("DBUS_SESSION_BUS_ADDRESS", "unix:path="+filepath.Join(t.TempDir(), "no-session-bus"))
		_, found, lookupErr := store.Get(t.Context(), "key-test")
		var keyErr *Error
		if found || !errors.As(lookupErr, &keyErr) {
			t.Errorf("lookup should report an unavailable keyring, found = %v, error = %v", found, lookupErr)
		}
		if err := store.Delete(t.Context(), "key-test"); !errors.As(err, &keyErr) {
			t.Errorf("clear should report an unavailable keyring, error = %v", err)
		}
	})
	if err := store.Delete(t.Context(), "key-test"); err != nil {
		t.Fatal(err)
	}
	if err := store.Delete(t.Context(), "key-test"); err != nil {
		t.Fatalf("clearing an already absent value should succeed: %v", err)
	}
}

func TestOpenUsesTheOSKeychainUnlessTheFileStoreIsChosen(t *testing.T) {
	if s, err := Open(Keychain, "svc", "/tmp/x", "darwin"); err != nil {
		t.Fatal(err)
	} else if _, ok := s.(*MacKeychain); !ok {
		t.Fatalf("darwin: %T", s)
	}
	if s, err := Open(Keychain, "svc", "/tmp/x", "linux"); err != nil {
		t.Fatal(err)
	} else if _, ok := s.(*SecretService); !ok {
		t.Fatalf("linux: %T", s)
	}
	if s, err := Open(File, "svc", "/tmp/x", "darwin"); err != nil {
		t.Fatal(err)
	} else if _, ok := s.(*FileStore); !ok {
		t.Fatalf("file: %T", s)
	}
	var ke *Error
	if _, err := Open(Keychain, "svc", "/tmp/x", "unsupported"); !errors.As(err, &ke) {
		t.Fatalf("unknown OS has no keychain support: %v", err)
	}
	if _, err := Open("other", "svc", "/tmp/x", "linux"); !errors.As(err, &ke) {
		t.Fatalf("an unknown kind is refused: %v", err)
	}
}

func TestQuotedDropsWhatCouldEndAQuotedWord(t *testing.T) {
	if got := quoted("a\"b\nc"); got != `"abc"` {
		t.Fatalf("got %s", got)
	}
}
