package contract

import (
	"bytes"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Sentinel is the first argument that turns a test program into the fake CLI. A package that
// runs the contract suite calls RunAsFakeCLI first in its TestMain.
const Sentinel = "--contract-fake-cli"

// waitLimit is how long the fake waits for what its script tells it to wait for.
const waitLimit = 10 * time.Second

// RunAsFakeCLI plays the fake CLI and exits when the program was started as one; otherwise it
// returns. It is a scripted stand-in for an agent CLI, used by the adapter contract suite (test
// only), started as `<program> --contract-fake-cli <script.jsonl> <record.jsonl> [cli arguments…]`.
//
// It plays the script one step per line and records what it was given, so a test can check what
// the adapter really sent. Script lines (one JSON object each):
//   - {"fake": "header", …}: metadata (source, CLI version, notes); ignored.
//   - {"respond": {"args": [...], "stdout": "...", "stderr": "...", "exit": 0}}: when the CLI
//     arguments equal args exactly (a version probe, say), print and exit; no steps run.
//   - {"stdout": "line"} and {"stderr": "line"}: write one line. In stdout, {{CWD}} becomes the
//     working folder (JSON-escaped), so captured paths point into the test's worktree. In both,
//     {{PAD:n}} becomes n letters, for lines longer than the reader's line limit.
//   - {"stdin": {"contains": ["…", …]}}: wait for a stdin line containing every string.
//   - {"stdinEnd": true}: wait until stdin is closed.
//   - {"sleep": ms}, {"exit": code}, {"hang": true} (wait to be killed).
//   - {"when": {"argsInclude": "…", "argsExclude": "…"}}: the steps after it, up to the next
//     when, run only for a start whose arguments include (or lack) that argument; {} runs them
//     for every start. For CLIs that start one process per turn (Codex resumes a thread with
//     `exec … resume <id>`), so one script can play each turn.
//
// A wait that is not met within 10 s ends the fake with exit code 98 and a reason on stderr, so a
// test fails with a message instead of hanging.
//
// The record file gets {"argv", "cwd", "env", "pid"} first (env names only, never values), then
// {"stdin": line} per line read, then {"stdinEnd": true}. The script format is the one the
// TypeScript contract suite plays (packages/adapters/src/contract/fake-cli.ts), so the recorded
// transcripts are shared.
func RunAsFakeCLI() {
	if len(os.Args) >= 4 && os.Args[1] == Sentinel {
		os.Exit(playScript(os.Args[2], os.Args[3], os.Args[4:]))
	}
}

type respond struct {
	Args   []string `json:"args"`
	Stdout *string  `json:"stdout"`
	Stderr *string  `json:"stderr"`
	Exit   int      `json:"exit"`
}

type when struct {
	ArgsInclude *string `json:"argsInclude"`
	ArgsExclude *string `json:"argsExclude"`
}

type step struct {
	Fake    json.RawMessage `json:"fake"`
	Respond *respond        `json:"respond"`
	Stdout  *string         `json:"stdout"`
	Stderr  *string         `json:"stderr"`
	Stdin   *struct {
		Contains []string `json:"contains"`
	} `json:"stdin"`
	StdinEnd *bool `json:"stdinEnd"`
	Sleep    *int  `json:"sleep"`
	Exit     *int  `json:"exit"`
	Hang     *bool `json:"hang"`
	When     *when `json:"when"`
}

// fake is one start of the fake CLI.
type fake struct {
	args   []string
	record *os.File

	mu      sync.Mutex
	written sync.Mutex
	lines   []string
	ended   bool
	changed chan struct{}
}

func playScript(scriptPath, recordPath string, args []string) int {
	steps, err := readSteps(scriptPath)
	if err != nil {
		fmt.Fprintln(os.Stderr, "fake-cli:", err)
		return 2
	}
	record, err := openRecord(recordPath)
	if err != nil {
		fmt.Fprintln(os.Stderr, "fake-cli:", err)
		return 2
	}
	defer func() { _ = record.Close() }()
	f := &fake{args: args, record: record, changed: make(chan struct{}, 1)}
	cwd, _ := os.Getwd()
	env := os.Environ()
	names := make([]string, 0, len(env))
	for _, entry := range env {
		name, _, _ := strings.Cut(entry, "=")
		names = append(names, name)
	}
	sort.Strings(names)
	f.write(map[string]any{"argv": append([]string{}, args...), "cwd": cwd, "env": names, "pid": os.Getpid()})
	for _, s := range steps {
		if s.Respond != nil && slices.Equal(s.Respond.Args, args) {
			return f.answer(s.Respond)
		}
	}
	go f.readStdin()
	return f.play(steps, cwd)
}

func readSteps(path string) ([]step, error) {
	text, err := readFile(path)
	if err != nil {
		return nil, err
	}
	var steps []step
	for _, line := range strings.Split(string(text), "\n") {
		if strings.TrimSpace(line) == "" {
			continue
		}
		var s step
		if err := json.Unmarshal([]byte(line), &s); err != nil {
			return nil, fmt.Errorf("script line %q: %w", line, err)
		}
		steps = append(steps, s)
	}
	return steps, nil
}

// write records one entry, as one line.
func (f *fake) write(entry map[string]any) {
	var line bytes.Buffer
	enc := json.NewEncoder(&line)
	enc.SetEscapeHTML(false)
	_ = enc.Encode(entry)
	f.written.Lock()
	defer f.written.Unlock()
	_, _ = f.record.Write(line.Bytes())
}

func (f *fake) answer(r *respond) int {
	if r.Stdout != nil {
		_, _ = os.Stdout.WriteString(*r.Stdout)
	}
	if r.Stderr != nil {
		_, _ = os.Stderr.WriteString(*r.Stderr)
	}
	return r.Exit
}

// readStdin records every stdin line, and the end of stdin.
func (f *fake) readStdin() {
	var pending []byte
	buf := make([]byte, 32*1024)
	for {
		n, err := os.Stdin.Read(buf)
		pending = append(pending, buf[:n]...)
		for {
			end := bytes.IndexByte(pending, '\n')
			if end < 0 {
				break
			}
			f.addLine(string(pending[:end]))
			pending = pending[end+1:]
		}
		if err != nil {
			break
		}
	}
	if len(pending) > 0 {
		f.addLine(string(pending))
	}
	// The script can exit as soon as it sees ended, closing the record file.
	f.write(map[string]any{"stdinEnd": true})
	f.mu.Lock()
	f.ended = true
	f.mu.Unlock()
	f.notify()
}

func (f *fake) addLine(line string) {
	f.write(map[string]any{"stdin": line})
	f.mu.Lock()
	f.lines = append(f.lines, line)
	f.mu.Unlock()
	f.notify()
}

func (f *fake) notify() {
	select {
	case f.changed <- struct{}{}:
	default:
	}
}

// until waits for ready, or ends the fake after waitLimit.
func (f *fake) until(ready func() bool, what string) {
	deadline := time.Now().Add(waitLimit)
	for !ready() {
		if time.Now().After(deadline) {
			fmt.Fprintf(os.Stderr, "fake-cli: timed out waiting for %s\n", what)
			os.Exit(98)
		}
		select {
		case <-f.changed:
		case <-time.After(50 * time.Millisecond):
		}
	}
}

func (f *fake) play(steps []step, cwd string) int {
	active := true
	for _, s := range steps {
		if s.When != nil {
			active = (s.When.ArgsInclude == nil || slices.Contains(f.args, *s.When.ArgsInclude)) &&
				(s.When.ArgsExclude == nil || !slices.Contains(f.args, *s.When.ArgsExclude))
			continue
		}
		if !active || s.Fake != nil || s.Respond != nil {
			continue
		}
		if code, done := f.perform(s, cwd); done {
			return code
		}
	}
	return 0
}

var padding = regexp.MustCompile(`\{\{PAD:(\d+)\}\}`)

func pad(text string) string {
	return padding.ReplaceAllStringFunc(text, func(match string) string {
		count, _ := strconv.Atoi(padding.FindStringSubmatch(match)[1])
		return strings.Repeat("a", count)
	})
}

// jsonEscaped is text as it would be written inside a JSON string.
func jsonEscaped(text string) string {
	var out bytes.Buffer
	enc := json.NewEncoder(&out)
	enc.SetEscapeHTML(false)
	_ = enc.Encode(text)
	quoted := strings.TrimSuffix(out.String(), "\n")
	return quoted[1 : len(quoted)-1]
}

// perform plays one step; done is set when the fake ends with code.
func (f *fake) perform(s step, cwd string) (code int, done bool) {
	switch {
	case s.Stdout != nil:
		line := pad(strings.ReplaceAll(*s.Stdout, "{{CWD}}", jsonEscaped(cwd)))
		_, _ = os.Stdout.WriteString(line + "\n")
	case s.Stderr != nil:
		_, _ = os.Stderr.WriteString(pad(*s.Stderr) + "\n")
	case s.Stdin != nil:
		f.awaitLine(s.Stdin.Contains)
	case s.StdinEnd != nil:
		f.until(func() bool { f.mu.Lock(); defer f.mu.Unlock(); return f.ended }, "stdin to close")
	case s.Sleep != nil:
		time.Sleep(time.Duration(*s.Sleep) * time.Millisecond)
	case s.Exit != nil:
		return *s.Exit, true
	default:
		for {
			time.Sleep(time.Minute)
		}
	}
	return 0, false
}

// awaitLine waits for a stdin line holding every wanted text, and forgets it and the lines
// before it.
func (f *fake) awaitLine(wanted []string) {
	found := -1
	f.until(func() bool {
		f.mu.Lock()
		defer f.mu.Unlock()
		found = slices.IndexFunc(f.lines, func(line string) bool {
			return !slices.ContainsFunc(wanted, func(part string) bool { return !strings.Contains(line, part) })
		})
		if found >= 0 {
			f.lines = f.lines[found+1:]
		}
		return found >= 0
	}, fmt.Sprintf("a stdin line with %q", wanted))
}

// openRecord opens the record file for appending, in its own folder.
func openRecord(path string) (*os.File, error) {
	root, err := os.OpenRoot(filepath.Dir(path))
	if err != nil {
		return nil, err
	}
	defer func() { _ = root.Close() }()
	return root.OpenFile(filepath.Base(path), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o600)
}

// readFile reads a file in its own folder.
func readFile(path string) ([]byte, error) {
	root, err := os.OpenRoot(filepath.Dir(path))
	if err != nil {
		return nil, err
	}
	defer func() { _ = root.Close() }()
	return root.ReadFile(filepath.Base(path))
}
