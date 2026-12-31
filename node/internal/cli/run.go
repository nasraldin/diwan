package cli

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"google.golang.org/protobuf/reflect/protoreflect"

	"node/internal/brand"
	"node/internal/local"
)

//go:generate node ../../../scripts/go/brand.mjs

// ExecutableName identifies the program in help and diagnostics.
const ExecutableName = brand.ExecutableName

const usageText = "Usage: " + ExecutableName + ` <command>

  help, -h, --help           show this help
  version, -v, --version     print the version
  serve [--config <file>]    run the node (what the service runs)
  serve --external           run the Compose API (DATABASE_URL, the published port)
  healthcheck                exit 0 when GET /v1/health on this machine is 200
  runner enroll --server <url> --token <dwe_…> [--home <folder>] [--name <name>] [--key-store keychain|file]
                             register this machine as a runner of a server
  runner start [--home <folder>] [--authorize-run <absolute-path>] [--max-concurrency <n>] [--log-level <level>]
                             keep this machine connected and run what the server sends
  runner attach --server <url> --home <folder>
                             connect the local runner using an enrollment token on standard input
  configure-desktop --port <n> --rp-id <host> --origin <url>
                             configure an installed node for this desktop
  install [--bundle <dir>] [--port <n>] [--rp-id <host>] [--origin <url>]
                             install the node as this system's service and start it
  upgrade <program>          replace the installed program, keeping the data; the previous one
                             comes back when the new one does not start
  uninstall [--purge]        remove the service and the program; --purge removes the data too
  mcp [--addr <url>] [--token <access>]
                             serve each API method as an MCP tool on standard input and output

Offline (work with the node stopped):
  start | stop | status      control and inspect the installed service
  logs [--file <name>]       print a log from the data folder (default node.log)
  doctor                     report installation, records and logs from disk

API (one command per schema method; --json required for script output):
  <service.method> [--addr <url>] [--token <access>] [--input <json|->] --json
                             call the installed node over its socket or pipe unless --addr
                             is given; input defaults to {}; token from APP_ACCESS_TOKEN
`

// Usage is the full command help.
func Usage() string { return usageText }

// Env is what Run needs from the surrounding program (serve and packaging stay in cmd).
type Env struct {
	Stdout, Stderr io.Writer
	// Installation overrides service.Here for tests; nil uses the real one.
	Installation *Installation
}

// Run executes one CLI invocation of an offline or method command. Packaging commands
// (version, serve, install, upgrade, uninstall) stay in cmd/appnode. Exit codes: 0 ok,
// 1 failure, 2 usage.
func Run(ctx context.Context, args []string, env Env) int {
	if env.Stdout == nil {
		env.Stdout = io.Discard
	}
	if env.Stderr == nil {
		env.Stderr = io.Discard
	}
	if len(args) == 0 {
		_, _ = io.WriteString(env.Stderr, usageText)
		return 2
	}
	cmd, rest := args[0], args[1:]
	switch cmd {
	case "status":
		return runStatus(ctx, rest, env)
	case "start":
		return runStart(ctx, rest, env)
	case "stop":
		return runStop(ctx, rest, env)
	case "logs":
		return runLogs(rest, env)
	case "doctor":
		return runDoctor(ctx, rest, env)
	}
	if m := MethodByCommand(cmd); m != nil {
		return runMethod(ctx, cmd, m, rest, env)
	}
	_, _ = io.WriteString(env.Stderr, usageText)
	return 2
}

// Handles is true when Run owns this command (offline or a schema method).
func Handles(cmd string) bool {
	switch cmd {
	case "status", "start", "stop", "logs", "doctor":
		return true
	}
	return MethodByCommand(cmd) != nil
}

type usageError struct{ err error }

func (u usageError) Error() string { return u.err.Error() }

func parse(fs *flag.FlagSet, args []string, want int) ([]string, error) {
	fs.SetOutput(io.Discard)
	if err := fs.Parse(args); err != nil {
		return nil, usageError{err}
	}
	if want >= 0 && fs.NArg() != want {
		return nil, usageError{fmt.Errorf("want %s argument(s), got %d", strconv.Itoa(want), fs.NArg())}
	}
	return fs.Args(), nil
}

func runStatus(ctx context.Context, args []string, env Env) int {
	if _, err := parse(flag.NewFlagSet("status", flag.ContinueOnError), args, 0); err != nil {
		return usageFail(env, "status", err)
	}
	h, err := Status(ctx, env.Installation)
	if err != nil {
		return fail(env, "status", err)
	}
	if err := writeJSON(env.Stdout, h); err != nil {
		return fail(env, "status", err)
	}
	return 0
}

