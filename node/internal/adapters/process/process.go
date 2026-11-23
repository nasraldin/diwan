// Package process runs an agent CLI as a child process with the lifecycle every adapter needs.
// The child runs in its own process group, so interrupting or terminating it reaches everything
// it started (shells, test runners, language servers), and its output is split into lines with a
// bound on what is held for a reader that is not keeping up.
package process

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io/fs"
	"iter"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"time"

	"node/internal/runner/scan"
)

// Stream names one of a process's output streams.
type Stream string

// The two output streams.
const (
	Stdout Stream = "stdout"
	Stderr Stream = "stderr"
)

// Output limits, in bytes.
const (
	// OutputBufferMax is the output held for a reader that is not keeping up. Past it the
	// process's stdout and stderr are no longer read, so a chatty agent blocks on its own pipe
	// instead of filling the runner's memory.
	OutputBufferMax = 1 << 20
	// OutputLineMax is the longest line handed to the reader (1 MiB); a longer one arrives in
	// pieces of at most this length, each marked Cut. Agent CLIs print whole JSON events per
	// line, some large (file contents), so this is generous while still bounding memory.
	OutputLineMax = 1 << 20
	// readSize is how much one read takes from a pipe.
	readSize = 32 * 1024
)

// reapWait is how long Terminate waits for refused group members to be reaped before failing.
const reapWait = time.Second

// Line is one line of output, in the order the process wrote it on that stream.
type Line struct {
	Stream Stream
	Text   string
	// Cut is set on every piece of a line longer than OutputLineMax that had to be cut. A cut
	// can fall inside a UTF-8 character: join the pieces before reading the text.
	Cut bool
}

// ExitStatus is how a process ended: an exit code, or the signal that ended it.
type ExitStatus struct {
	// Code is the exit code, or -1 when a signal ended the process.
	Code int
	// Signal names the signal that ended the process (SIGTERM, SIGKILL, …), or is empty.
	Signal string
}

// GroupError means some processes the agent started could not be signalled (permission denied)
// and may still be running. The run fails with it instead of reporting a clean stop.
type GroupError struct {
	PID int
}

func (e *GroupError) Error() string {
	return fmt.Sprintf("some processes this agent started (process group %d) could not be stopped: permission denied. Look for them with `ps -g %d` and stop them by hand", e.PID, e.PID)
}

// Options say where and how the process runs.
type Options struct {
	// Dir is the folder the process runs in.
	Dir string
	// Env is the process's whole environment ("KEY=value"); the process gets nothing else.
	Env []string
}

// groupState is what is known about the process group.
type groupState int

const (
	// groupAlive: may have members; signals go to the group (after a live probe once the
	// leader has exited).
	groupAlive groupState = iota
	// groupDenied: a signal was refused (EPERM), so a member we may not signal may be running.
	// Sticky: only an ESRCH probe after the leader was reaped clears it.
	groupDenied
	// groupGone: empty. Its id may be reused by an unrelated group, so it is never signalled
	// again.
	groupGone
)

// partial is one stream's line that has not ended yet.
type partial struct {
	stream Stream
	text   []byte
	// cutting is set when part of the line was already handed out as a cut piece.
	cutting bool
}

// Agent is a running agent CLI.
type Agent struct {
	// PID is the process id, and the id of its process group.
	PID int

	cmd   *exec.Cmd
	proc  *os.Process
	stdin *os.File
	// signalGroup sends a signal to a process group (0 probes it). It is a field so a test can
	// make the system refuse, which a test cannot cause for real without another user.
	signalGroup func(pgid int, sig syscall.Signal) error

	writeMu sync.Mutex

	mu   sync.Mutex
	wake *sync.Cond
	// queue holds lines not yet taken; queued counts the bytes of queue (each line's text plus
	// one for its separator) and of the unfinished lines.
	queue    []Line
	queued   int
	paused   bool
	partials []*partial
	open     int
	// leaderExited is set as soon as the leader exits, before its output has drained.
	leaderExited bool
	leaderDone   chan struct{}
	leader       ExitStatus
	finished     bool
	done         chan struct{}
	group        groupState
}

