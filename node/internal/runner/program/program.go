// Package program runs an external program without a shell and collects its output. The runner
// uses it for the operating system's key store tool, Tailscale's command-line tool, the tool scan
// and Git (through the git package).
package program

import (
	"bytes"
	"context"
	"errors"
	"io/fs"
	"os/exec"
	"strings"
	"time"
)

// Default limits: a probe that hangs or prints without end must not stall the runner.
const (
	DefaultTimeout   = 10 * time.Second
	DefaultMaxOutput = 4 << 20
)

// Options say how a program runs.
type Options struct {
	// Timeout kills the program after this long; DefaultTimeout when zero.
	Timeout time.Duration
	// Input is written to standard input, then closed. Without it standard input is closed at once.
	Input string
	// MaxOutput is the most each output stream may hold before the program counts as failed;
	// DefaultMaxOutput when zero.
	MaxOutput int
	// Dir is the folder the program runs in; this process's own when empty.
	Dir string
	// Env is the program's whole environment ("KEY=value"). When nil the program gets this
	// process's own; an empty, non-nil list gives it none.
	Env []string
}

// Result is what a program did. Run never returns an error for a non-zero exit, a program that
// is not installed or a timeout: the result says which.
type Result struct {
	// Code is the exit code, or -1 when the program did not exit by itself (not started, killed).
	Code   int
	Stdout string
	Stderr string
	// Missing is set when the program could not be started at all.
	Missing  bool
	TimedOut bool
}

// Run runs command with args and waits for it.
func Run(ctx context.Context, command string, args []string, opts Options) Result {
	timeout := opts.Timeout
	if timeout <= 0 {
		timeout = DefaultTimeout
	}
	limit := opts.MaxOutput
	if limit <= 0 {
		limit = DefaultMaxOutput
	}
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	// The caller names the program; its arguments are added after.
	cmd := exec.CommandContext(ctx, command)
	cmd.Args = append(cmd.Args, args...)
	cmd.Stdin = strings.NewReader(opts.Input)
	cmd.Dir = opts.Dir
	cmd.Env = opts.Env
	stdout, stderr := &capped{limit: limit}, &capped{limit: limit}
	cmd.Stdout, cmd.Stderr = stdout, stderr
	// A program that ignores the end of its input or output must not outlive the wait.
	cmd.WaitDelay = time.Second

	err := cmd.Run()
	result := Result{Code: 0, Stdout: stdout.buf.String(), Stderr: stderr.buf.String()}
	if err == nil {
		return result
	}
	result.Code = -1
	var exit *exec.ExitError
	switch {
	case errors.As(err, &exit):
		result.Code = exit.ExitCode()
		result.TimedOut = errors.Is(ctx.Err(), context.DeadlineExceeded)
	case errors.Is(err, exec.ErrNotFound), errors.Is(err, fs.ErrNotExist), errors.Is(err, fs.ErrPermission):
		result.Missing = true
	default:
		result.TimedOut = errors.Is(ctx.Err(), context.DeadlineExceeded)
	}
	return result
}

// capped keeps up to limit bytes and refuses more, which ends the program's output.
type capped struct {
	buf   bytes.Buffer
	limit int
}

var errTooMuchOutput = errors.New("program printed more than its output limit")

func (c *capped) Write(p []byte) (int, error) {
	if c.buf.Len()+len(p) > c.limit {
		return 0, errTooMuchOutput
	}
	return c.buf.Write(p)
}
