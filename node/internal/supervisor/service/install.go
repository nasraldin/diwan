package service

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"

	systemv1 "node/internal/gen/app/system/v1"
	"node/internal/gen/app/system/v1/systemv1connect"
	"node/internal/local"
	"node/internal/supervisor"
)

// Installation is the node's installation on this system.
type Installation struct {
	Paths   Paths
	manager manager
	// Ready is how long to wait for the node to answer after a start (PostgreSQL's first start
	// creates its cluster, which takes long on Windows on Arm).
	Ready time.Duration
}

// Here is the installation for this system and user.
func Here() (*Installation, error) {
	p, err := systemPaths()
	if err != nil {
		return nil, err
	}
	return &Installation{Paths: p, manager: newManager(p), Ready: 5 * time.Minute}, nil
}

func (in *Installation) definition() Definition {
	return Definition{
		Executable: in.Paths.Executable(),
		Args:       []string{"serve", "--config", in.Paths.ConfigFile()},
		OutputLog:  filepath.Join(in.Paths.Data, "logs", "service.log"),
	}
}

// InstallOptions are install's choices.
type InstallOptions struct {
	DesktopUserSID string
	// Program is the program to install (the running one when empty).
	Program string
	// Bundle is a folder of archives (the PostgreSQL build) copied into the data folder's cache,
	// for a machine with no network (ADR-0026's offline bundle).
	Bundle string
	// Port is an optional API port on 127.0.0.1; 0 means no TCP listen (local socket only). A
	// positive value keeps or sets that loopback port for callers that asked for one.
	Port int
	// RPID and Origins are the WebAuthn relying party. Empty keeps an earlier installation's.
	RPID    string
	Origins []string
}

// Install copies the program into its folder, writes the configuration, prepares the data folder
// (kept from an earlier installation), registers the service and waits until the node answers.
func (in *Installation) Install(ctx context.Context, opts InstallOptions) (Health, error) {
	if st, err := in.manager.state(ctx); err != nil {
		return Health{}, err
	} else if st != StateNotInstalled {
		return Health{}, errors.New("service: already installed; use upgrade, or uninstall first")
	}
	if err := in.Paths.checkPreviousInstall(); err != nil {
		return Health{Service: StateInstallBlocked, Problem: err.Error()}, err
	}
	if err := in.place(ctx, opts); err != nil {
		return Health{}, err
	}
	// The unit's StandardOutput/Error append to service.log; create logs before systemd starts.
	if err := os.MkdirAll(filepath.Join(in.Paths.Data, "logs"), 0o700); err != nil {
		return Health{}, err
	}
	// The service account must exist before the data folder's access list can name it
	// (Windows), and the data folder before the node starts: register, prepare, then start.
	var warning error
	if err := in.manager.install(ctx, in.definition()); err != nil && !isWarning(err) {
		// Linux: `enable --now` can return an error after the unit has already started (a busy
		// user manager, a linger warning path). If the unit is running, keep going and wait.
		if st, stErr := in.manager.state(ctx); stErr != nil || st != StateRunning {
			return Health{}, err
		}
		warning = err
	} else if err != nil {
		warning = err
	}
	if err := in.prepare(opts.Bundle); err != nil {
		return Health{}, err
	}
	if err := in.manager.start(ctx); err != nil {
		return Health{}, err
	}
	h, err := in.waitHealthy(ctx, "")
	if err == nil && warning != nil {
		h.Problem = warning.Error()
	}
	return h, err
}

// place copies the program into its folder and writes the configuration.
func (in *Installation) place(ctx context.Context, opts InstallOptions) error {
	program := opts.Program
	if program == "" {
		self, err := os.Executable()
		if err != nil {
			return err
		}
		program = self
	}
	if err := os.MkdirAll(in.Paths.Program, 0o750); err != nil {
		return err
	}
	if err := trustFolder(in.Paths.Program); err != nil {
		return err
	}
	cfg, err := in.config(opts)
	if err != nil {
		return err
	}
	if err := copyFile(program, in.Paths.Executable()); err != nil {
		return fmt.Errorf("service: copying the program: %w", err)
	}
	return writeConfig(in.Paths.ConfigFile(), cfg)
}

