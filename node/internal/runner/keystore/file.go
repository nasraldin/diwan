package keystore

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
)

// FileStore keeps values in files readable only by this user (0600 in a 0700 folder). It is for
// a headless server with no keychain, and only when chosen explicitly: anyone who can read the
// user's files can read these.
type FileStore struct{ folder string }

// NewFileStore returns the store that keeps its files in folder.
func NewFileStore(folder string) *FileStore { return &FileStore{folder: folder} }

// Kind implements Store.
func (*FileStore) Kind() Kind { return File }

func fileName(account string) (string, error) {
	if err := checkAccount(account); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString([]byte(account)) + ".key", nil
}

// open opens the store's folder as a root, so no name can lead outside it.
func (f *FileStore) open(create bool) (*os.Root, error) {
	if create {
		if err := os.MkdirAll(f.folder, 0o700); err != nil {
			return nil, err
		}
	}
	return os.OpenRoot(filepath.Clean(f.folder))
}

// Get implements Store.
func (f *FileStore) Get(_ context.Context, account string) (string, bool, error) {
	name, err := fileName(account)
	if err != nil {
		return "", false, err
	}
	root, err := f.open(false)
	if errors.Is(err, fs.ErrNotExist) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	defer func() { _ = root.Close() }()
	text, err := root.ReadFile(name)
	if errors.Is(err, fs.ErrNotExist) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	value, err := decode(string(text))
	return value, err == nil, err
}

// Set implements Store. The file is replaced whole: a crash leaves the old value or the new one.
func (f *FileStore) Set(_ context.Context, account, value string) error {
	name, err := fileName(account)
	if err != nil {
		return err
	}
	root, err := f.open(true)
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	suffix := make([]byte, 8)
	if _, err := rand.Read(suffix); err != nil {
		return err
	}
	temporary := name + "." + hex.EncodeToString(suffix) + ".tmp"
	if err := root.WriteFile(temporary, []byte(encode(value)), 0o600); err != nil {
		_ = root.Remove(temporary)
		return err
	}
	if err := root.Rename(temporary, name); err != nil {
		_ = root.Remove(temporary)
		return err
	}
	return nil
}

// Delete implements Store.
func (f *FileStore) Delete(_ context.Context, account string) error {
	name, err := fileName(account)
	if err != nil {
		return err
	}
	root, err := f.open(false)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	if err := root.Remove(name); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	return nil
}
