//go:build !windows

package supervisor

import (
	"errors"
	"os"
	"sync"
	"syscall"
)

type flockLock struct {
	once sync.Once
	f    *os.File
}

func acquire(folder string) (DataDirLock, error) {
	root, err := os.OpenRoot(folder)
	if err != nil {
		return nil, &Failure{Code: CodeDataDirUnwritable, Detail: "cannot open the data folder", Err: err}
	}
	f, err := root.Open(".")
	_ = root.Close()
	if err != nil {
		return nil, &Failure{Code: CodeDataDirUnwritable, Detail: "cannot open the data folder", Err: err}
	}
	if err := syscall.Flock(int(f.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err != nil {
		_ = f.Close()
		if errors.Is(err, syscall.EWOULDBLOCK) {
			return nil, &Failure{Code: CodeDataDirLocked, Detail: "another node holds this data folder", Err: err}
		}
		return nil, &Failure{Code: CodeDataDirUnwritable, Detail: "cannot lock the data folder", Err: err}
	}
	return &flockLock{f: f}, nil
}

func (l *flockLock) Release() error {
	var err error
	l.once.Do(func() { err = l.f.Close() })
	return err
}