// config keeps the addresses of an earlier installation, so clients find the node where they did.
func (in *Installation) config(opts InstallOptions) (Config, error) {
	endpoint := local.Default(in.Paths.Data)
	if endpoint.Network == "npipe" && isolated() {
		endpoint.Path += "-isolated-" + isolatedID()
	}
	cfg := Config{DesktopVersion: 1, Data: in.Paths.Data, Local: endpoint.String()}
	if sid, err := local.CurrentUserSID(); err == nil {
		cfg.AccessSID = sid
	}
	if opts.DesktopUserSID != "" {
		if err := validateDesktopUserSID(opts.DesktopUserSID); err != nil {
			return Config{}, err
		}
		cfg.AccessSID = opts.DesktopUserSID
	}
	old, err := ReadConfig(in.Paths.ConfigFile())
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return Config{}, fmt.Errorf("service: reading previous configuration: %w", err)
	}
	if old.Local != "" {
		cfg.Local = old.Local
	}
	if old.AccessSID != "" {
		cfg.AccessSID = old.AccessSID
	}
	switch {
	case opts.Port == 0:
		cfg.Listen = old.Listen
	case opts.Port > 0:
		cfg.Listen = listenAddress(opts.Port)
	}
	return relyingParty(cfg, opts, old), nil
}

// relyingParty keeps the WebAuthn settings: the ones this install was given, or the earlier
// installation's when this one names none.
func relyingParty(cfg Config, opts InstallOptions, old Config) Config {
	if opts.RPID != "" {
		cfg.RPID = opts.RPID
		cfg.Origins = opts.Origins
		return cfg
	}
	cfg.RPID = old.RPID
	cfg.Origins = old.Origins
	return cfg
}

func (in *Installation) prepare(bundle string) error {
	if err := prepareData(in.Paths.Data); err != nil {
		return fmt.Errorf("service: preparing the data folder: %w", err)
	}
	if bundle == "" {
		return nil
	}
	// Through the data folder, which prepareData has just checked: this command may have more
	// rights than the service's account, which can write below it, so a link or junction it put
	// at the cache (or inside it) must not take the copy anywhere else. os.Root refuses a path
	// that leaves the data folder.
	data, err := os.OpenRoot(in.Paths.Data)
	if err != nil {
		return err
	}
	defer func() { _ = data.Close() }()
	if err := data.MkdirAll("cache", 0o700); err != nil {
		return err
	}
	entries, err := os.ReadDir(bundle)
	if err != nil {
		return err
	}
	src, err := os.OpenRoot(bundle)
	if err != nil {
		return err
	}
	defer func() { _ = src.Close() }()
	for _, e := range entries {
		if !e.Type().IsRegular() {
			continue
		}
		content, err := src.ReadFile(e.Name())
		if err != nil {
			return err
		}
		to := filepath.Join("cache", e.Name())
		if err := data.WriteFile(to+".tmp", content, 0o600); err != nil {
			return err
		}
		if err := data.Rename(to+".tmp", to); err != nil {
			return err
		}
	}
	return nil
}

// Start starts the installed service and waits until it answers.
func (in *Installation) Start(ctx context.Context) (Health, error) {
	if err := in.Paths.checkPreviousInstall(); err != nil {
		return Health{Service: StateInstallBlocked, Problem: err.Error()}, err
	}
	if err := in.manager.start(ctx); err != nil {
		return Health{}, err
	}
	return in.waitHealthy(ctx, "")
}

// Stop stops the installed service; the node stops its services as it exits.
func (in *Installation) Stop(ctx context.Context) error { return in.manager.stop(ctx) }

