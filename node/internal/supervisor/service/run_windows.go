//go:build windows

package service

import (
	"context"

	"golang.org/x/sys/windows/svc"
)

// RunAsService runs serve under the service control manager when the program was started by it,
// and reports whether it was: serve gets a context that ends on Stop or Shutdown.
func RunAsService(serve func(ctx context.Context) error) (bool, error) {
	isService, err := svc.IsWindowsService()
	if err != nil || !isService {
		return false, err
	}
	h := &handler{serve: serve}
	if err := svc.Run(Name, h); err != nil {
		return true, err
	}
	return true, h.err
}

type handler struct {
	serve func(ctx context.Context) error
	err   error
}

func (h *handler) Execute(_ []string, requests <-chan svc.ChangeRequest, status chan<- svc.Status) (bool, uint32) {
	status <- svc.Status{State: svc.StartPending}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() { done <- h.serve(ctx) }()
	status <- svc.Status{State: svc.Running, Accepts: svc.AcceptStop | svc.AcceptShutdown}
	for {
		select {
		case err := <-done:
			cancel()
			h.err = err
			if err != nil {
				return true, 1 // a failure: the manager's recovery actions start it again
			}
			return false, 0
		case r := <-requests:
			switch r.Cmd {
			case svc.Interrogate:
				status <- r.CurrentStatus
			case svc.Stop, svc.Shutdown:
				status <- svc.Status{State: svc.StopPending}
				cancel()
			default:
			}
		}
	}
}
