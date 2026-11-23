package supervisor

import (
	"context"
	"log/slog"
	"sync"
)

// Services are the node's managed services on one data folder, under one supervisor: the
// folder is prepared and locked before the first service starts and released after the last
// one stopped.
type Services struct {
	Layout     Layout
	Postgres   *Postgres
	Supervisor *Supervisor

	mu   sync.Mutex
	lock DataDirLock
}

// NewServices builds the services for the data folder root. bin overrides PostgreSQL's
// binaries (tests); empty installs the pinned build.
func NewServices(root string, logger *slog.Logger, bin string) *Services {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	layout := NewLayout(root)
	s := &Services{Layout: layout}
	s.Postgres = &Postgres{Layout: layout, Logger: logger, Bin: bin}
	s.Supervisor = New(Options{
		Services: []Service{s.Postgres},
		Logger:   logger,
		Prepare:  s.prepare,
		Release:  s.release,
	})
	return s
}

func (s *Services) prepare(context.Context) error {
	if err := s.Layout.Prepare(); err != nil {
		return err
	}
	lock, err := AcquireDataDirLock(s.Layout.Supervisor)
	if err != nil {
		return err
	}
	s.mu.Lock()
	s.lock = lock
	s.mu.Unlock()
	s.Postgres.Ports = LoadFolderState(s.Layout.StateFile)
	return nil
}

func (s *Services) release(context.Context) error {
	s.mu.Lock()
	lock := s.lock
	s.lock = nil
	s.mu.Unlock()
	if lock == nil {
		return nil
	}
	return lock.Release()
}
