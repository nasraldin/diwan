package supervisor

import (
	"context"
	"os"
	"time"
)

// Step is one signal and how long to wait for the process to exit before the next.
type Step struct {
	Signal os.Signal
	Wait   time.Duration
}

// TerminateIdentified stops the process id names: each step in turn, then a kill as the last
// resort. Before every signal, the kill included, it checks the id still is that process, so a
// reused id is never signalled. It returns once the process is gone or no longer the same.
// On Windows only a kill can be sent to another process: the other steps are skipped there, and
// a service stops cleanly by its own means first (PostgreSQL: pg_ctl stop).
func TerminateIdentified(ctx context.Context, id Identity, steps []Step) {
	for _, step := range append(append([]Step(nil), steps...), Step{Signal: os.Kill, Wait: 5 * time.Second}) {
		if !SameProcess(ctx, id) {
			return
		}
		if !signal(id.PID, step.Signal) {
			continue
		}
		if WaitForExit(ctx, id.PID, step.Wait) {
			return
		}
	}
}
