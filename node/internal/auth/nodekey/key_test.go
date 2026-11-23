package nodekey

import "testing"

func TestDecodeKeyRejectsAShortValue(t *testing.T) {
	if _, err := decodeKey("YQ=="); err == nil {
		t.Fatal("a short value was accepted as the secret key")
	}
}