// Upgrade installs program in place of the running one, keeping the data, and waits until the new
// program answers with its own version. When it does not, the previous program is put back and
// started again, and the error says so.
func (in *Installation) Upgrade(ctx context.Context, program string) (Health, error) {
	if err := in.Paths.checkPreviousInstall(); err != nil {
		return Health{Service: StateInstallBlocked, Problem: err.Error()}, err
	}
	st, err := in.manager.state(ctx)
	if err != nil {
		return Health{}, err
	}
	if st == StateNotInstalled {
		return Health{}, errNotInstalled
	}
	want, err := programVersion(ctx, program)
	if err != nil {
		return Health{}, fmt.Errorf("service: %s does not run: %w", program, err)
	}
	if p, ok := in.manager.(recoveryPauser); ok {
		restore, err := p.pauseRecovery(ctx)
		if err != nil {
			return Health{}, err
		}
		defer restore()
	}
	if err := in.manager.stop(ctx); err != nil {
		return Health{}, err
	}
	in.stopLeftovers(ctx)
	if err := in.saveCurrentProgram(ctx, st); err != nil {
		return Health{}, err
	}
	if err := copyFile(program, in.Paths.Executable()); err != nil {
		return Health{}, errors.Join(err, in.rollBack(ctx))
	}
	failed := in.manager.start(ctx)
	if failed == nil {
		var h Health
		if h, failed = in.waitHealthy(ctx, want); failed == nil {
			return h, nil
		}
	}
	if err := in.rollBack(ctx); err != nil {
		return Health{}, fmt.Errorf("service: %s did not start (%w), and the previous program did not answer again: %w", want, failed, err)
	}
	return Health{}, fmt.Errorf("service: %s did not start (%w): returned to the previous program", want, failed)
}

// If the filesystem refuses the move, the current program is still in place. Restore the
// running service before returning the error, even when the upgrade deadline has elapsed.
func (in *Installation) saveCurrentProgram(ctx context.Context, before State) error {
	err := settle(ctx, func() error { return os.Rename(in.Paths.Executable(), in.Paths.Previous()) })
	if err == nil {
		return nil
	}
	moveErr := fmt.Errorf("service: could not save the current program: %w", err)
	if before != StateRunning {
		return moveErr
	}
	ctx, cancel := in.upgradeRecoveryContext(ctx)
	defer cancel()
	_, restartErr := in.Start(ctx)
	return errors.Join(moveErr, restartErr)
}

func (in *Installation) upgradeRecoveryContext(ctx context.Context) (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.WithoutCancel(ctx), time.Minute+in.Ready)
}

// rollBack puts the previous program back and starts it; nil when it answers again.
func (in *Installation) rollBack(ctx context.Context) error {
	ctx, cancel := in.upgradeRecoveryContext(ctx)
	defer cancel()
	_ = in.manager.stop(ctx)
	in.stopLeftovers(ctx)
	if err := settle(ctx, func() error { return os.Rename(in.Paths.Previous(), in.Paths.Executable()) }); err != nil {
		return err
	}
	if err := in.manager.start(ctx); err != nil {
		return err
	}
	_, err := in.waitHealthy(ctx, "")
	return err
}

// Uninstall stops and removes the service and the program. The data stays unless purge is set.
func (in *Installation) Uninstall(ctx context.Context, purge bool) error {
	if err := in.manager.uninstall(ctx); err != nil && !errors.Is(err, errNotInstalled) {
		return err
	}
	in.stopLeftovers(ctx)
	if err := releaseSelf(in.Paths.Program); err != nil {
		return err
	}
	if err := settle(ctx, func() error { return os.RemoveAll(in.Paths.Program) }); err != nil {
		return err
	}
	if purge {
		return settle(ctx, func() error { return os.RemoveAll(in.Paths.Data) })
	}
	return nil
}

// stopLeftovers stops a PostgreSQL that outlived the node (it outlives a crash by design), so a
// stopped or removed service leaves no database server running. It only signals the process the
// node recorded (supervisor.StopLeftover): it never runs a program found in the data folder,
// which this command may have more rights than.
func (in *Installation) stopLeftovers(ctx context.Context) {
	allowStoppingServiceProcesses()
	supervisor.StopLeftover(ctx, in.Paths.Data, "")
}

// recoveryPauser is a manager that restarts a failed service by itself (Windows' recovery
// actions), which an upgrade pauses.
type recoveryPauser interface {
	pauseRecovery(ctx context.Context) (restore func(), err error)
}