// Start runs command with args, without a shell: arguments are never interpreted. A command
// without a folder in its name is looked up on the PATH of opts.Env. It fails when the
// executable cannot be started at all; see StartFailure.
func Start(command string, args []string, opts Options) (*Agent, error) {
	path, err := resolve(command, opts.Env)
	if err != nil {
		return nil, err
	}
	stdinR, stdinW, err := os.Pipe()
	if err != nil {
		return nil, err
	}
	stdoutR, stdoutW, err := os.Pipe()
	if err != nil {
		closeAll(stdinR, stdinW)
		return nil, err
	}
	stderrR, stderrW, err := os.Pipe()
	if err != nil {
		closeAll(stdinR, stdinW, stdoutR, stdoutW)
		return nil, err
	}
	env := opts.Env
	if env == nil {
		env = []string{}
	}
	cmd := newCommand(path, command, args)
	// Every stream is a file this package owns, so the command copies nothing and Wait closes
	// nothing.
	cmd.Dir, cmd.Env = opts.Dir, env
	cmd.Stdin, cmd.Stdout, cmd.Stderr = stdinR, stdoutW, stderrW
	cmd.SysProcAttr = sysProcAttr()
	err = cmd.Start()
	// The child has its ends; this process keeps the others.
	closeAll(stdinR, stdoutW, stderrW)
	if err != nil {
		closeAll(stdinW, stdoutR, stderrR)
		return nil, err
	}
	a := &Agent{
		PID:         cmd.Process.Pid,
		cmd:         cmd,
		proc:        cmd.Process,
		stdin:       stdinW,
		signalGroup: killGroup,
		group:       groupAlive,
		open:        2,
		leaderDone:  make(chan struct{}),
		done:        make(chan struct{}),
	}
	a.wake = sync.NewCond(&a.mu)
	for _, pipe := range []struct {
		stream Stream
		file   *os.File
	}{{Stdout, stdoutR}, {Stderr, stderrR}} {
		state := &partial{stream: pipe.stream}
		a.partials = append(a.partials, state)
		go a.read(pipe.file, state)
	}
	go a.watch()
	return a, nil
}

// newCommand is the program at path, started as argv[0] with args. The caller names the program;
// its arguments are added after. The command is not tied to a context: the agent ends when its
// adapter ends it (Terminate).
func newCommand(path, argv0 string, args []string) *exec.Cmd {
	cmd := exec.CommandContext(context.Background(), path)
	cmd.Args = append([]string{argv0}, args...)
	return cmd
}

func closeAll(files ...*os.File) {
	for _, f := range files {
		_ = f.Close()
	}
}

// resolve finds the executable: a command with a folder in its name is used as it is, any other
// is looked up on the PATH the process will get (not this process's own).
func resolve(command string, env []string) (string, error) {
	if strings.ContainsRune(command, filepath.Separator) || strings.ContainsRune(command, '/') {
		return command, nil
	}
	if path := scan.Which(command, env, runtime.GOOS); path != "" {
		return path, nil
	}
	return "", &os.PathError{Op: "start", Path: command, Err: exec.ErrNotFound}
}

// StartFailure names why Start failed in the terms of the system's error codes: "ENOENT" when the
// executable does not exist, "EACCES" when it may not be run, and "" for anything else.
func StartFailure(err error) string {
	switch {
	case errors.Is(err, fs.ErrNotExist), errors.Is(err, exec.ErrNotFound):
		return "ENOENT"
	case errors.Is(err, fs.ErrPermission):
		return "EACCES"
	default:
		return ""
	}
}

// watch waits for the leader to exit.
func (a *Agent) watch() {
	_ = a.cmd.Wait() // an error here is the exit status, read from the process state
	status := ExitStatus{Code: -1}
	if state := a.cmd.ProcessState; state != nil {
		status = exitStatus(state)
	}
	a.mu.Lock()
	a.leader = status
	a.leaderExited = true
	close(a.leaderDone)
	a.finishIfDrained()
	a.wake.Broadcast()
	a.mu.Unlock()
}

// finishIfDrained ends the agent once the leader has exited and both streams are read to the end.
// The caller holds a.mu.
func (a *Agent) finishIfDrained() {
	if a.finished || !a.leaderExited || a.open > 0 {
		return
	}
	a.finished = true
	close(a.done)
}

// read splits one stream into lines until it ends.
func (a *Agent) read(file *os.File, state *partial) {
	defer func() { _ = file.Close() }()
	buf := make([]byte, readSize)
	for {
		a.mu.Lock()
		for a.paused {
			a.wake.Wait()
		}
		a.mu.Unlock()
		n, err := file.Read(buf)
		if n > 0 {
			a.onData(state, buf[:n])
		}
		if err != nil {
			break
		}
	}
	a.endStream(state)
}

// onData splits one chunk into queued lines and cut pieces, and stops reading when the buffer
// is full.
func (a *Agent) onData(state *partial, chunk []byte) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.queued += len(chunk)
	state.text = append(state.text, chunk...)
	a.split(state)
	a.pauseIfOverCap()
	a.wake.Broadcast()
}

