//go:build windows

package supervisor

import (
	"context"
	"os"
	"time"

	"github.com/shirou/gopsutil/v4/process"
)

// signal on Windows can only kill another process (TerminateProcess); any other signal is not
// sent and reports false.
func signal(pid int32, sig os.Signal) bool {
	if sig != os.Kill {
		return false
	}
	p, err := os.FindProcess(int(pid))
	if err != nil {
		return false
	}
	defer func() { _ = p.Release() }()
	return p.Kill() == nil
}

// stopChild ends a child program and every process below it, deepest first, and waits for them:
// Windows has no signal to ask it, and PostgreSQL's programs (initdb, pg_ctl) run their work in a
// child they start with a restricted token, which killing the parent alone would leave running.
func stopChild(p *os.Process) error {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	for _, pid := range descendants(ctx, pid32(p.Pid)) {
		if signal(pid, os.Kill) {
			WaitForExit(ctx, pid, 10*time.Second)
		}
	}
	return p.Kill()
}

// descendants lists every process below pid, deepest first.
func descendants(ctx context.Context, pid int32) []int32 {
	root, err := process.NewProcessWithContext(ctx, pid)
	if err != nil {
		return nil
	}
	children, err := root.ChildrenWithContext(ctx)
	if err != nil {
		return nil
	}
	var out []int32
	for _, c := range children {
		out = append(out, descendants(ctx, c.Pid)...)
		out = append(out, c.Pid)
	}
	return out
}
