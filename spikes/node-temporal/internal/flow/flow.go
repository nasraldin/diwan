// Package flow is the spike's workflow: an activity, a durable timer, and a second activity.
// A node killed during the timer must, once restarted, see the timer fire and the second
// activity run.
package flow

import (
	"context"
	"time"

	"go.temporal.io/sdk/temporal"
	"go.temporal.io/sdk/workflow"
)

// TaskQueue is the queue the node's worker polls.
const TaskQueue = "spike"

// Result records when each step ran, by the worker's clock.
type Result struct {
	Before time.Time `json:"before"`
	After  time.Time `json:"after"`
}

// Timer runs Mark, sleeps for timer, then runs Mark again.
func Timer(ctx workflow.Context, timer time.Duration) (Result, error) {
	ctx = workflow.WithActivityOptions(ctx, workflow.ActivityOptions{
		StartToCloseTimeout: 10 * time.Second,
		RetryPolicy:         &temporal.RetryPolicy{InitialInterval: 200 * time.Millisecond},
	})
	var r Result
	if err := workflow.ExecuteActivity(ctx, Mark, "before").Get(ctx, &r.Before); err != nil {
		return r, err
	}
	if err := workflow.Sleep(ctx, timer); err != nil {
		return r, err
	}
	err := workflow.ExecuteActivity(ctx, Mark, "after").Get(ctx, &r.After)
	return r, err
}

// Mark returns the time it ran.
func Mark(_ context.Context, _ string) (time.Time, error) {
	return time.Now(), nil
}
