package runner

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"

	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/runner/channel"
	"node/internal/runner/connection"
	"node/internal/runner/home"
	"node/internal/runner/identity"
	"node/internal/runner/outbox"
	"node/internal/runner/redact"
	"node/internal/runner/transport"
	"node/internal/runner/wsclient"
)

// DefaultMaxConcurrency is how many runs a runner takes at once unless told otherwise.
const DefaultMaxConcurrency = 2

// maxConcurrencyLimit is what the server accepts in hello.
const maxConcurrencyLimit = 64

// Scanner finds the agent tools installed on this machine.
type Scanner func(ctx context.Context) ([]*domainv1.RunnerTool, error)

// Options say how to start the daemon.
type Options struct {
	DialContext wsclient.DialContext
	// Version is what hello reports as the runner's version.
	Version string
	// Home is the home folder of an enrolled machine; `~/Diwan` when empty.
	Home string
	// MaxConcurrency is how many runs at once; DefaultMaxConcurrency when zero.
	MaxConcurrency int
	Logger         *slog.Logger
	// KeyStores replaces the stores machine.json names (tests use their own).
	KeyStores *KeyStores
	// Tailnet asks the local tailscaled about the tailnet; the real `tailscale status` when nil.
	Tailnet func(context.Context) *transport.TailnetStatus
	// Runs builds the run manager; NoRuns when nil.
	Runs NewRuns
	// Scan finds the tools on this machine; none are reported when nil.
	Scan Scanner
	// AuthorizeRun must check the current local account and destination for each attempt.
	// No decision is cached, including across reconnects, account changes or retries.
	AuthorizeRun   func(context.Context, channel.RunSpec) error
	AuthorizerPath string
	// MinBackoff and MaxBackoff are the reconnect delays; the connection's defaults when zero.
	MinBackoff, MaxBackoff time.Duration
}

// Daemon is a running runner: it keeps the channel to the server open and runs what it is sent.
type Daemon struct {
	Home    *home.Folder
	Machine *home.Machine

	opts   Options
	log    *slog.Logger
	runs   Runs
	outbox *outbox.Outbox
	conn   *connection.Connection

	mu    sync.Mutex
	tools []*domainv1.RunnerTool
}

// Start opens an enrolled machine's outbox, recovers the runs a previous process left open,
// scans the tools and connects to the server. It returns once the connection has started;
// Stop ends it.
func Start(ctx context.Context, opts Options) (*Daemon, error) {
	if opts.MaxConcurrency == 0 {
		opts.MaxConcurrency = DefaultMaxConcurrency
	}
	if opts.MaxConcurrency < 1 || opts.MaxConcurrency > maxConcurrencyLimit {
		return nil, fmt.Errorf("the number of runs at once must be between 1 and %d", maxConcurrencyLimit)
	}
	folder, err := home.Open(orDefaultHome(opts.Home))
	if err != nil {
		return nil, err
	}
	machine, err := folder.ReadMachine()
	if err != nil {
		return nil, err
	}
	if machine == nil {
		return nil, fmt.Errorf("%s has no enrolled runner; enrol this machine first", folder.Root)
	}
	if opts.AuthorizerPath != "" {
		opts.AuthorizeRun = localAuthorization(opts.AuthorizerPath, machine)
	}
	stores, err := daemonStores(opts, machine, folder)
	if err != nil {
		return nil, err
	}
	private, err := identity.Load(ctx, stores.Identity, machine.KeyID)
	if err != nil {
		return nil, err
	}
	// Checked again at every start: machine.json is a file anyone with the account can edit,
	// and a tailnet peer's address is looked up afresh.
	tailnet := opts.Tailnet
	if tailnet == nil {
		tailnet = transport.Status
	}
	server, err := transport.Resolve(ctx, machine.ServerURL, tailnet)
	if err != nil {
		return nil, err
	}
	d := &Daemon{Home: folder, Machine: machine, opts: opts}
	if err := d.open(ctx, stores); err != nil {
		return nil, err
	}
	d.conn = connection.New(connection.Options{
		DialContext: opts.DialContext,
		ServerURL:   server.URL,
		RunnerID:    machine.RunnerID,
		Private:     private,
		Outbox:      d.outbox,
		Handlers:    handlers{d},
		Logger:      d.log,
		Redact:      d.runs.Redact,
		MinBackoff:  opts.MinBackoff,
		MaxBackoff:  opts.MaxBackoff,
	})
	d.conn.Start()
	d.log.Info("runner started", "home", folder.Root, "server", machine.ServerURL)
	return d, nil
}

