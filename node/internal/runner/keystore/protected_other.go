//go:build !windows

package keystore

func windowsStore(_, _ string) (Store, error) {
	return nil, fail("Windows user protection is unavailable on this system")
}
