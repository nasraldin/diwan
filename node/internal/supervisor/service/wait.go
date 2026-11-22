//go:build darwin || windows

package service

import (
	"context"
	"errors"
	"time"
)

// stateTimeout bounds every wait for a state: a program that exits at once never reaches
// running, and nothing must wait on it for ever.
const stateTimeout = 90 * time.Second

// waitState polls the manager until the service is in want, or stateTimeout passes.
func waitState(ctx context.Context, m manager, want State) error {
	ctx, cancel := context.WithTimeout(ctx, stateTimeout)
	defer cancel()
	for {
		st, err := m.state(ctx)
		if err == nil && st == want {
			return nil
		}
		select {
		case <-ctx.Done():
			return errors.Join(ctx.Err(), errors.New("service: still not "+string(want)))
		case <-time.After(200 * time.Millisecond):
		}
	}
}
