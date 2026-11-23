//go:build windows

package outbox

// syncDir does nothing on Windows: a folder cannot be opened to be flushed there, and NTFS
// writes the rename through when the file itself was flushed.
func syncDir(string) error { return nil }
