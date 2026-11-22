package node

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"time"

	sdkclient "go.temporal.io/sdk/client"
	sdklog "go.temporal.io/sdk/log"
	"go.temporal.io/sdk/worker"

	"spikes/node-temporal/internal/flow"
	"spikes/node-temporal/internal/pg"
	"spikes/node-temporal/internal/tconf"
)

// Config is how the node was started.
type Config struct {
	Data      string // the node's data folder
	Cache     string // where downloaded archives are kept
	Mode      string // "embedded" or "external"
	Temporald string // the external program (external mode)
}

// Run starts everything, writes the ready file, and runs until ctx ends or the stop file
// appears. embed is nil in a node built without the Temporal server.
func Run(ctx context.Context, cfg Config, logger *slog.Logger, embed tconf.Embed) error {
	started := time.Now()
	phases := map[string]int64{}
	mark := func(name string) { phases[name] = time.Since(started).Milliseconds() }
	_ = os.Remove(filepath.Join(cfg.Data, ReadyFile))
	_ = os.Remove(filepath.Join(cfg.Data, StopFile))

	cluster, adopted, err := startPostgres(ctx, cfg, mark)
	if err != nil {
		return err
	}
	password, err := pg.Password(cfg.Data)
	if err != nil {
		return err
	}
	ports, err := Ports(ctx, cfg.Data)
	if err != nil {
		return err
	}
	frontend := net.JoinHostPort("127.0.0.1", strconv.Itoa(ports.Frontend))
	opts := tconf.Options{PGPort: cluster.Port, Password: password, Ports: ports, Logger: logger}
	// A start that fails after the separate Temporal program was started stops it again: it
	// outlives a crash of the node by design, never a failed start.
	ready := false
	if cfg.Mode == "external" {
		defer func() {
			if !ready {
				stopCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), time.Minute)
				defer cancel()
				_ = stopTemporald(stopCtx, cfg.Data)
			}
		}()
	}
	server, adoptedTemporal, err := startTemporal(ctx, cfg, embed, opts, frontend)
	if err != nil {
		return err
	}
	mark("temporalReady")
	client, w, err := startWorker(frontend, logger)
	if err != nil {
		return err
	}
	ready = true
	mark("workerStarted")
	if err := writeJSON(filepath.Join(cfg.Data, ReadyFile), Ready{
		PID: os.Getpid(), Mode: cfg.Mode, Frontend: frontend,
		AdoptedPG: adopted, AdoptedTmp: adoptedTemporal, PhasesMs: phases,
	}); err != nil {
		return err
	}
	logger.Info("node ready", "mode", cfg.Mode, "phasesMs", phases)

	waitStop(ctx, filepath.Join(cfg.Data, StopFile))
	logger.Info("node stopping")
	w.Stop()
	client.Close()
	return shutdown(cfg, cluster, server, logger)
}

// startPostgres installs, creates or adopts, and starts the node's PostgreSQL.
func startPostgres(ctx context.Context, cfg Config, mark func(string)) (*pg.Cluster, bool, error) {
	bin, err := pg.Install(filepath.Join(cfg.Data, "pg", "bin-"+pg.Version), cfg.Cache)
	if err != nil {
		return nil, false, err
	}
	mark("postgresInstalled")
	cluster, err := pg.Open(ctx, bin, cfg.Data)
	if err != nil {
		return nil, false, err
	}
	mark("postgresInitialised")
	adopted, err := cluster.Start(ctx, pg.LogFile(cfg.Data))
	if err != nil {
		return nil, false, err
	}
	if err := cluster.WaitAccepting(ctx); err != nil {
		return nil, false, err
	}
	mark("postgresReady")
	return cluster, adopted, nil
}

// startTemporal runs Temporal in this process (embedded) or makes sure temporald runs
// (external), then registers the namespace. It returns the embedded server, if any, and
// whether a running temporald was adopted.
func startTemporal(ctx context.Context, cfg Config, embed tconf.Embed, opts tconf.Options, frontend string) (tconf.Server, bool, error) {
	var server tconf.Server
	adopted := false
	var err error
	switch cfg.Mode {
	case "embedded":
		if embed == nil {
			return nil, false, errors.New("this build of the node has no Temporal server; use --mode external")
		}
		if server, err = embed(opts); err != nil {
			return nil, false, fmt.Errorf("temporal: %w", err)
		}
	case "external":
		if adopted, err = ensureTemporald(ctx, cfg, frontend); err != nil {
			return nil, false, err
		}
	default:
		return nil, false, fmt.Errorf("unknown mode %q", cfg.Mode)
	}
	if err := tconf.EnsureNamespace(ctx, frontend); err != nil {
		return server, adopted, fmt.Errorf("namespace: %w", err)
	}
	return server, adopted, nil
}

// startWorker connects to Temporal and starts the workflow worker.
func startWorker(frontend string, logger *slog.Logger) (sdkclient.Client, worker.Worker, error) {
	client, err := sdkclient.Dial(sdkclient.Options{
		HostPort: frontend, Namespace: tconf.Namespace,
		Logger: sdklog.NewStructuredLogger(logger.With("part", "sdk")),
	})
	if err != nil {
		return nil, nil, err
	}
	w := worker.New(client, flow.TaskQueue, worker.Options{})
	w.RegisterWorkflow(flow.Timer)
	w.RegisterActivity(flow.Mark)
	if err := w.Start(); err != nil {
		client.Close()
		return nil, nil, err
	}
	return client, w, nil
}

