package eventlog

import (
	"context"
	"fmt"
	"time"
)

// Feed writes events in bursts until ctx ends: one every `every` for `burst`, then nothing for
// `quiet`, so a stream sees both a busy log and a silent one (where only heartbeats flow).
func Feed(ctx context.Context, log *Log, every, burst, quiet time.Duration) {
	for {
		end := time.Now().Add(burst)
		tick := time.NewTicker(every)
		for time.Now().Before(end) {
			select {
			case <-ctx.Done():
				tick.Stop()
				return
			case now := <-tick.C:
				n := log.Latest() + 1
				log.Append("run.output", fmt.Appendf(nil, `{"line":%d}`, n), now)
			}
		}
		tick.Stop()
		select {
		case <-ctx.Done():
			return
		case <-time.After(quiet):
		}
	}
}
