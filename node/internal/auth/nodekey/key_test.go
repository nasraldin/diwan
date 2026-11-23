package nodekey

import (
	"testing"
)

func TestDecodeKeyRejectsAShortValue(t *testing.T) {
	if _, err := decodeKey("YQ=="); err == nil {
		t.Fatal("a short value was accepted as the secret key")
	}
}

func TestOpenIsIdempotentOnAFreshDataFolder(t *testing.T) {
	dir := t.TempDir()
	key, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	if len(key) != keyBytes {
		t.Fatalf("key length %d, want %d", len(key), keyBytes)
	}
	again, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	if string(key) != string(again) {
		t.Fatal("a second Open returned a different key")
	}
}
