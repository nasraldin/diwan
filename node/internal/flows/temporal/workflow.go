package temporal

import (
	"context"
	"errors"
	"fmt"
	"time"

	"go.temporal.io/sdk/activity"
	sdktemporal "go.temporal.io/sdk/temporal"
	"go.temporal.io/sdk/workflow"

	"node/internal/flows"
)

// stepInput is what the one activity receives: the step to run and its input.
type stepInput struct {
	Name  string
	Input []byte
}

// runStep is the activity: it runs the named step with an idempotency key that is the same on
// every attempt and unique to this invocation (workflow id, run id, activity id).
func runStep(steps map[string]flows.Step) func(context.Context, stepInput) ([]byte, error) {
	return func(ctx context.Context, in stepInput) ([]byte, error) {
		step, ok := steps[in.Name]
		if !ok {
			return nil, sdktemporal.NewNonRetryableApplicationError("no step "+in.Name, "unknown_step", nil)
		}
		info := activity.GetInfo(ctx)
		call := flows.Call{
			Key:     info.WorkflowExecution.ID + "/" + info.WorkflowExecution.RunID + "/" + info.ActivityID,
			Input:   in.Input,
			Attempt: int(info.Attempt),
		}
		out, err := step.Run(ctx, call)
		if err != nil && flows.IsPermanent(err) {
			return nil, sdktemporal.NewNonRetryableApplicationError(err.Error(), "permanent", err)
		}
		return out, err
	}
}

// workflow is a definition as a Temporal workflow function.
func (e *Engine) workflow(def flows.Definition) func(workflow.Context, []byte) ([]byte, error) {
	return func(ctx workflow.Context, input []byte) ([]byte, error) {
		c := &wfContext{ctx: ctx, engine: e, queries: map[string][]byte{}}
		out, err := def.Run(c, input)
		var cancelled *canceledError
		switch {
		case errors.As(err, &cancelled):
			return nil, cancelled.cause // Temporal records the workflow as cancelled
		case errors.Is(err, flows.ErrCanceled):
			return nil, sdktemporal.NewCanceledError()
		}
		return out, err
	}
}

// canceledError is flows.ErrCanceled carrying Temporal's own cancellation error.
type canceledError struct{ cause error }

func (c *canceledError) Error() string        { return flows.ErrCanceled.Error() }
func (c *canceledError) Is(target error) bool { return target == flows.ErrCanceled }
func (c *canceledError) Unwrap() error        { return c.cause }

// workflowError maps an error seen inside a workflow.
func workflowError(err error) error {
	var canceled *sdktemporal.CanceledError
	var app *sdktemporal.ApplicationError
	switch {
	case err == nil:
		return nil
	case errors.As(err, &canceled):
		return &canceledError{cause: err}
	case errors.As(err, &app) && app.NonRetryable():
		return flows.Permanent(fmt.Errorf("step failed: %w", err))
	default:
		return err
	}
}

// wfContext is flows.Context on a Temporal workflow.
type wfContext struct {
	ctx     workflow.Context
	engine  *Engine
	queries map[string][]byte // shared with every Detached copy
}

func (c *wfContext) Call(step string, input []byte) ([]byte, error) {
	ctx := workflow.WithActivityOptions(c.ctx, workflow.ActivityOptions{
		StartToCloseTimeout: c.engine.stepTimeout,
		RetryPolicy: &sdktemporal.RetryPolicy{
			InitialInterval: 200 * time.Millisecond, BackoffCoefficient: 2, MaximumInterval: 10 * time.Second,
		},
	})
	var out []byte
	err := workflow.ExecuteActivity(ctx, stepActivity, stepInput{Name: step, Input: input}).Get(ctx, &out)
	return out, workflowError(err)
}

func (c *wfContext) Sleep(d time.Duration) error {
	return workflowError(workflow.Sleep(c.ctx, d))
}

func (c *wfContext) Await(name string, timeout time.Duration) ([]byte, bool, error) {
	var payload []byte
	got, cancelled := false, false
	sel := workflow.NewSelector(c.ctx)
	sel.AddReceive(workflow.GetSignalChannel(c.ctx, name), func(ch workflow.ReceiveChannel, _ bool) {
		ch.Receive(c.ctx, &payload)
		got = true
	})
	sel.AddReceive(c.ctx.Done(), func(workflow.ReceiveChannel, bool) { cancelled = true })
	if timeout > 0 {
		timerCtx, stopTimer := workflow.WithCancel(c.ctx)
		defer stopTimer()
		sel.AddFuture(workflow.NewTimer(timerCtx, timeout), func(workflow.Future) {
			// A timer wake-up leaves got false, which the caller receives as a timeout.
		})
	}
	sel.Select(c.ctx)
	// A cancellation also fires the timer: the context, not the branch taken, says which.
	if !got && (cancelled || c.ctx.Err() != nil) {
		return nil, false, workflowError(c.ctx.Err())
	}
	return payload, got, nil
}

func (c *wfContext) SetQuery(name string, value []byte) error {
	if _, ok := c.queries[name]; !ok {
		if err := workflow.SetQueryHandler(c.ctx, name, func() ([]byte, error) { return c.queries[name], nil }); err != nil {
			return err
		}
	}
	c.queries[name] = value
	return nil
}

func (c *wfContext) Now() time.Time { return workflow.Now(c.ctx) }

func (c *wfContext) Detached() flows.Context {
	ctx, _ := workflow.NewDisconnectedContext(c.ctx)
	return &wfContext{ctx: ctx, engine: c.engine, queries: c.queries}
}
