package adapters

import (
	"context"
	"iter"
	"runtime"
	"strings"
	"time"

	"node/internal/adapters/process"
)

// BaseEnvAllowlist is the variables every agent process gets from the runner's environment, when
// set: what a CLI needs to find its tools, its home and its locale. Anything else (tokens, cloud
// credentials, the runner's own settings) stays out unless an adapter asks for it by name.
var BaseEnvAllowlist = []string{
	"PATH",
	"HOME",
	"USER",
	"LOGNAME",
	"SHELL",
	"LANG",
	"LC_ALL",
	"LC_CTYPE",
	"TERM",
	"TMPDIR",
	"TZ",
	"XDG_CONFIG_HOME",
	"XDG_DATA_HOME",
	"XDG_CACHE_HOME",
	"XDG_STATE_HOME",
	"XDG_RUNTIME_DIR",
}

// AgentEnvironment is the agent's environment: the allow-listed variables of source (the
// runner's environment as "KEY=value" entries), then the run's own values on top. Names are not
// case sensitive on Windows.
func AgentEnvironment(source, allowlist []string, extra map[string]string) map[string]string {
	env := map[string]string{}
	for _, name := range append(append([]string{}, BaseEnvAllowlist...), allowlist...) {
		if value, ok := lookup(source, name); ok {
			env[name] = value
		}
	}
	for name, value := range extra {
		env[name] = value
	}
	return env
}

func lookup(source []string, name string) (string, bool) {
	for _, entry := range source {
		key, value, found := strings.Cut(entry, "=")
		if found && (key == name || (runtime.GOOS == "windows" && strings.EqualFold(key, name))) {
			return value, true
		}
	}
	return "", false
}

// Info is what Detect found on this machine.
type Info struct {
	ID        string
	Installed bool
	// Version is the agent CLI's version, empty when it is not installed.
	Version  string
	SignedIn bool
}

// RunSpec is what an adapter needs to know of the task it runs. The runner holds the rest.
type RunSpec struct {
	RunID  string
	Prompt string
}

// RunContext is what the runner gives an adapter for one run.
type RunContext struct {
	// Workdir is the run's sandbox (git worktree). The agent must not write outside it.
	Workdir string
	// Env is the whole environment for the agent process: an allow-list of the runner's
	// variables (BaseEnvAllowlist plus the adapter's EnvAllowlist) and the run's secrets from
	// the machine's keychain. Never the runner's full environment, so nothing the runner holds
	// leaks into the agent by accident. Pass it as is; never log it.
	Env map[string]string
	// Output takes raw output for the run log. Secret values are redacted by the runner before
	// writing, one call at a time. It returns when the log has room, so a slow disk slows the
	// agent instead of filling memory (the agent then blocks on its own stdout).
	Output func(stream process.Stream, line string) error
	// Redact is the text with every secret value of this run replaced, as the runner redacts
	// events. Events are redacted again by the runner and then shortened, which is safe; but
	// an adapter that shortens or cuts agent output itself (a stderr excerpt, say) must redact
	// the whole text first and cut the redacted result, never the other way round: a cut
	// through a secret leaves a fragment no later redaction can recognise.
	Redact func(text string) string
	// Register takes every agent process the adapter starts for this run, as soon as it is
	// started. When the run ends, the runner terminates each registered process group itself,
	// so the run only counts as cleanly ended when they are confirmed gone, even if the
	// adapter's own cleanup fails or hangs. *process.Agent implements Stoppable; a test can
	// register its own.
	Register func(agent Stoppable)
}

// Stoppable is a process group the runner can end. *process.Agent implements it.
type Stoppable interface {
	Terminate(grace time.Duration) (process.ExitStatus, error)
}

// Stream is the events of a run, in order. The run does its work as the stream is read, and
// stops when the reader does. A non-nil error ends the stream: it is the stream throwing, which
// the runner records as a failed run.
type Stream = iter.Seq2[Event, error]

// Adapter is one agent CLI behind a uniform interface (docs/03 §2.5, docs/06 §3).
//
// The lifecycle the runner relies on:
//   - Start returns the events as the agent works. The stream ends when the agent process has
//     exited. Its last event should be Finished; a stream that ends without one, or fails, is
//     recorded by the runner as failed.
//   - Send delivers an answer or a redirect to the running agent.
//   - Stop cancels: the adapter ends the process (process.Agent.Terminate), then yields
//     Finished with outcome "cancelled" and ends the stream.
//   - Pause asks the agent to stop at a safe point so the run can continue later from its
//     checkpoint; the stream then ends without Finished.
//   - Pause and Stop may arrive before the agent process has started; the adapter honours them
//     once it has. The run's context is cancelled on stop too.
//   - Send, Pause and Stop for a run the adapter does not know fail.
//   - The agent gets only RunContext.Env; adapters list the extra variables their CLI needs in
//     EnvAllowlist (its config folder, say), never secrets of their own.
type Adapter interface {
	// ID is claude-code, codex, opencode, gemini-cli, …
	ID() string
	// Version is the adapter's own version, pinned per runner and shown in Agents › Runners.
	Version() string
	// EnvAllowlist is the extra runner environment variables the agent CLI needs, beyond
	// BaseEnvAllowlist.
	EnvAllowlist() []string
	// Detect reports what is installed on this machine. It never fails.
	Detect(ctx context.Context) Info
	// Start begins a run. Nothing is started until the stream is read; ctx ends the run now
	// (stop, or the runner shutting down after its grace period) and may end before the agent
	// process exists. It fails when the run is already going.
	Start(ctx context.Context, spec RunSpec, rc RunContext) (Stream, error)
	Send(runID, message string) error
	Pause(runID string) error
	Stop(runID string) error
}