// split takes complete lines and over-long pieces out of an unfinished line. The caller holds a.mu.
func (a *Agent) split(state *partial) {
	for {
		newline := bytes.IndexByte(state.text, '\n')
		if newline > OutputLineMax || (newline == -1 && len(state.text) >= OutputLineMax) {
			// The line is longer than the limit: hand out a piece now, before its newline.
			a.cutPiece(state, OutputLineMax, true)
			continue
		}
		if newline == -1 {
			return
		}
		a.enqueueLine(state, newline)
	}
}

// enqueueLine moves the complete line that ends at newline to the queue. The caller holds a.mu.
func (a *Agent) enqueueLine(state *partial, newline int) {
	raw := state.text[:newline]
	text := raw
	if len(text) > 0 && text[len(text)-1] == '\r' {
		text = text[:len(text)-1]
	}
	line := string(text)
	state.text = append(state.text[:0], state.text[newline+1:]...)
	// The line and its newline leave the unfinished text.
	a.queued -= len(raw) + 1
	// The tail of a cut line is marked too; a cut that ended exactly at the newline has none.
	if !state.cutting || line != "" {
		a.queue = append(a.queue, Line{Stream: state.stream, Text: line, Cut: state.cutting})
		// What the reader counts: the text and its separator.
		a.queued += len(line) + 1
	}
	state.cutting = false
}

// cutPiece moves the first length bytes of an unfinished line to the queue as a piece. A piece
// cut before its newline is marked cut (as is the rest of that line later); cut false is only for
// the final remainder of a stream that never had its line cut. The caller holds a.mu.
func (a *Agent) cutPiece(state *partial, length int, cut bool) {
	piece := string(state.text[:length])
	state.text = append(state.text[:0], state.text[length:]...)
	a.queue = append(a.queue, Line{Stream: state.stream, Text: piece, Cut: cut})
	// A piece costs what it held, plus the separator the reader counts per line.
	a.queued++
	if cut {
		state.cutting = true
	}
}

// pauseIfOverCap stops the readers while more than OutputBufferMax is held. The caller holds a.mu.
func (a *Agent) pauseIfOverCap() {
	if a.queued <= OutputBufferMax {
		return
	}
	a.paused = true
	a.ensureDrainable()
}

// ensureDrainable restores "paused implies something is queued": over the cap with nothing
// queued the reader could never drain what would let the readers go on, so the unfinished lines
// are handed out as cut pieces first, or the readers resume when there are none. The caller
// holds a.mu.
func (a *Agent) ensureDrainable() {
	if !a.paused || len(a.queue) > 0 {
		return
	}
	for _, state := range a.partials {
		if len(state.text) > 0 {
			a.cutPiece(state, len(state.text), true)
		}
	}
	if len(a.queue) == 0 {
		a.resume()
	}
}

func (a *Agent) resume() {
	a.paused = false
	a.wake.Broadcast()
}

// endStream is the end of one stream: its unfinished line is the last piece.
func (a *Agent) endStream(state *partial) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if len(state.text) > 0 {
		a.cutPiece(state, len(state.text), state.cutting)
	}
	state.text = nil
	a.open--
	a.finishIfDrained()
	a.wake.Broadcast()
}

// Output yields output lines as they arrive; it ends once the process has exited and both
// streams are drained. One reader only: each line goes to whoever takes it first.
func (a *Agent) Output() iter.Seq[Line] {
	return func(yield func(Line) bool) {
		for {
			line, ok := a.next()
			if !ok || !yield(line) {
				return
			}
		}
	}
}

// next waits for the next line; it is false when the output has ended.
func (a *Agent) next() (Line, bool) {
	a.mu.Lock()
	defer a.mu.Unlock()
	for {
		if len(a.queue) > 0 {
			line := a.queue[0]
			a.queue = a.queue[1:]
			a.queued -= len(line.Text) + 1
			if a.paused && a.queued < OutputBufferMax/2 {
				a.resume()
			}
			return line, true
		}
		if a.finished {
			return Line{}, false
		}
		// Paused with nothing queued: the unfinished lines hold the cap.
		a.ensureDrainable()
		if len(a.queue) == 0 {
			a.wake.Wait()
		}
	}
}

// Buffered is the output read from the process and not yet taken by the reader, in bytes.
func (a *Agent) Buffered() int {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.queued
}

// Done is closed when the process has exited and its output is fully read.
func (a *Agent) Done() <-chan struct{} { return a.done }

// Exited is closed as soon as the process has exited, whether or not its output has been read.
func (a *Agent) Exited() <-chan struct{} { return a.leaderDone }

// Wait waits until the process has exited and its output is fully read, and returns how it ended.
func (a *Agent) Wait() ExitStatus {
	<-a.done
	return a.leader
}

// Write writes to the process's standard input. It fails when the input is closed or the
// process is gone.
func (a *Agent) Write(text string) error {
	a.writeMu.Lock()
	defer a.writeMu.Unlock()
	_, err := a.stdin.WriteString(text)
	return err
}

