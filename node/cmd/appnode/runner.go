package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"node/internal/adapters"
	"node/internal/adapters/claudecode"
	"node/internal/adapters/codex"
	"node/internal/runner"
	"node/internal/runner/keystore"
	"node/internal/runner/runmgr"
	"node/internal/runner/scan"
	"node/internal/runner/wsclient"
	"node/internal/supervisor/service"
)

// stopTimeout is how long a stopping runner waits for its runs to checkpoint.
const stopTimeout = 30 * time.Second

// runnerCommand is the runner role: `runner enroll` registers this machine with a server and
// `runner start` keeps it connected, running what the server sends.
func runnerCommand(ctx context.Context, args []string, stdout io.Writer) error {
	if len(args) == 0 {
		return usageError{errors.New("expected enroll, start or attach")}
	}
	switch args[0] {
	case "attach":
		return attachRunner(ctx, args[1:], os.Stdin)
	case "enroll":
		return runnerEnroll(ctx, args[1:], stdout)
	case "start":
		return runnerStart(ctx, args[1:], os.Stderr)
	}
	return usageError{fmt.Errorf("unknown command %q", args[0])}
}

func runnerEnroll(ctx context.Context, args []string, stdout io.Writer) error {
	fs := flag.NewFlagSet("runner enroll", flag.ContinueOnError)
	server := fs.String("server", "", "the server's URL, e.g. http://server.example.ts.net:4310")
	token := fs.String("token", "", "the one-time enrolment token (dwe_…)")
	homeFolder := fs.String("home", "", "the home folder (~/Diwan by default)")
	name := fs.String("name", "", "this machine's name (its host name by default)")
	store := fs.String("key-store", string(keystore.Keychain), "keychain, or file for a headless machine only you can sign in to")
	if _, err := parse(fs, args, 0); err != nil {
		return err
	}
	if *server == "" || *token == "" {
		return usageError{errors.New("--server and --token are required")}
	}
	kind := keystore.Kind(*store)
	if kind != keystore.Keychain && kind != keystore.File {
		return usageError{errors.New("--key-store must be keychain or file")}
	}
	enrolled, err := runner.Enroll(ctx, runner.EnrollOptions{
		ServerURL: *server, Token: *token, Home: *homeFolder, Name: *name, KeyStore: kind,
	})
	if err != nil {
		return err
	}
	_, err = fmt.Fprintf(stdout, "Enrolled %s (%s). Home folder: %s\n", enrolled.Runner.Name, enrolled.Runner.Id, enrolled.Home.Root)
	return err
}

// runnerStart runs the daemon until ctx ends, logging to logs.
func runnerStart(ctx context.Context, args []string, logs io.Writer) error {
	fs := flag.NewFlagSet("runner start", flag.ContinueOnError)
	homeFolder := fs.String("home", "", "the home folder (~/Diwan by default)")
	authorizer := fs.String("authorize-run", os.Getenv("DIWAN_RUN_AUTHORIZER"), "absolute path of the device owner's per-attempt authorization program")
	localNode := fs.Bool("local-node", false, "use the installed node socket for the runner channel")
	concurrency := fs.Int("max-concurrency", 0, "how many runs at once (2 by default)")
	level := fs.String("log-level", "info", "debug, info, warn or error")
	if _, err := parse(fs, args, 0); err != nil {
		return err
	}
	var logLevel slog.Level
	if err := logLevel.UnmarshalText([]byte(*level)); err != nil {
		return usageError{errors.New("--log-level must be debug, info, warn or error")}
	}
	if *concurrency < 0 {
		return usageError{errors.New("--max-concurrency must be a whole number of at least 1")}
	}
	if *authorizer != "" && !filepath.IsAbs(*authorizer) {
		return usageError{errors.New("--authorize-run requires an absolute executable path")}
	}
	var dial wsclient.DialContext
	if *localNode {
		in, err := service.Here()
		if err != nil {
			return err
		}
		cfg, err := service.ReadConfig(in.Paths.ConfigFile())
		if err != nil {
			return err
		}
		dial = desktopDial(cfg)
	}
	return runMachine(ctx, *homeFolder, *concurrency, slog.New(slog.NewTextHandler(logs, &slog.HandlerOptions{Level: logLevel})), dial, *authorizer)
}

func runMachine(ctx context.Context, dir string, concurrency int, logger *slog.Logger, dial wsclient.DialContext, authorizer string) error {
	environ := os.Environ
	if dial != nil && runtime.GOOS != "windows" {
		environ = desktopAgentEnvironment
	}
	daemon, err := runner.Start(ctx, runner.Options{
		AuthorizerPath: authorizer, Version: version, Home: dir, MaxConcurrency: concurrency, DialContext: dial,
		Scan:   scan.Scanner(scan.Options{Env: environ()}),
		Logger: logger,
		Runs: func(env runner.RunsEnv) (runner.Runs, error) {
			return runmgr.New(runmgr.Config{Env: env, Environ: environ, Adapters: []adapters.Adapter{
				claudecode.New(claudecode.Options{}),
				codex.New(codex.Options{}),
			}})
		},
	})
	if err != nil {
		return err
	}
	<-ctx.Done()
	stopCtx, cancel := context.WithTimeout(context.Background(), stopTimeout)
	defer cancel()
	return daemon.Stop(stopCtx)
}

// Login services commonly receive only the system PATH. Supply the same user tool directories
// to both the initial scan and agent processes without changing the server's environment.
func desktopAgentEnvironment() []string {
	env := os.Environ()
	user, err := os.UserHomeDir()
	if err != nil {
		return env
	}
	paths := []string{filepath.Join(user, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"}
	for i, entry := range env {
		if value, ok := strings.CutPrefix(entry, "PATH="); ok {
			env[i] = "PATH=" + strings.Join(append(paths, value), string(os.PathListSeparator))
			return env
		}
	}
	return append(env, "PATH="+strings.Join(append(paths, "/usr/bin", "/bin"), string(os.PathListSeparator)))
}
