// Package measure samples the memory and the number of processes of a process and all its
// descendants (gopsutil: resident set size). Neo4j's launcher starts the server JVM as its
// child, so both are counted.
package measure

import (
	"context"
	"strings"
	"sync"
	"time"

	"github.com/shirou/gopsutil/v4/process"
)

// Sample is one reading.
type Sample struct {
	RSSBytes  uint64 `json:"rssBytes"`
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
	mu   sync.Mutex
	peak Sample
	stop chan struct{}
	done chan struct{}
}

// Start samples pids() every interval.
func Start(ctx context.Context, interval time.Duration, pids func() []int32) *Sampler {
	s := &Sampler{stop: make(chan struct{}), done: make(chan struct{})}
	go func() {
		defer close(s.done)
		tick := time.NewTicker(interval)
		defer tick.Stop()
		for {
			sample := Tree(ctx, pids())
			s.mu.Lock()
			s.peak.RSSBytes = max(s.peak.RSSBytes, sample.RSSBytes)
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

// Stop ends sampling and returns the peak.
func (s *Sampler) Stop() Sample {
	close(s.stop)
	<-s.done
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.peak
}

// Part is one process of a tree.
type Part struct {
	Name     string `json:"name"`
	RSSBytes uint64 `json:"rssBytes"`
}

// Parts lists each process of the tree rooted at pid, with what it runs.
func Parts(ctx context.Context, pid int32) []Part {
	var parts []Part
	var visit func(p *process.Process)
	visit = func(p *process.Process) {
		name := describe(ctx, p)
		var rss uint64
		if mem, err := p.MemoryInfoWithContext(ctx); err == nil {
			rss = mem.RSS
		}
		parts = append(parts, Part{Name: name, RSSBytes: rss})
		children, _ := p.ChildrenWithContext(ctx)
		for _, c := range children {
			visit(c)
		}
	}
	if p, err := process.NewProcessWithContext(ctx, pid); err == nil {
		visit(p)
	}
	return parts
}

// describe is a process's name, with the Java main class when it is one of Neo4j's JVMs.
func describe(ctx context.Context, p *process.Process) string {
	name, _ := p.NameWithContext(ctx)
	cmd, err := p.CmdlineSliceWithContext(ctx)
	if err != nil {
		return name
	}
	for _, a := range cmd {
		if strings.HasPrefix(a, "org.neo4j.") || strings.HasPrefix(a, "com.neo4j.") {
			name += " " + a
		}
	}
	return name
}
