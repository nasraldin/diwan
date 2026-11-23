//go:build windows

package supervisor

import (
	"errors"
	"path/filepath"
	"sync"

	"golang.org/x/sys/windows"
)

type fileLock struct {
	once sync.Once
	h    windows.Handle
}

func acquire(folder string) (DataDirLock, error) {
	name, err := windows.UTF16PtrFromString(filepath.Join(folder, "lock"))
	if err != nil {
		return nil, &Failure{Code: CodeDataDirUnwritable, Detail: "bad data folder path", Err: err}
	}
	// No share mode: while it is open nobody else can open, rename or delete the file.
	h, err := windows.CreateFile(name, windows.GENERIC_READ|windows.GENERIC_WRITE, 0, nil,
		windows.OPEN_ALWAYS, windows.FILE_ATTRIBUTE_NORMAL, 0)
	if err != nil {
		if errors.Is(err, windows.ERROR_SHARING_VIOLATION) || errors.Is(err, windows.ERROR_ACCESS_DENIED) {
			return nil, &Failure{Code: CodeDataDirLocked, Detail: "another node holds this data folder", Err: err}
		}
		return nil, &Failure{Code: CodeDataDirUnwritable, Detail: "cannot lock the data folder", Err: err}
	}
	return &fileLock{h: h}, nil
}

func (l *fileLock) Release() error {
	var err error
	l.once.Do(func() { err = windows.CloseHandle(l.h) })
	return err
}
