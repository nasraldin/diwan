package api

import (
	"errors"
	"testing"

	"connectrpc.com/connect/v2"
)

func TestEventStreamOnlySignsOutForAnAuthFailure(t *testing.T) {
	cases := []struct {
		name string
		err  error
		want int
	}{
		{"database offline", errors.New("database is shutting down"), 1011},
		{"unavailable", Problem(connect.CodeUnavailable, CodeUnavailable), 1011},
		{"revoked", Problem(connect.CodeUnauthenticated, CodeUnauthorized), 4401},
		{"locked", Problem(connect.CodeUnauthenticated, CodeSessionLocked), 4423},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := eventStreamCloseCode(c.err); got != c.want {
				t.Fatalf("close code %d, want %d", got, c.want)
			}
		})
	}
}