// shutdown stops Temporal (embedded or temporald) and PostgreSQL, and removes the ready file.
func shutdown(cfg Config, cluster *pg.Cluster, server tconf.Server, logger *slog.Logger) error {
	stopCtx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	if server != nil {
		if err := server.Stop(); err != nil {
			logger.Warn("temporal did not stop cleanly", "error", err)
		}
	}
	if cfg.Mode == "external" {
		if err := stopTemporald(stopCtx, cfg.Data); err != nil {
			logger.Warn("temporald did not stop", "error", err)
		}
	}
	err := cluster.Stop(stopCtx)
	_ = os.Remove(filepath.Join(cfg.Data, ReadyFile))
	return err
}

// waitStop returns when ctx ends or the stop file exists.
func waitStop(ctx context.Context, path string) {
	tick := time.NewTicker(250 * time.Millisecond)
	defer tick.Stop()
	for {
		if _, err := os.Stat(path); err == nil {
			return
		}
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
		}
	}
}

// ensureTemporald starts the separate Temporal program unless its frontend already answers
// (it outlived a crash of the node), and returns whether it was adopted.
func ensureTemporald(ctx context.Context, cfg Config, frontend string) (bool, error) {
	if reachable(ctx, frontend) {
		return true, nil
	}
	_ = os.Remove(filepath.Join(cfg.Data, TemporalReady))
	_ = os.Remove(filepath.Join(cfg.Data, TemporalStop))
	logFile, err := AppendIn(cfg.Data, TemporalLog)
	if err != nil {
		return false, err
	}
	defer func() { _ = logFile.Close() }()
	// Not tied to ctx: like PostgreSQL, the program outlives a crash of the node.
	cmd := detachedProgram(ctx, cfg.Temporald, "--data", cfg.Data)
	cmd.Stdout, cmd.Stderr = logFile, logFile
	detach(cmd)
	if err := cmd.Start(); err != nil {
		return false, err
	}
	if err := os.WriteFile(filepath.Join(cfg.Data, TemporalPIDFile), []byte(strconv.Itoa(cmd.Process.Pid)), 0o600); err != nil {
		return false, err
	}
	pid := cmd.Process.Pid
	_ = cmd.Process.Release()
	deadline := time.Now().Add(2 * time.Minute)
	for time.Now().Before(deadline) {
		if _, err := os.Stat(filepath.Join(cfg.Data, TemporalReady)); err == nil {
			return false, nil
		}
		select {
		case <-ctx.Done():
			return false, ctx.Err()
		case <-time.After(100 * time.Millisecond):
		}
	}
	// Not ready: stop it rather than leave a program nobody waits for.
	if p, err := os.FindProcess(pid); err == nil {
		_ = p.Kill()
	}
	return false, errors.New("temporald did not become ready in 2 minutes")
}

func stopTemporald(ctx context.Context, data string) error {
	if err := os.WriteFile(filepath.Join(data, TemporalStop), nil, 0o600); err != nil {
		return err
	}
	for {
		if _, err := os.Stat(filepath.Join(data, TemporalReady)); errors.Is(err, os.ErrNotExist) {
			return nil
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(100 * time.Millisecond):
		}
	}
}

func reachable(ctx context.Context, addr string) bool {
	d := net.Dialer{Timeout: 500 * time.Millisecond}
	conn, err := d.DialContext(ctx, "tcp", addr)
	if err != nil {
		return false
	}
	_ = conn.Close()
	return true
}

// RunTemporald is the separate program: the same Temporal server, against the node's
// PostgreSQL, until its stop file appears.
func RunTemporald(ctx context.Context, data string, logger *slog.Logger, embed tconf.Embed) error {
	password, err := pg.Password(data)
	if err != nil {
		return err
	}
	raw, err := ReadIn(data, filepath.Join("pg", "port"))
	if err != nil {
		return err
	}
	pgPort, err := strconv.Atoi(string(raw))
	if err != nil {
		return err
	}
	ports, err := Ports(ctx, data)
	if err != nil {
		return err
	}
	server, err := embed(tconf.Options{PGPort: pgPort, Password: password, Ports: ports, Logger: logger})
	if err != nil {
		return err
	}
	if err := writeJSON(filepath.Join(data, TemporalReady), map[string]int{"pid": os.Getpid()}); err != nil {
		return err
	}
	waitStop(ctx, filepath.Join(data, TemporalStop))
	if err := server.Stop(); err != nil {
		logger.Warn("temporal did not stop cleanly", "error", err)
	}
	_ = os.Remove(filepath.Join(data, TemporalReady))
	_ = os.Remove(filepath.Join(data, TemporalPIDFile))
	return nil
}

// detachedProgram is the node's own temporald, given by --temporald. Its context is never
// cancelled: like PostgreSQL, it outlives the node. Args never pass through a shell.
func detachedProgram(ctx context.Context, path string, args ...string) *exec.Cmd {
	cmd := exec.CommandContext(context.WithoutCancel(ctx), path)
	cmd.Args = append(cmd.Args, args...)
	return cmd
}
