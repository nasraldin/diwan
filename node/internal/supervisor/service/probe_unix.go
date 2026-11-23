//go:build !windows

package service

import (
	"context"
	"errors"
	"strings"
)

// run runs a system tool and returns its combined output, trimmed.
func run(ctx context.Context, name string, args ...string) (string, error) {
	out, err := command(ctx, name, args...).CombinedOutput()
	text := strings.TrimSpace(string(out))
	if err != nil {
		return text, errors.Join(err, errors.New(name+": "+text))
	}
	return text, nil
}

// probe runs a system tool whose failure is an answer, not an error (a service not loaded): it
// returns the output and whether the tool succeeded.
func probe(ctx context.Context, name string, args ...string) (string, bool) {
	out, err := command(ctx, name, args...).CombinedOutput()
	return strings.TrimSpace(string(out)), err == nil
}
