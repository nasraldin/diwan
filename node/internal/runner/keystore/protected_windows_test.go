//go:build windows

package keystore

import "testing"

func TestWindowsProtectedStorePersistsOnlyForItsServiceAndAccount(t *testing.T) {
	ctx := t.Context()
	dir := t.TempDir()
	store, err := windowsStore("test-service", dir)
	if err != nil || store.Kind() != Keychain {
		t.Fatal("could not create a protected test store")
	}
	const account = "test-account"
	const value = "disposable fixture"
	if _, found, err := store.Get(ctx, account); err != nil || found {
		t.Fatal("empty store reported a value")
	}
	if err := store.Set(ctx, account, value); err != nil {
		t.Fatal(err)
	}
	reopened, err := windowsStore("test-service", dir)
	if err != nil {
		t.Fatal(err)
	}
	if got, found, err := reopened.Get(ctx, account); err != nil || !found || got != value {
		t.Fatal("protected fixture could not be reopened")
	}
	files := NewFileStore(dir)
	sealed, found, err := files.Get(ctx, account)
	if err != nil || !found || sealed == value {
		t.Fatal("expected protected fixture on disk")
	}
	if err := files.Set(ctx, "another-account", sealed); err != nil {
		t.Fatal(err)
	}
	if _, found, err := store.Get(ctx, "another-account"); err == nil || found {
		t.Fatal("protected value resolved for a different account")
	}
	other, err := windowsStore("another-service", dir)
	if err != nil {
		t.Fatal(err)
	}
	if _, found, err := other.Get(ctx, account); err == nil || found {
		t.Fatal("protected value resolved for a different service")
	}
	if err := store.Delete(ctx, account); err != nil {
		t.Fatal(err)
	}
	if _, found, err := reopened.Get(ctx, account); err != nil || found {
		t.Fatal("deleted fixture survived")
	}
}
