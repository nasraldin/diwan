// Command appnode is the node: one program with the server, runner and command-line roles
// (ADR-0023). The name people type comes from the brand configuration when the node is packaged
// (ADR-0022), so this folder keeps a neutral name.
//
// The server role is `serve`; the commands below install it as the system's service (DIW-970).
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
	"syscall"

	"node/internal/supervisor/service"
)

// version is set at build time with -ldflags "-X main.version=…"; "dev" otherwise.
var version = "dev"

const usage = `Usage: appnode <command>

  version                    print the version
  serve [--config <file>]    run the node (what the service runs)
  install [--bundle <dir>] [--port <n>]
                             install the node as this system's service and start it
  upgrade <program>          replace the installed program, keeping the data; the previous one
                             comes back when the new one does not start
  start | stop               start or stop the installed service
  status                     what the service manager and the node say
  uninstall [--purge]        remove the service and the program; --purge removes the data too
`

func main() {
	os.Exit(run(os.Args[1:], os.Stdout, os.Stderr))
}

// run executes one invocation and returns the exit code: 0 on success, 1 when the command
// failed, 2 for a command or flag it does not know.
func run(args []string, stdout, stderr io.Writer) int {
	if len(args) == 0 {
		_, _ = io.WriteString(stderr, usage)
		return 2
	}
	cmd, rest := args[0], args[1:]
	if cmd == "version" && len(rest) == 0 {
		// A failed write to standard output has nowhere better to be reported.
		_, _ = fmt.Fprintln(stdout, version)
		return 0
	}
	commands := map[string]func(ctx context.Context, args []string, stdout io.Writer) error{
		"serve": serveCommand, "install": installCommand, "upgrade": upgradeCommand,
		"start": startCommand, "stop": stopCommand, "status": statusCommand, "uninstall": uninstallCommand,
	}
	fn, ok := commands[cmd]
	if !ok {
		_, _ = io.WriteString(stderr, usage)
		return 2
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := fn(ctx, rest, stdout); err != nil {
		var u usageError
		if errors.As(err, &u) {
			_, _ = fmt.Fprintf(stderr, "appnode %s: %v\n\n%s", cmd, u.err, usage)
			return 2
		}
		_, _ = fmt.Fprintf(stderr, "appnode %s: %v\n", cmd, err)
		return 1
	}
	return 0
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

func printJSON(w io.Writer, v any) error {
	enc := json.NewEncoder(w)
	enc.SetIndent("", "  ")
	return enc.Encode(v)
}

func installCommand(ctx context.Context, args []string, stdout io.Writer) error {
	fs := flag.NewFlagSet("install", flag.ContinueOnError)
	bundle := fs.String("bundle", "", "folder of archives for a machine with no network")
	port := fs.Int("port", 0, "optional API port on 127.0.0.1; 0 means local socket only")
	if _, err := parse(fs, args, 0); err != nil {
		return err
	}
	in, err := service.Here()
	if err != nil {
		return err
	}
	h, err := in.Install(ctx, service.InstallOptions{Bundle: *bundle, Port: *port})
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

func startCommand(ctx context.Context, args []string, stdout io.Writer) error {
	if _, err := parse(flag.NewFlagSet("start", flag.ContinueOnError), args, 0); err != nil {
		return err
	}
	in, err := service.Here()
	if err != nil {
		return err
	}
	h, err := in.Start(ctx)
	if err != nil {
		return err
	}
	return printJSON(stdout, h)
}

func stopCommand(ctx context.Context, args []string, _ io.Writer) error {
	if _, err := parse(flag.NewFlagSet("stop", flag.ContinueOnError), args, 0); err != nil {
		return err
	}
	in, err := service.Here()
	if err != nil {
		return err
	}
	return in.Stop(ctx)
}

func statusCommand(ctx context.Context, args []string, stdout io.Writer) error {
	if _, err := parse(flag.NewFlagSet("status", flag.ContinueOnError), args, 0); err != nil {
		return err
	}
	in, err := service.Here()
	if err != nil {
		return err
	}
	return printJSON(stdout, in.Status(ctx))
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
