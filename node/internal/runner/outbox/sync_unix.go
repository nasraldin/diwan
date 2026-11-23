//go:build !windows

package outbox

import "os"

// syncDir makes a folder's entries durable: after a rename or a new file, fsync of the file alone
// does not guarantee the name survives a power loss (fsync(2)).
func syncDir(folder string) error {
	root, err := os.OpenRoot(folder)
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	d, err := root.Open(".")
	if err != nil {
		return err
	}
	err = d.Sync()
	if cerr := d.Close(); err == nil {
		err = cerr
	}
	return err
}
