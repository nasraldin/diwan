package outbox

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"io/fs"
	"os"
)

// syncDirectory is a seam so a test can see every call.
var syncDirectory = syncDir

// writeAtomic writes data to name in root so that a crash leaves the old content or the new, and
// the name itself is durable.
func writeAtomic(root *os.Root, name string, data []byte) error {
	suffix := make([]byte, 8)
	if _, err := rand.Read(suffix); err != nil {
		return err
	}
	temporary := name + "." + hex.EncodeToString(suffix) + ".tmp"
	f, err := root.OpenFile(temporary, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		return err
	}
	_, err = f.Write(data)
	if serr := f.Sync(); err == nil {
		err = serr
	}
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err == nil {
		err = root.Rename(temporary, name)
	}
	if err != nil {
		_ = root.Remove(temporary)
		return err
	}
	return syncDirectory(root.Name())
}

// exists reports whether name is in root.
func exists(root *os.Root, name string) bool {
	_, err := root.Stat(name)
	return err == nil
}

// readIfThere reads a file of root; nil when there is none.
func readIfThere(root *os.Root, name string) ([]byte, error) {
	data, err := root.ReadFile(name)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil
	}
	return data, err
}
