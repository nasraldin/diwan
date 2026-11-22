// Package flows is the node's workflow interface (ADR-0026 points 1–5): durable workflows are
// started, signalled, queried and cancelled through Engine, and a workflow definition only
// sequences services through Context — call a step, wait on a durable timer, await a signal,
// publish a query value. Business logic lives in the steps, and the state of record lives in
// the node's PostgreSQL tables, so the engine can be emptied and the node still knows where
// everything stands.
//
// One engine ships: Temporal, in node/internal/flows/temporal. No other package may import the
// Temporal SDK or server (imports_test.go). Every engine must pass the conformance suite in
// node/internal/flows/flowstest.
package flows

import (
	"context"
	"errors"
	"fmt"
	"time"
)

// Errors an Engine and a Context return; compare with errors.Is.
var (
	// ErrCanceled: the workflow was cancelled (Engine.Cancel). Context methods return it once a
	// cancellation is requested; Wait returns it for a cancelled workflow.
	ErrCanceled = errors.New("flows: workflow cancelled")
	// ErrNotFound: no workflow has this id.
	ErrNotFound = errors.New("flows: no such workflow")
	// ErrUnknownQuery: the workflow publishes no value under this name.
	ErrUnknownQuery = errors.New("flows: no such query")
)

// Engine runs durable workflows. It is safe for concurrent use.
type Engine interface {
	// Start starts the workflow named def with id and input. It is idempotent on id: starting
	// an id that is already running, or has run, does nothing and returns nil.
	Start(ctx context.Context, id, def string, input []byte) error
	// Signal delivers a named signal with its payload to the running workflow id.
	Signal(ctx context.Context, id, name string, payload []byte) error
	// Query returns the value the workflow last published under name (Context.SetQuery).
	Query(ctx context.Context, id, name string) ([]byte, error)
	// Cancel asks the workflow to stop; it sees ErrCanceled and may clean up (Context.Detached).
	Cancel(ctx context.Context, id string) error
	// Wait blocks until the workflow ends and returns its output, ErrCanceled for a cancelled
	// workflow, or the error it failed with.
	Wait(ctx context.Context, id string) ([]byte, error)
	// Close stops the engine's workers and server; running workflows continue on the next
	// engine opened on the same database.
	Close() error
}

// Definition is a workflow: it must only sequence work through Context (never call the
// network, the clock or goroutines directly), so an engine can replay it after a restart.
type Definition struct {
	Name string
	Run  func(ctx Context, input []byte) ([]byte, error)
}

// Context is what a workflow definition may do.
type Context interface {
	// Call runs a step at least once until it succeeds, or until it returns a Permanent error.
	Call(step string, input []byte) ([]byte, error)
	// Sleep waits on a durable timer: it fires after d even if the engine restarts meanwhile.
	Sleep(d time.Duration) error
	// Await waits for a signal named name, for up to timeout (no limit when timeout is 0).
	// ok is false when the timeout passed first.
	Await(name string, timeout time.Duration) (payload []byte, ok bool, err error)
	// SetQuery publishes value under name for Engine.Query.
	SetQuery(name string, value []byte) error
	// Now is the workflow's time, the same on every replay.
	Now() time.Time
	// Detached is a Context that a cancellation does not stop, for cleanup after ErrCanceled.
	Detached() Context
}

// Step is a unit of business work a workflow calls. An engine runs it at least once: it may
// run again after a failure or a restart, so it must be idempotent, using Call.Key (see Once).
type Step struct {
	Name string
	Run  func(ctx context.Context, call Call) ([]byte, error)
}

// Call is one invocation of a step.
type Call struct {
	// Key is the same on every attempt of this invocation, and different for every other
	// invocation: the idempotency key.
	Key     string
	Input   []byte
	Attempt int // 1 on the first attempt
}

// Registry is what an engine runs.
type Registry struct {
	Definitions []Definition
	Steps       []Step
}

// Validate refuses a registry with an empty or repeated name.
func (r Registry) Validate() error {
	seen := map[string]bool{}
	for _, d := range r.Definitions {
		if d.Name == "" || d.Run == nil || seen["d:"+d.Name] {
			return fmt.Errorf("flows: definition %q is empty or repeated", d.Name)
		}
		seen["d:"+d.Name] = true
	}
	for _, s := range r.Steps {
		if s.Name == "" || s.Run == nil || seen["s:"+s.Name] {
			return fmt.Errorf("flows: step %q is empty or repeated", s.Name)
		}
		seen["s:"+s.Name] = true
	}
	return nil
}

// permanent marks a step error that retrying cannot fix.
type permanent struct{ err error }

func (p permanent) Error() string { return p.err.Error() }
func (p permanent) Unwrap() error { return p.err }

// Permanent wraps a step's error so the engine does not retry the step.
func Permanent(err error) error { return permanent{err} }

// IsPermanent reports whether err was marked Permanent.
func IsPermanent(err error) bool {
	var p permanent
	return errors.As(err, &p)
}