// settle retries fn for up to 30 seconds: a service the manager reports stopped can still hold
// its program and data files for a moment while its process exits (Windows refuses to delete or
// rename a file in use).
func settle(ctx context.Context, fn func() error) error {
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	for {
		err := fn()
		if err == nil {
			return nil
		}
		select {
		case <-ctx.Done():
			return err
		case <-time.After(500 * time.Millisecond):
		}
	}
}

// Health is what `status` reports.
type Health struct {
	DesktopVersion int      `json:"desktopVersion,omitempty"`
	RPID           string   `json:"rpId"`
	Origins        []string `json:"origins,omitempty"`
	Service        State    `json:"service"`
	Local          string   `json:"local"`
	Listen         string   `json:"listen,omitempty"`
	Answers        bool     `json:"answers"`
	Status         string   `json:"status,omitempty"`
	Version        string   `json:"version,omitempty"`
	NodeID         string   `json:"nodeId,omitempty"`
	Data           string   `json:"data"`
	Problem        string   `json:"problem,omitempty"`
}

// Status asks the service manager and the node's API.
func (in *Installation) Status(ctx context.Context) Health {
	h := Health{Data: in.Paths.Data}
	if err := in.Paths.checkPreviousInstall(); err != nil {
		h.Service, h.Problem = StateInstallBlocked, err.Error()
		return h
	}
	st, err := in.manager.state(ctx)
	h.Service = st
	if err != nil {
		h.Problem = err.Error()
	}
	cfg, err := ReadConfig(in.Paths.ConfigFile())
	if err != nil {
		if h.Problem == "" && st != StateNotInstalled {
			h.Problem = err.Error()
		}
		return h
	}
	h.RPID, h.Origins = cfg.RPID, cfg.Origins
	h.DesktopVersion = cfg.DesktopVersion
	h.Local = cfg.Local
	h.Listen = cfg.Listen
	h.NodeID, _ = ReadNodeID(cfg.Data)
	res, err := health(ctx, cfg)
	if err != nil {
		if h.Problem == "" {
			h.Problem = err.Error()
		}
		return h
	}
	h.Answers = true
	h.Status = strings.TrimPrefix(res.GetStatus().String(), "HEALTH_STATUS_")
	h.Version = res.GetVersion()
	return h
}

// waitHealthy waits until the node answers OK (with version want, unless empty), or Ready passes.
func (in *Installation) waitHealthy(ctx context.Context, want string) (Health, error) {
	ctx, cancel := context.WithTimeout(ctx, in.Ready)
	defer cancel()
	for {
		h := in.Status(ctx)
		if h.Answers && h.Status == "OK" && (want == "" || h.Version == want) {
			return h, nil
		}
		select {
		case <-ctx.Done():
			return h, fmt.Errorf("service: the node did not answer within %s: %s", in.Ready, h.Problem)
		case <-time.After(time.Second):
		}
	}
}

// health calls SystemService.GetHealth on the node through the local socket or named pipe by
// default (DIW-973); a TCP listen is only tried when the local endpoint does not answer and one
// is configured (an installation from before the local socket).
func health(ctx context.Context, cfg Config) (*systemv1.GetHealthResponse, error) {
	e := cfg.LocalEndpoint()
	client := local.Client(e, 5*time.Second)
	sys := systemv1connect.NewSystemServiceClient(connect.NewClient(connecthttp.NewTransport(client, local.BaseURL())))
	res, err := sys.GetHealth(ctx, &systemv1.GetHealthRequest{})
	if err == nil || cfg.Listen == "" {
		return res, err
	}
	tcp := &http.Client{Timeout: 5 * time.Second}
	sys = systemv1connect.NewSystemServiceClient(connect.NewClient(connecthttp.NewTransport(tcp, "http://"+cfg.Listen)))
	return sys.GetHealth(ctx, &systemv1.GetHealthRequest{})
}

// programVersion is what `program version` prints.
func programVersion(ctx context.Context, program string) (string, error) {
	out, err := command(ctx, program, "version").Output()
	if err != nil {
		return "", err
	}
	return strings.TrimSpace(string(out)), nil
}
