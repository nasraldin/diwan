// Package scan is the machine scan (FR-53, docs/17 §5 C1): which agent tools, Git, code host
// helpers and runtimes are installed on this machine, with their versions and, for agent
// command-line tools, whether they are signed in. The runner sends the result in hello and in
// answer to a scan command.
package scan

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"

	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/runner/program"
)

const versionFlag = "--version"

// MinGitVersion is the oldest Git the runner works with: 2.41 adds --attr-source, which the
// hardened checkout needs (docs/17 §5 C1).
var MinGitVersion = []int{2, 41}

// DefaultTimeout is how long each probe may take.
const DefaultTimeout = 10 * time.Second

// Tool kinds and states, as the server names them.
const (
	kindAgent   = "agent"
	kindGit     = "git"
	kindHelper  = "helper"
	kindRuntime = "runtime"

	statusReady     = "ready"
	statusOutdated  = "outdated"
	statusMissing   = "missing"
	statusSignedIn  = "signed_in"
	statusSignedOut = "signed_out"
)

// Options say how to scan.
type Options struct {
	// Env is the environment the probes run in, as "KEY=value" entries; PATH decides what is
	// installed. This process's own when nil.
	Env []string
	// GOOS is the operating system, runtime.GOOS when empty.
	GOOS string
	// Timeout is how long each probe may take; DefaultTimeout when zero.
	Timeout time.Duration
	// Home is the user's home folder, for credential files (Gemini CLI); the real one when empty.
	Home string
}

// probeContext is what a sign-in probe may use.
type probeContext struct {
	run  func(command string, args ...string) program.Result
	env  []string
	home string
}

// probe is one tool the scan looks for.
type probe struct {
	name string
	kind string
	// commands are the executables to try, in order (`python3`, then `python`).
	commands    []string
	versionArgs []string
	// version picks the version out of the output; the first x.y(.z) when nil.
	version *regexp.Regexp
	// signedIn says whether an agent tool is signed in. It never returns, and the scan never logs,
	// who is signed in.
	signedIn func(command string, c probeContext) bool
}

var semver = regexp.MustCompile(`(\d{1,9}\.\d{1,9}(?:\.\d{1,9})?)`)

var (
	loggedIn    = regexp.MustCompile(`(?i)logged in`)
	notLoggedIn = regexp.MustCompile(`(?i)not logged in`)
	storedLine  = regexp.MustCompile(`(?im)\bstored\s*$`)
)

func exists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}

// probes is what the scan looks for, in the order of the S14 C1 table: agent tools, Git, code
// host helpers, runtimes (docs/17 §5 C1). Sign-in probes read only a yes or no; account names and
// emails the tools print are dropped.
var probes = []probe{
	{
		name: "claude-code", kind: kindAgent, commands: []string{"claude"}, versionArgs: []string{versionFlag},
		// `claude auth status --json` prints JSON with `loggedIn` (Claude Code 2.x).
		signedIn: func(command string, c probeContext) bool {
			var status struct {
				LoggedIn bool `json:"loggedIn"`
			}
			result := c.run(command, "auth", "status", "--json")
			return result.Code == 0 && json.Unmarshal([]byte(result.Stdout), &status) == nil && status.LoggedIn
		},
	},
	{
		name: "codex", kind: kindAgent, commands: []string{"codex"}, versionArgs: []string{versionFlag},
		// `codex login status` exits 0 and prints "Logged in …" when signed in.
		signedIn: func(command string, c probeContext) bool {
			result := c.run(command, "login", "status")
			text := result.Stdout + result.Stderr
			return result.Code == 0 && loggedIn.MatchString(text) && !notLoggedIn.MatchString(text)
		},
	},
	{
		name: "opencode", kind: kindAgent, commands: []string{"opencode"}, versionArgs: []string{versionFlag},
		// `opencode auth list` lists credentials; a stored one means it can call a model.
		signedIn: func(command string, c probeContext) bool {
			result := c.run(command, "auth", "list")
			return result.Code == 0 && storedLine.MatchString(result.Stdout)
		},
	},
	{
		name: "gemini-cli", kind: kindAgent, commands: []string{"gemini"}, versionArgs: []string{versionFlag},
		// Gemini CLI has no status command: Google sign-in leaves ~/.gemini/oauth_creds.json,
		// and an API key comes from GEMINI_API_KEY.
		signedIn: func(_ string, c probeContext) bool {
			return lookupEnv(c.env, "GEMINI_API_KEY", "") != "" || exists(filepath.Join(c.home, ".gemini", "oauth_creds.json"))
		},
	},
	{name: "git", kind: kindGit, commands: []string{"git"}, versionArgs: []string{versionFlag}},
	{name: "gh", kind: kindHelper, commands: []string{"gh"}, versionArgs: []string{versionFlag}},
	{name: "glab", kind: kindHelper, commands: []string{"glab"}, versionArgs: []string{versionFlag}},
	{name: "node", kind: kindRuntime, commands: []string{"node"}, versionArgs: []string{versionFlag}},
	{name: "pnpm", kind: kindRuntime, commands: []string{"pnpm"}, versionArgs: []string{versionFlag}},
	{name: "python", kind: kindRuntime, commands: []string{"python3", "python"}, versionArgs: []string{versionFlag}},
	{name: "dotnet", kind: kindRuntime, commands: []string{"dotnet"}, versionArgs: []string{versionFlag}},
	{
		name: "swift", kind: kindRuntime, commands: []string{"swift"}, versionArgs: []string{versionFlag},
		// "swift-driver version: 1.168.6 Apple Swift version 6.4.2 …": the second one is Swift's.
		version: regexp.MustCompile(`Swift version (\d+\.\d+(?:\.\d+)?)`),
	},
}