// EndInput closes standard input (the end of the conversation for CLIs that read until EOF).
func (a *Agent) EndInput() {
	_ = a.stdin.Close()
}

// Interrupt asks the whole group to stop the current turn: most agent CLIs do and exit cleanly.
func (a *Agent) Interrupt() {
	a.signal(syscall.SIGINT)
}

// Terminate ends the process and everything it started, even when the leader itself has already
// exited: SIGTERM to the whole group, then SIGKILL to the group once grace has passed or as soon
// as the leader is gone. A child that left the group on purpose (setsid) is out of reach. It
// returns the leader's exit status, and a *GroupError when members of the group could not be
// signalled and may still run.
func (a *Agent) Terminate(grace time.Duration) (ExitStatus, error) {
	if a.groupState() == groupGone {
		return a.Wait(), nil
	}
	a.signal(syscall.SIGTERM)
	// The leader is signalled directly too, whatever the group signal did.
	a.signalLeader(syscall.SIGTERM)
	select {
	case <-a.leaderDone:
	case <-time.After(grace):
	}
	// Whatever is left in the group (children that ignored SIGTERM, or outlived the leader).
	a.signal(syscall.SIGKILL)
	a.signalLeader(syscall.SIGKILL)
	// Paused readers would keep the streams open; the reader is going away.
	a.mu.Lock()
	a.resume()
	a.mu.Unlock()
	status := a.Wait()
	if a.groupState() == groupDenied {
		a.reapDeniedGroup()
	}
	// Members we may not signal may still run: never report a clean stop.
	if a.groupState() == groupDenied {
		return status, &GroupError{PID: a.PID}
	}
	return status, nil
}

// signalLeader signals the leader itself, while it runs.
func (a *Agent) signalLeader(sig syscall.Signal) {
	a.mu.Lock()
	exited := a.leaderExited
	a.mu.Unlock()
	if !exited {
		_ = a.proc.Signal(sig)
	}
}

// reapDeniedGroup asks again for a short while after the leader is reaped: a member that just
// died is a zombie until init reaps it, and macOS answers EPERM for a group of zombies. ESRCH
// means gone; members we may signal get SIGKILL; still refused at the end means members we may
// not signal remain.
func (a *Agent) reapDeniedGroup() {
	deadline := time.Now().Add(reapWait)
	for a.groupState() == groupDenied && time.Now().Before(deadline) {
		if a.probeAfterDenial() == nil {
			_ = a.signalGroup(a.PID, syscall.SIGKILL)
		}
		if a.groupState() != groupDenied {
			return
		}
		time.Sleep(25 * time.Millisecond)
	}
}

// signal signals the whole group, but only while it may still have members. POSIX keeps a process
// group (and so its id) while any member is alive, and an id is reused only after the group is
// gone: once the leader has exited, a live probe (signal 0) right before each signal means a
// reused id is never hit.
func (a *Agent) signal(sig syscall.Signal) {
	if !hasGroups {
		a.mu.Lock()
		exited := a.leaderExited
		a.mu.Unlock()
		if !exited {
			_ = a.proc.Kill()
		}
		return
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.group == groupGone {
		return
	}
	if a.leaderExited && a.probe() != nil {
		return
	}
	a.observe(a.signalGroup(a.PID, sig))
}

// probe asks whether the group has members (signal 0) and records the answer. The caller holds
// a.mu.
func (a *Agent) probe() error {
	err := a.signalGroup(a.PID, 0)
	a.observe(err)
	return err
}

// probeAfterDenial probes the group after a refusal. Only ESRCH changes the state (to gone): a
// refusal is never cleared by anything else, and a successful probe means members we may signal
// are left.
func (a *Agent) probeAfterDenial() error {
	err := a.signalGroup(a.PID, 0)
	if errors.Is(err, syscall.ESRCH) {
		a.mu.Lock()
		a.group = groupGone
		a.mu.Unlock()
	}
	return err
}

// observe is the only place the group state changes, given the answer to a signal or a probe.
//   - ESRCH after the leader exited: gone. This alone ever marks the group gone or clears denied.
//   - Any other refusal, at any time: denied. It cannot tell a member we may not signal from
//     anything else, so it never counts as gone (fail closed). The one benign case, the instant
//     between the leader dying and its exit being seen, ends with the ESRCH probe Terminate makes
//     after the exit is reported.
//   - No error: no change.
//
// The caller holds a.mu.
func (a *Agent) observe(err error) {
	if a.group == groupGone || err == nil {
		return
	}
	if errors.Is(err, syscall.ESRCH) {
		if a.leaderExited {
			a.group = groupGone
		}
		return
	}
	a.group = groupDenied
}

func (a *Agent) groupState() groupState {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.group
}
