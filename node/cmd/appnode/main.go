// Command appnode is the node: one program with the server, runner and command-line roles
// (ADR-0023). The name people type comes from the brand configuration when the node is packaged
// (ADR-0022), so this folder keeps a neutral name.
//
// The server role is `serve`; packaging commands install it as the system's service (DIW-970).
// Offline and API commands live in node/internal/cli (DIW-971).
// `mcp` serves those methods as tools on standard input and output (DIW-972).
// The runner role is `runner`: it enrols this machine with a server and keeps it connected.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"

	"node/internal/cli"
	"node/internal/supervisor/service"
)

// version is set at build time with -ldflags "-X main.version=…"; "dev" otherwise.
var version = "dev"

const configureDesktop = "configure-desktop"

const packagingUsage = `Usage: appnode <command>

  version                    print the version
  serve [--config <file>]    run the node (what the service runs)
  serve --external           run the Compose API (DATABASE_URL, the published port)
  healthcheck                exit 0 when GET /v1/health on this machine is 200
  runner enroll --server <url> --token <dwe_…> [--home <folder>] [--name <name>] [--key-store keychain|file]
                             register this machine as a runner of a server
  runner start [--home <folder>] [--max-concurrency <n>] [--log-level <level>]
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

Offline and API commands: appnode status|start|stop|logs|doctor|<service.method> …
`

func main() {
	os.Exit(run(os.Args[1:], os.Stdout, os.Stderr))
}

// run executes one invocation and returns the exit code: 0 on success, 1 when the command
// failed, 2 for a command or flag it does not know.
func run(args []string, stdout, stderr io.Writer) int {
	if len(args) == 0 {
		_, _ = io.WriteString(stderr, cli.Usage())
		return 2
	}
	if args[0] == "desktop-machine" {
		if !desktopMachineCommand(args[1:]) {
			return 2
		}
		if err := os.Unsetenv("APPNODE_ROOT"); err != nil {
			return 1
		}
		args = args[1:]
	}
	cmd, rest := args[0], args[1:]
	if cmd == "version" && len(rest) == 0 {
		_, _ = fmt.Fprintln(stdout, version)
		return 0
	}
	if code, handled := packagingCommand(cmd, rest, stdout, stderr); handled {
		return code
	}
	if cli.Handles(cmd) {
		ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
		defer stop()
		return cli.Run(ctx, args, cli.Env{Stdout: stdout, Stderr: stderr})
	}
	commands := map[string]func(ctx context.Context, args []string, stdout io.Writer) error{
		"serve": serveCommand, "runner": runnerCommand, "install": installCommand, "upgrade": upgradeCommand,
		"uninstall": uninstallCommand, configureDesktop: configureDesktopCommand,
	}
	fn, ok := commands[cmd]
	if !ok {
		_, _ = io.WriteString(stderr, cli.Usage())
		return 2
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := fn(ctx, rest, stdout); err != nil {
		var u usageError
		if errors.As(err, &u) {
			_, _ = fmt.Fprintf(stderr, "appnode %s: %v\n\n%s", cmd, u.err, packagingUsage)
			return 2
		}
		_, _ = fmt.Fprintf(stderr, "appnode %s: %v\n", cmd, err)
		return 1
	}
	return 0
}

// packagingCommand runs mcp and healthcheck, which sit outside the packaging command map.
func packagingCommand(cmd string, rest []string, stdout, stderr io.Writer) (code int, handled bool) {
	switch cmd {
	case "mcp":
		ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
		defer stop()
		if err := mcpCommand(ctx, rest, stdout); err != nil {
			var u usageError
			if errors.As(err, &u) {
				_, _ = fmt.Fprintf(stderr, "appnode mcp: %v\n\n%s", u.err, packagingUsage)
				return 2, true
			}
			_, _ = fmt.Fprintf(stderr, "appnode mcp: %v\n", err)
			return 1, true
		}
		return 0, true
	case "healthcheck":
		if len(rest) != 0 {
			_, _ = io.WriteString(stderr, packagingUsage)
			return 2, true
		}
		return healthcheck(), true
	default:
		return 0, false
	}
}

type usageError struct{ err error }

func (u usageError) Error() string { return u.err.Error() }

// parse parses flags, refusing extra arguments beyond want.
func parse(fs *flag.FlagSet, args []string, want int) ([]string, error) {
	fs.SetOutput(io.Discard)
	if err := fs.Parse(args); err != nil {
		return nil, usageError{err}
	}
	if fs.NArg() != want {
		return nil, usageError{fmt.Errorf("want %s argument(s), got %d", strconv.Itoa(want), fs.NArg())}
	}
	return fs.Args(), nil
}

// originList is repeatable --origin.
type originList []string

func (o *originList) String() string { return strings.Join(*o, ",") }

func (o *originList) Set(value string) error {
	if value == "" {
		return fmt.Errorf("empty origin")
	}
	*o = append(*o, value)
	return nil
}

func printJSON(w io.Writer, v any) error {
	enc := json.NewEncoder(w)
	enc.SetIndent("", "  ")
	return enc.Encode(v)
}

func installCommand(ctx context.Context, args []string, stdout io.Writer) error {
	return desktopInstall(ctx, "install", args, stdout)
}

func configureDesktopCommand(ctx context.Context, args []string, stdout io.Writer) error {
	return desktopInstall(ctx, configureDesktop, args, stdout)
}

func desktopInstall(ctx context.Context, command string, args []string, stdout io.Writer) error {
	fs := flag.NewFlagSet(command, flag.ContinueOnError)
	bundle := fs.String("bundle", "", "folder of archives for a machine with no network")
	port := fs.Int("port", 0, "optional API port on 127.0.0.1; 0 means local socket only")
	rpID := fs.String("rp-id", "", "WebAuthn relying party id (a host name)")
	sid := fs.String("desktop-user-sid", "", "installing desktop user on Windows")
	var origins originList
	fs.Var(&origins, "origin", "WebAuthn origin (repeat for each)")
	if _, err := parse(fs, args, 0); err != nil {
		return err
	}
	in, err := service.Here()
	if err != nil {
		return err
	}
	action := in.Install
	if command == configureDesktop {
		action = in.ConfigureDesktop
	}
	h, err := action(ctx, service.InstallOptions{
		DesktopUserSID: *sid, Bundle: *bundle, Port: *port, RPID: *rpID, Origins: origins,
	})
	if perr := printJSON(stdout, h); perr != nil && err == nil {
		err = perr
	}
	return err
}

func upgradeCommand(ctx context.Context, args []string, stdout io.Writer) error {
	rest, err := parse(flag.NewFlagSet("upgrade", flag.ContinueOnError), args, 1)
	if err != nil {
		return err
	}
	in, err := service.Here()
	if err != nil {
		return err
	}
	h, err := in.Upgrade(ctx, rest[0])
	if err != nil {
		_ = printJSON(stdout, in.Status(ctx))
		return err
	}
	return printJSON(stdout, h)
}

func uninstallCommand(ctx context.Context, args []string, _ io.Writer) error {
	fs := flag.NewFlagSet("uninstall", flag.ContinueOnError)
	purge := fs.Bool("purge", false, "remove the data too")
	if _, err := parse(fs, args, 0); err != nil {
		return err
	}
	in, err := service.Here()
	if err != nil {
		return err
	}
	return in.Uninstall(ctx, *purge)
}

func desktopMachineCommand(args []string) bool {
	for _, arg := range args {
		switch arg {
		case "install", configureDesktop, "start":
			return true
		default:
			return false
		}
	}
	return false
}