func runStart(ctx context.Context, args []string, env Env) int {
	if _, err := parse(flag.NewFlagSet("start", flag.ContinueOnError), args, 0); err != nil {
		return usageFail(env, "start", err)
	}
	h, err := Start(ctx, env.Installation)
	if err != nil {
		return fail(env, "start", err)
	}
	if err := writeJSON(env.Stdout, h); err != nil {
		return fail(env, "start", err)
	}
	return 0
}

func runStop(ctx context.Context, args []string, env Env) int {
	if _, err := parse(flag.NewFlagSet("stop", flag.ContinueOnError), args, 0); err != nil {
		return usageFail(env, "stop", err)
	}
	if err := Stop(ctx, env.Installation); err != nil {
		return fail(env, "stop", err)
	}
	return 0
}

func runLogs(args []string, env Env) int {
	fs := flag.NewFlagSet("logs", flag.ContinueOnError)
	file := fs.String("file", "node.log", "log file under the data folder's logs/")
	if _, err := parse(fs, args, 0); err != nil {
		return usageFail(env, "logs", err)
	}
	if err := Logs(env.Installation, env.Stdout, *file); err != nil {
		return fail(env, "logs", err)
	}
	return 0
}

func runDoctor(ctx context.Context, args []string, env Env) int {
	if _, err := parse(flag.NewFlagSet("doctor", flag.ContinueOnError), args, 0); err != nil {
		return usageFail(env, "doctor", err)
	}
	rep, err := Doctor(ctx, env.Installation)
	if err != nil {
		return fail(env, "doctor", err)
	}
	if err := writeJSON(env.Stdout, rep); err != nil {
		return fail(env, "doctor", err)
	}
	return 0
}

func runMethod(ctx context.Context, name string, m protoreflect.MethodDescriptor, rest []string, env Env) int {
	fs := flag.NewFlagSet(name, flag.ContinueOnError)
	addr := fs.String("addr", "", "node HTTP origin (http://127.0.0.1:port)")
	token := fs.String("token", "", "access token (or APP_ACCESS_TOKEN)")
	input := fs.String("input", "", "request JSON, or - for stdin (default {})")
	asJSON := fs.Bool("json", false, "print the response as JSON (validated against the schema)")
	if _, err := parse(fs, rest, 0); err != nil {
		return usageFail(env, name, err)
	}
	if !*asJSON {
		return usageFail(env, name, usageError{fmt.Errorf("--json is required (script output must validate against the schema)")})
	}
	base, client, err := NodeEndpoint(*addr, env.Installation)
	if err != nil {
		return fail(env, name, err)
	}
	defer client.CloseIdleConnections()
	body, err := readInput(*input)
	if err != nil {
		return fail(env, name, err)
	}
	raw, err := Call(ctx, m, CallOptions{BaseURL: base, HTTP: client, Token: *token, Input: body})
	if err != nil {
		return fail(env, name, err)
	}
	if _, err := env.Stdout.Write(append(raw, '\n')); err != nil {
		return fail(env, name, err)
	}
	return 0
}

// NodeEndpoint connects both CLI and MCP to the installed local socket or pipe.
// Only an explicit --addr selects a network origin.
func NodeEndpoint(addr string, in *Installation) (string, *http.Client, error) {
	const timeout = 30 * time.Second
	if addr = strings.TrimSpace(addr); addr != "" {
		return strings.TrimRight(addr, "/"), &http.Client{Timeout: timeout}, nil
	}
	inst, err := installation(in)
	if err != nil {
		return "", nil, err
	}
	cfg, err := inst.Paths.StartupConfig("")
	if errors.Is(err, os.ErrNotExist) {
		return "", nil, errors.New("no local node configuration found (pass --addr or install the node)")
	}
	if err != nil {
		return "", nil, err
	}
	endpoint, err := local.Parse(cfg.Local)
	if err != nil {
		return "", nil, err
	}
	return local.BaseURL(), local.Client(endpoint, timeout), nil
}

func readInput(flag string) ([]byte, error) {
	switch flag {
	case "":
		return nil, nil
	case "-":
		return io.ReadAll(os.Stdin)
	default:
		return []byte(flag), nil
	}
}

func usageFail(env Env, cmd string, err error) int {
	var u usageError
	if errors.As(err, &u) {
		_, _ = fmt.Fprintf(env.Stderr, ExecutableName+" %s: %v\n\n%s", cmd, u.err, usageText)
	} else {
		_, _ = fmt.Fprintf(env.Stderr, ExecutableName+" %s: %v\n\n%s", cmd, err, usageText)
	}
	return 2
}

func fail(env Env, cmd string, err error) int {
	_, _ = fmt.Fprintf(env.Stderr, ExecutableName+" %s: %v\n", cmd, err)
	return 1
}
