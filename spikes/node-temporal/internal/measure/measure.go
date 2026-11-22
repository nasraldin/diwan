// Package measure samples the memory and the number of processes of a set of processes and
// all their descendants, the same way on macOS, Linux and Windows (gopsutil: resident set
// size on macOS and Linux, working set on Windows).
package measure

import (
	"context"
	"slices"
	"sync"
	"time"

	"github.com/shirou/gopsutil/v4/process"
)

// Sample is one reading.
type Sample struct {
	RSSBytes uint64 `json:"rssBytes"`
	// PSSBytes is the proportional set size (Linux only): shared memory counted once.
	PSSBytes  uint64 `json:"pssBytes,omitempty"`
	Processes int    `json:"processes"`
}

// Tree reads the processes in pids and every descendant of them.
func Tree(ctx context.Context, pids []int32) Sample {
	seen := map[int32]bool{}
	var s Sample
	var visit func(p *process.Process)
	visit = func(p *process.Process) {
		if seen[p.Pid] {
			return
		}
		seen[p.Pid] = true
		if mem, err := p.MemoryInfoWithContext(ctx); err == nil {
			s.RSSBytes += mem.RSS
			s.PSSBytes += pss(p.Pid)
			s.Processes++
		}
		children, _ := p.ChildrenWithContext(ctx)
		for _, c := range children {
			visit(c)
		}
	}
	for _, pid := range pids {
		if p, err := process.NewProcessWithContext(ctx, pid); err == nil {
			visit(p)
		}
	}
	return s
}

// Sampler reads Tree every interval until stopped and keeps the peak.
type Sampler struct {
	mu      sync.Mutex
	peak    Sample
	samples []Sample
	stop    chan struct{}
	done    chan struct{}
}

// Start samples pids() every interval; pids is called each time, as processes come and go.
func Start(ctx context.Context, interval time.Duration, pids func() []int32) *Sampler {
	s := &Sampler{stop: make(chan struct{}), done: make(chan struct{})}
	go func() {
		defer close(s.done)
		tick := time.NewTicker(interval)
		defer tick.Stop()
		for {
			sample := Tree(ctx, pids())
			s.mu.Lock()
			s.samples = append(s.samples, sample)
			if sample.RSSBytes > s.peak.RSSBytes {
				s.peak.RSSBytes = sample.RSSBytes
			}
			s.peak.PSSBytes = max(s.peak.PSSBytes, sample.PSSBytes)
			s.peak.Processes = max(s.peak.Processes, sample.Processes)
			s.mu.Unlock()
			select {
			case <-s.stop:
				return
			case <-ctx.Done():
				return
			case <-tick.C:
			}
		}
	}()
	return s
}

// Stop ends sampling and returns the peak and the median resident size.
func (s *Sampler) Stop() (peak Sample, median uint64) {
	close(s.stop)
	<-s.done
	s.mu.Lock()
	defer s.mu.Unlock()
	values := make([]uint64, len(s.samples))
	for i, x := range s.samples {
		values[i] = x.RSSBytes
	}
	slices.Sort(values)
	if len(values) > 0 {
		median = values[len(values)/2]
	}
	return s.peak, median
}
