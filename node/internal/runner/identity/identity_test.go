package identity

import (
	"crypto/ed25519"
	"encoding/base64"
	"strings"
	"testing"

	"node/internal/runner/channel"
	"node/internal/runner/keystore"
)

func TestAKeyPairIsAnEd25519KeyTheServerAccepts(t *testing.T) {
	pair, err := NewKeyPair()
	if err != nil {
		t.Fatal(err)
	}
	if !channel.IsEd25519PublicKey(pair.PublicKey) {
		t.Fatalf("the server would refuse %q", pair.PublicKey)
	}
	if !strings.HasPrefix(pair.KeyID, "key-") || len(pair.KeyID) != 36 {
		t.Fatalf("key id %q", pair.KeyID)
	}
	other, _ := NewKeyPair()
	if other.KeyID == pair.KeyID || other.PublicKey == pair.PublicKey {
		t.Fatal("two key pairs are the same")
	}
}

func TestTheKeyIDRevealsNothingAboutThePrivateKey(t *testing.T) {
	pair, _ := NewKeyPair()
	if strings.Contains(pair.KeyID, base64.RawURLEncoding.EncodeToString(pair.Private)) {
		t.Fatal("the key id holds the private key")
	}
}

func TestTheSignatureAnswersOnlyThisRunnerAndThisNonce(t *testing.T) {
	pair, _ := NewKeyPair()
	public, err := channel.DecodeEd25519PublicKey(pair.PublicKey)
	if err != nil {
		t.Fatal(err)
	}
	const runnerID, nonce = "6b7a5a0e-6a43-4f3b-9d0b-6f1b8a3f7c11", "n-nonce"
	signature := SignChallenge(runnerID, pair.Private, nonce)
	if len(signature) != 86 {
		t.Fatalf("the contract wants 86 base64url characters, got %d", len(signature))
	}
	raw, err := base64.RawURLEncoding.DecodeString(signature)
	if err != nil {
		t.Fatal(err)
	}
	if !ed25519.Verify(public, []byte(channel.RunnerConnectMessage(runnerID, nonce)), raw) {
		t.Fatal("the server would not accept the signature")
	}
	if ed25519.Verify(public, []byte(channel.RunnerConnectMessage(runnerID, "another")), raw) {
		t.Fatal("a signature for one nonce is valid for another")
	}
	if ed25519.Verify(public, []byte(channel.RunnerConnectMessage("another-runner", nonce)), raw) {
		t.Fatal("a signature for one runner is valid for another")
	}
}

func TestThePrivateKeyRoundTripsThroughAKeyStore(t *testing.T) {
	store := keystore.NewFileStore(t.TempDir())
	pair, _ := NewKeyPair()
	if err := Store(t.Context(), store, pair.KeyID, pair.Private); err != nil {
		t.Fatal(err)
	}
	loaded, err := Load(t.Context(), store, pair.KeyID)
	if err != nil {
		t.Fatal(err)
	}
	if !loaded.Equal(pair.Private) {
		t.Fatal("the loaded key is not the stored one")
	}
}

func TestAKeyMissingFromItsStoreSaysToEnrolAgain(t *testing.T) {
	_, err := Load(t.Context(), keystore.NewFileStore(t.TempDir()), "key-missing")
	if err == nil || !strings.Contains(err.Error(), "enrol the machine again") {
		t.Fatalf("got %v", err)
	}
}

func TestADamagedKeyIsRefused(t *testing.T) {
	store := keystore.NewFileStore(t.TempDir())
	for _, value := range []string{"!!not base64!!", base64.StdEncoding.EncodeToString([]byte("not a key"))} {
		if err := store.Set(t.Context(), "key-damaged", value); err != nil {
			t.Fatal(err)
		}
		if _, err := Load(t.Context(), store, "key-damaged"); err == nil || !strings.Contains(err.Error(), "damaged") {
			t.Fatalf("%q: got %v", value, err)
		}
	}
}
