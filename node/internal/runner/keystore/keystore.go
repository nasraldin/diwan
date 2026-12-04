// Package keystore is where the runner keeps secrets on its machine (docs/14 §1): its own private
// key and the provider keys a run needs. Values never leave the machine and are never logged.
package keystore

import (
	"context"
	"encoding/base64"
	"fmt"
	"path/filepath"
	"regexp"
	"strings"
)

// Kind says which store holds a secret; machine.json records it.
type Kind string

// The stores. File is only for a headless server with no keychain, and only when chosen.
const (
	Keychain Kind = "keychain"
	File     Kind = "file"
)

// Store keeps secret values by account name.
type Store interface {
	Kind() Kind
	// Get returns the value, and false when there is none.
	Get(ctx context.Context, account string) (string, bool, error)
	Set(ctx context.Context, account, value string) error
	Delete(ctx context.Context, account string) error
}

// Error means a key store could not be used (no keychain tool, keychain locked, a bad name…).
type Error struct{ Message string }

func (e *Error) Error() string { return e.Message }

func fail(format string, args ...any) error { return &Error{Message: fmt.Sprintf(format, args...)} }

var accountPattern = regexp.MustCompile(`^[A-Za-z0-9._:/@-]{1,200}$`)

func checkAccount(account string) error {
	if !accountPattern.MatchString(account) {
		return fail("Unusable key name: %s", account)
	}
	return nil
}

// Values are stored as base64, so no quoting or newline can change the command they are in.
func encode(value string) string { return base64.StdEncoding.EncodeToString([]byte(value)) }

func decode(text string) (string, error) {
	raw, err := base64.StdEncoding.DecodeString(strings.TrimSpace(text))
	if err != nil {
		return "", fail("A stored key is not readable: %v", err)
	}
	return string(raw), nil
}

// Open returns the OS keychain of goos (`runtime.GOOS`), or the file store when chosen. fileFolder
// holds the file store's folder: the service names a folder inside it.
func Open(kind Kind, service, fileFolder, goos string) (Store, error) {
	switch {
	case kind == File:
		return NewFileStore(filepath.Join(fileFolder, service)), nil
	case kind != Keychain:
		return nil, fail("Unknown key store %q", kind)
	case goos == "windows":
		return windowsStore(service, filepath.Join(fileFolder, service))
	case goos == "darwin":
		return NewMacKeychain(service, ""), nil
	case goos == "linux":
		return NewSecretService(service), nil
	}
	return nil, fail("No keychain support on %s; use the file key store on a machine only you can sign in to", goos)
}
