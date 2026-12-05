//go:build windows

package keystore

import (
	"context"
	"runtime"
	"unsafe"

	"golang.org/x/sys/windows"
)

// DPAPI binds each ciphertext to the logged-on user. Windows services must never open
// the interactive runner's store under their own account.
type protectedStore struct {
	*FileStore
	service string
}

func (s *protectedStore) Kind() Kind { return Keychain }

func (s *protectedStore) crypt(account, value string, protect bool) (string, error) {
	data := []byte(value)
	entropy := []byte(s.service + "/" + account)
	input := windows.DataBlob{Size: uint32(len(data)), Data: unsafe.SliceData(data)}
	salt := windows.DataBlob{Size: uint32(len(entropy)), Data: unsafe.SliceData(entropy)}
	var result windows.DataBlob
	var err error
	if protect {
		err = windows.CryptProtectData(&input, nil, &salt, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN, &result)
	} else {
		err = windows.CryptUnprotectData(&input, nil, &salt, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN, &result)
	}
	runtime.KeepAlive(data)
	runtime.KeepAlive(entropy)
	if err != nil {
		return "", err
	}
	defer windows.LocalFree(windows.Handle(unsafe.Pointer(result.Data)))
	buf := unsafe.Slice(result.Data, result.Size)
	defer clear(buf)
	return string(buf), nil
}
func (s *protectedStore) Get(ctx context.Context, account string) (string, bool, error) {
	raw, ok, err := s.FileStore.Get(ctx, account)
	if !ok || err != nil {
		return "", false, err
	}
	value, err := s.crypt(account, raw, false)
	return value, err == nil, err
}
func (s *protectedStore) Set(ctx context.Context, account, value string) error {
	raw, err := s.crypt(account, value, true)
	if err != nil {
		return err
	}
	return s.FileStore.Set(ctx, account, raw)
}
func windowsStore(service, dir string) (Store, error) {
	return &protectedStore{NewFileStore(dir), service}, nil
}
