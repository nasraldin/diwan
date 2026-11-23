//go:build !windows

package local

func currentUserSID() (string, error) { return "", nil }