// XcodeStubs are the programs that, on macOS with no developer folder set, open the "install
// developer tools" dialog instead of running. Asking `xcode-select -p` first never opens it.
var XcodeStubs = map[string]bool{
	"/usr/bin/git":     true,
	"/usr/bin/swift":   true,
	"/usr/bin/python3": true,
}

// lookupEnv is the value of key in env ("KEY=value" entries), or "". Keys are not case sensitive
// on Windows.
func lookupEnv(env []string, key, goos string) string {
	for _, entry := range env {
		name, value, found := strings.Cut(entry, "=")
		if !found {
			continue
		}
		if name == key || (goos == "windows" && strings.EqualFold(name, key)) {
			return value
		}
	}
	return ""
}

// Which finds an executable on PATH, like `which`; "" when there is none.
func Which(command string, env []string, goos string) string {
	extensions := []string{""}
	if goos == "windows" {
		pathext := lookupEnv(env, "PATHEXT", goos)
		if pathext == "" {
			pathext = ".EXE;.CMD;.BAT"
		}
		extensions = strings.Split(pathext, ";")
	}
	for _, folder := range filepath.SplitList(lookupEnv(env, "PATH", goos)) {
		if folder == "" {
			continue
		}
		for _, extension := range extensions {
			candidate := filepath.Join(folder, command+extension)
			if isExecutable(candidate, goos) {
				return candidate
			}
		}
	}
	return ""
}

func isExecutable(path, goos string) bool {
	info, err := os.Stat(path)
	if err != nil || info.IsDir() {
		return false
	}
	return goos == "windows" || info.Mode().Perm()&0o111 != 0
}

// AtLeast reports whether a dotted version ("2.40.9") is at least minimum ([]int{2, 41}). A
// version that is not numbers is not at least anything.
func AtLeast(version string, minimum []int) bool {
	parts := strings.Split(version, ".")
	for i, need := range minimum {
		have := 0
		if i < len(parts) {
			n, err := strconv.Atoi(parts[i])
			if err != nil {
				return false
			}
			have = n
		}
		if have != need {
			return have > need
		}
	}
	return true
}

// Scanner is a scan with fixed options, in the form the daemon takes (its Scan option).
func Scanner(opts Options) func(context.Context) ([]*domainv1.RunnerTool, error) {
	return func(ctx context.Context) ([]*domainv1.RunnerTool, error) { return Tools(ctx, opts), nil }
}

// Tools is every tool in the table, installed or not, with its version and, for agent tools,
// whether it is signed in. Probes run in parallel, without standard input, each with a timeout; a
// probe that hangs or fails counts as missing or signed out, never as an error of the scan.
func Tools(ctx context.Context, opts Options) []*domainv1.RunnerTool {
	s := scanner{goos: opts.GOOS, home: opts.Home, timeout: opts.Timeout}
	if s.goos == "" {
		s.goos = runtime.GOOS
	}
	if s.timeout <= 0 {
		s.timeout = DefaultTimeout
	}
	if s.home == "" {
		s.home, _ = os.UserHomeDir()
	}
	env := opts.Env
	if env == nil {
		env = os.Environ()
	}
	s.env = append(append([]string{}, env...), "TERM=dumb", "CI=1")
	s.ctx = ctx
	s.developerDir = sync.OnceValue(func() bool { return s.run("xcode-select", "-p").Code == 0 })

	tools := make([]*domainv1.RunnerTool, len(probes))
	var wg sync.WaitGroup
	for i := range probes {
		wg.Add(1)
		go func() {
			defer wg.Done()
			tools[i] = s.scan(probes[i])
		}()
	}
	wg.Wait()
	return tools
}

type scanner struct {
	ctx          context.Context
	env          []string
	goos         string
	home         string
	timeout      time.Duration
	developerDir func() bool
}

func (s *scanner) run(command string, args ...string) program.Result {
	return program.Run(s.ctx, command, args, program.Options{Env: s.env, Timeout: s.timeout})
}

func (s *scanner) scan(p probe) *domainv1.RunnerTool {
	for _, command := range p.commands {
		path := Which(command, s.env, s.goos)
		if path == "" {
			continue
		}
		if tool := s.toolAt(p, path); tool != nil {
			return tool
		}
	}
	return &domainv1.RunnerTool{Name: p.name, Kind: p.kind, Status: statusMissing}
}

func (s *scanner) toolAt(p probe, path string) *domainv1.RunnerTool {
	if s.goos == "darwin" && XcodeStubs[path] && !s.developerDir() {
		return nil
	}
	result := s.run(path, p.versionArgs...)
	if result.Missing || result.Code != 0 {
		return nil
	}
	pattern := p.version
	if pattern == nil {
		pattern = semver
	}
	match := pattern.FindStringSubmatch(result.Stdout + "\n" + result.Stderr)
	if match == nil {
		return nil
	}
	version := match[1]
	tool := &domainv1.RunnerTool{Name: p.name, Kind: p.kind, Version: &version, Status: statusReady}
	switch {
	case p.signedIn != nil:
		tool.SignedIn = p.signedIn(path, probeContext{run: s.run, env: s.env, home: s.home})
		tool.Status = statusSignedOut
		if tool.SignedIn {
			tool.Status = statusSignedIn
		}
	case p.name == "git" && !AtLeast(version, MinGitVersion):
		tool.Status = statusOutdated
	}
	return tool
}