func daemonStores(opts Options, machine *home.Machine, folder *home.Folder) (KeyStores, error) {
	if opts.KeyStores != nil {
		return *opts.KeyStores, nil
	}
	return KeyStoresFor(machine.KeyStore, folder)
}

// open prepares everything the connection needs: the outbox, the run manager, the first scan.
func (d *Daemon) open(ctx context.Context, stores KeyStores) (err error) {
	base := d.opts.Logger
	if base == nil {
		base = slog.New(slog.DiscardHandler)
	}
	base = base.With("runnerId", d.Machine.RunnerID)
	d.outbox, err = outbox.Open(d.Home.Outbox())
	if err != nil {
		return err
	}
	defer func() {
		if err != nil {
			_ = d.outbox.Release()
		}
	}()
	newRuns := d.opts.Runs
	if newRuns == nil {
		newRuns = func(RunsEnv) (Runs, error) { return NoRuns{}, nil }
	}
	d.runs, err = newRuns(RunsEnv{
		Home: d.Home, Outbox: d.outbox, Secrets: stores.Secrets, Logger: base,
		MachineName: d.Machine.Name, MaxConcurrency: d.opts.MaxConcurrency,
	})
	if err != nil {
		return err
	}
	// The runner's log is scrubbed against the secrets its runs hold, everywhere.
	d.log = redact.Logger(base, d.runs.Redact)
	if err := d.runs.Recover(ctx); err != nil {
		return err
	}
	_, err = d.rescan(ctx)
	return err
}

// Tools is the latest scan.
func (d *Daemon) Tools() []*domainv1.RunnerTool {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.tools
}

// Rescan scans the tools again.
func (d *Daemon) Rescan(ctx context.Context) ([]*domainv1.RunnerTool, error) { return d.rescan(ctx) }

func (d *Daemon) rescan(ctx context.Context) ([]*domainv1.RunnerTool, error) {
	tools := []*domainv1.RunnerTool{}
	if d.opts.Scan != nil {
		found, err := d.opts.Scan(ctx)
		if err != nil {
			return nil, err
		}
		tools = append(tools, found...)
	}
	d.mu.Lock()
	d.tools = tools
	d.mu.Unlock()
	return tools, nil
}

// State is where the connection to the server is.
func (d *Daemon) State() connection.State { return d.conn.State() }

// Stop pauses the runs so they checkpoint, waits for their last events to reach the outbox, then
// disconnects. Events not yet sent stay on disk and go out after the next start.
func (d *Daemon) Stop(ctx context.Context) error {
	shutdown := d.runs.Shutdown(ctx)
	d.conn.Stop()
	return errors.Join(shutdown, d.outbox.Release())
}

// handlers answers the connection from the daemon.
type handlers struct{ d *Daemon }

func (h handlers) Hello(context.Context) (*channel.HelloMessage, error) {
	d := h.d
	return &channel.HelloMessage{
		RunnerVersion: d.opts.Version, CanAuthorize: d.opts.AuthorizeRun != nil,
		Name:           d.Machine.Name,
		OS:             CurrentOS(),
		HomeFolder:     d.Home.Root,
		MaxConcurrency: d.opts.MaxConcurrency,
		Tools:          d.Tools(),
		Adapters:       d.runs.Adapters(),
		ActiveRuns:     d.runs.ActiveRuns(),
	}, nil
}

func (h handlers) ActiveRuns() []string { return h.d.runs.ActiveRuns() }

func (h handlers) Scan(ctx context.Context) (*channel.ScanMessage, error) {
	tools, err := h.d.rescan(ctx)
	if err != nil {
		return nil, err
	}
	return &channel.ScanMessage{Tools: tools, CanAuthorize: h.d.opts.AuthorizeRun != nil}, nil
}

func (h handlers) Refused(ctx context.Context, runID string) error {
	return h.d.runs.Discard(ctx, runID)
}

func (h handlers) Command(ctx context.Context, c connection.Command) (*channel.RunnerCommandError, error) {
	switch c.Kind {
	case connection.KindRunStart:
		authorize := h.d.opts.AuthorizeRun
		if c.Spec == nil || authorize == nil || authorize(ctx, *c.Spec) != nil {
			return &channel.RunnerCommandError{Code: "authorization_required", Message: "The machine did not authorize this account for this run."}, nil
		}
		return h.d.runs.Start(ctx, c.Spec)
	case connection.KindRunSend:
		return h.d.runs.Send(ctx, c.RunID, c.Message)
	case connection.KindRunPause:
		return h.d.runs.Pause(ctx, c.RunID)
	case connection.KindRunStop:
		return h.d.runs.Stop(ctx, c.RunID)
	}
	return nil, fmt.Errorf("unknown command %q", c.Kind)
}
