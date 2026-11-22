//go:build !windows

package service

import "context"

// RunAsService is only for Windows' service control manager; elsewhere the service manager runs
// the program as it is, and serve handles its signals itself.
func RunAsService(func(ctx context.Context) error) (bool, error) { return false, nil }
