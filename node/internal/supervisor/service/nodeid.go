package service

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"os"
	"path/filepath"
	"strings"
)

// nodeIDFile holds the node's identity, made on its first start and kept with the data: an
// upgrade, a restart of the machine or a reinstall keeps it; a purge ends it.
const nodeIDFile = "node-id"

// EnsureNodeID returns the identity in data, making it the first time.
func EnsureNodeID(data string) (string, error) {
	if id, err := ReadNodeID(data); err == nil {
		return id, nil
	} else if !errors.Is(err, os.ErrNotExist) {
		return "", err
	}
	raw := make([]byte, 16)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	id := hex.EncodeToString(raw)
	return id, writeFile(filepath.Join(data, nodeIDFile), []byte(id+"\n"), 0o600)
}

// ReadNodeID reads the identity in data.
func ReadNodeID(data string) (string, error) {
	root, err := os.OpenRoot(data)
	if err != nil {
		return "", err
	}
	defer func() { _ = root.Close() }()
	raw, err := root.ReadFile(nodeIDFile)
	if err != nil {
		return "", err
	}
	return strings.TrimSpace(string(raw)), nil
}
