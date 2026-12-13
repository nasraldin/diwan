package supervisor

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"net"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5"

	"node/internal/supervisor/pgdist"
)

const (
	postmasterPIDFile  = "postmaster.pid"
	postgresConfigFile = "postgresql.conf"
)

// PostgresUser is the cluster's superuser; Database is the node's database.
const (
	PostgresUser = "node"
	Database     = "node"
	// createDatabase names a fixed identifier; nothing from outside reaches it.
	createDatabase = `CREATE DATABASE "` + Database + `"`
)

// Postgres is the node's PostgreSQL as a supervised service. It runs from the pinned build
// (pgdist), its cluster is created by initdb with SCRAM and a random password kept owner-only,
// it listens on 127.0.0.1 only over TCP, and it is started with pg_ctl so it outlives the node:
// a node that starts again adopts it from its process record instead of starting a second one.
type Postgres struct {
	Layout Layout
	Ports  *FolderState
	Logger *slog.Logger
	// Bin overrides the binaries' folder (tests); empty installs the pinned build.
	Bin string

	mu        sync.Mutex
	bin       string
	port      int
	fixedPort int // the address already given to clients in this node
	password  string
	running   *Identity
	initdb    context.CancelFunc
	exitFn    func()
	watching  context.CancelFunc
}

var _ Service = (*Postgres)(nil)

func (p *Postgres) dataDir() string      { return filepath.Join(p.Layout.Postgres, "data") }
func (p *Postgres) building() string     { return filepath.Join(p.Layout.Postgres, "data.init") }
func (p *Postgres) passwordFile() string { return filepath.Join(p.Layout.Postgres, "password") }
func (p *Postgres) readyMarker() string  { return filepath.Join(p.Layout.Postgres, "data.ready") }

// Name is "postgres".
func (p *Postgres) Name() string { return "postgres" }

// OnExit registers fn, called when the running PostgreSQL stops on its own.
func (p *Postgres) OnExit(fn func()) {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.exitFn = fn
}

// DSN is the connection string of database as the superuser. It holds the password: never log it.
func (p *Postgres) DSN(database string) string {
	p.mu.Lock()
	defer p.mu.Unlock()
	u := url.URL{Scheme: "postgres", User: url.UserPassword(PostgresUser, p.password),
		Host: net.JoinHostPort("127.0.0.1", strconv.Itoa(p.port)), Path: "/" + database, RawQuery: "sslmode=disable"}
	return u.String()
}

// Running is the identity of the PostgreSQL in use, or nil.
func (p *Postgres) Running() *Identity {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.running == nil {
		return nil
	}
	id := *p.running
	return &id
}

func (p *Postgres) logger() *slog.Logger {
	if p.Logger == nil {
		return slog.New(slog.DiscardHandler)
	}
	return p.Logger.With("service", "postgres")
}

// postmasterArgv is the exact argument vector of the postmaster pg_ctl starts: every setting is
// in postgresql.conf, so the command line is the program and its data folder only, written as
// pg_ctl writes paths (pgCtlPath).
func (p *Postgres) postmasterArgv() []string {
	return []string{pgCtlPath(pgdist.Exe(p.bin, "postgres")), "-D", pgCtlPath(p.dataDir())}
}

func (p *Postgres) initdbArgv(into string) []string {
	return []string{pgdist.Exe(p.bin, "initdb"), "--pgdata=" + into, "--auth=scram-sha-256", "--username=" + PostgresUser,
		"--pwfile=" + p.passwordFile(), "--encoding=UTF8", "--no-locale", "--no-instructions"}
}

// pinnedDir is where the pinned PostgreSQL build named name is unpacked; pgdist.Install puts its
// programs in its bin folder.
func (p *Postgres) pinnedDir(name string) string {
	return filepath.Join(p.Layout.Postgres, "bin-"+pgdist.Version+"-"+name)
}

// StopLeftover stops, by signals only, a PostgreSQL that outlived the node on root (it outlives a
// crash by design), and returns the ids it stopped. bin is the folder of its programs, as for
// NewServices; empty is the pinned build under root. Only a process its record names, that still
// is that process and runs exactly the postmaster the node starts, is signalled. Nothing under
// root is run: a caller with more rights than whoever can write root (an installer or a service
// run as an administrator) cannot be made to run a program planted there. On Windows only a kill
// reaches another process; PostgreSQL recovers from it at its next start, as from a crash.
func StopLeftover(ctx context.Context, root, bin string) []int32 {
	p := &Postgres{Layout: NewLayout(root), bin: bin}
	if p.bin == "" {
		name, ok := pgdist.Archive()
		if !ok {
			return nil
		}
		p.bin = filepath.Join(p.pinnedDir(name), "bin")
	}
	return Reap(ctx, p.Layout.RunDir, "postgres", p.postmasterArgv(), postmasterSteps)
}

var postmasterSteps = []Step{{Signal: syscall.SIGINT, Wait: 15 * time.Second}, {Signal: syscall.SIGQUIT, Wait: 5 * time.Second}}

// Start adopts a PostgreSQL still running from before (a restart or a crash of the node), or
// creates the cluster when needed and starts it, and returns once it answers a query and the
// node's database exists.
func (p *Postgres) Start(ctx context.Context) error {
	if err := p.install(ctx); err != nil {
		return err
	}
	// An initdb left running by an unclean first run must be gone before the folder is judged.
	for _, pid := range Reap(ctx, p.Layout.RunDir, "initdb", p.initdbArgv(p.building()), []Step{{Signal: syscall.SIGTERM, Wait: 5 * time.Second}}) {
		p.logger().Warn("stopped an initdb left running by an earlier run", "pid", pid)
	}
	if err := p.ensureInitialised(ctx); err != nil {
		return err
	}
	found := Adopt(ctx, p.Layout.RunDir, "postgres", p.postmasterArgv(), postmasterSteps)
	for _, pid := range found.Stopped {
		p.logger().Warn("stopped a second postgres", "pid", pid)
	}
	if found.Adopted != nil {
		p.adopt(found.Adopted)
	} else if err := p.startFresh(ctx); err != nil {
		return err
	}
	if err := p.waitReady(ctx); err != nil {
		return err
	}
	if err := p.ensureDatabase(ctx); err != nil {
		return err
	}
	p.mu.Lock()
	p.fixedPort = p.port
	p.mu.Unlock()
	return nil
}

// adopt takes over a PostgreSQL that outlived the node; it listens on the port recorded when it
// started, which it is using now.
func (p *Postgres) adopt(id *Identity) {
	p.mu.Lock()
	p.port = p.Ports.Recorded("postgres")
	p.mu.Unlock()
	p.logger().Info("adopted the running postgres", "pid", id.PID)
	p.setRunning(id)
}

// startFresh may select another port during initial startup. Once the node has a usable
// database, the API pool and event listener keep that address across supervised restarts.
func (p *Postgres) startFresh(ctx context.Context) error {
	p.mu.Lock()
	fixed := p.fixedPort
	p.mu.Unlock()
	port := fixed
	var err error
	if port == 0 {
		port, err = p.usePort(ctx, p.Ports.Port)
		if err != nil {
			return err
		}
	}
	if err := p.clearPostmasterPid(ctx); err != nil {
		return err
	}
	if ctx.Err() != nil {
		return &Failure{Code: CodeStartTimeout, Service: "postgres", Detail: "gave up"}
	}
	err = p.launch(ctx, port)
	// Not when a server runs on this data folder: then the port is its own.
	if err == nil || fixed != 0 || ctx.Err() != nil || portFree(ctx, port) || p.clusterRuns(ctx) {
		return err
	}
	p.logger().Warn("the port was taken; moving to another", "port", port)
	if port, err = p.usePort(ctx, func(ctx context.Context, name string, _ int) (int, error) {
		return p.Ports.ReplacePort(ctx, name)
	}); err != nil {
		return err
	}
	return p.launch(ctx, port)
}

func (p *Postgres) usePort(ctx context.Context, choose func(context.Context, string, int) (int, error)) (int, error) {
	port, err := choose(ctx, "postgres", 0)
	if err != nil {
		return 0, err
	}
	p.mu.Lock()
	p.port = port
	p.mu.Unlock()
	return port, nil
}

func (p *Postgres) install(ctx context.Context) error {
	bin := p.Bin
	if bin == "" {
		name, ok := pgdist.Archive()
		if !ok {
			return &Failure{Code: CodeBinaryMissing, Service: "postgres", Detail: "no PostgreSQL build for this system"}
		}
		var err error
		if bin, err = pgdist.Install(ctx, p.pinnedDir(name), p.Layout.Cache); err != nil {
			return &Failure{Code: CodeBinaryMissing, Service: "postgres", Detail: "cannot install PostgreSQL", Err: err}
		}
	}
	for _, prog := range []string{"initdb", "pg_ctl", "postgres"} {
		if _, err := os.Stat(pgdist.Exe(bin, prog)); err != nil {
			return &Failure{Code: CodeBinaryMissing, Service: "postgres", Detail: prog + " is missing", Err: err}
		}
	}
	p.mu.Lock()
	p.bin = bin
	p.mu.Unlock()
	return nil
}

// ensureInitialised reads the password of a finished cluster, or creates one: initdb writes into
// a side folder, the configuration is added, and only then is it renamed into place and marked
// ready. A folder left half-made by a run cut short is moved aside, never deleted.
func (p *Postgres) ensureInitialised(ctx context.Context) error {
	if _, err := os.Stat(p.readyMarker()); err == nil {
		return p.loadInitialised()
	}
	stamp := strconv.FormatInt(time.Now().UnixMilli(), 10)
	for _, half := range []string{p.dataDir(), p.building()} {
		if _, err := os.Stat(half); err == nil {
			aside := half + ".incomplete-" + stamp
			p.logger().Warn("moving a half-initialised database folder aside", "aside", aside)
			if err := os.Rename(half, aside); err != nil {
				return &Failure{Code: CodeStartFailed, Service: "postgres", Detail: "cannot move a half-initialised folder aside", Err: err}
			}
		}
	}
	key := make([]byte, 24)
	if _, err := rand.Read(key); err != nil {
		return err
	}
	password := hex.EncodeToString(key)
	if err := writeFileAtomic(p.Layout.Postgres, "password", []byte(password+"\n")); err != nil {
		return &Failure{Code: CodeDataDirUnwritable, Service: "postgres", Detail: "cannot write the password file", Err: err}
	}
	// Give initdb an empty leaf. Its recursive directory creation on Windows
	// can try to recreate an existing profile ancestor such as AppData.
	if err := os.Mkdir(p.building(), 0o700); err != nil {
		return &Failure{Code: CodeDataDirUnwritable, Service: "postgres", Detail: "cannot create the initial database folder", Err: err}
	}
	if err := p.runInitdb(ctx); err != nil {
		return err
	}
	logDirectory := filepath.ToSlash(p.Layout.LogsDir)
	if err := appendFile(filepath.Join(p.building(), postgresConfigFile), managedPostgresConfig(escapePostgresPath(logDirectory))); err != nil {
		return err
	}
	if err := os.Rename(p.building(), p.dataDir()); err != nil {
		return err
	}
	p.mu.Lock()
	p.password = password
	p.mu.Unlock()
	return writeFileAtomic(p.Layout.Postgres, "data.ready", []byte(time.Now().UTC().Format(time.RFC3339)+"\n"))
}

func (p *Postgres) loadInitialised() error {
	raw, err := readFileIn(p.Layout.Postgres, "password")
	if err != nil {
		return &Failure{Code: CodeStartFailed, Service: "postgres", Detail: "the database password file is missing", Err: err}
	}
	if err := p.repairLogDirectory(); err != nil {
		return &Failure{Code: CodeStartFailed, Service: "postgres", Detail: "cannot repair the PostgreSQL log directory", Err: err}
	}
	p.mu.Lock()
	p.password = strings.TrimSpace(string(raw))
	p.mu.Unlock()
	return nil
}

// Escape the filesystem path as a string in postgresql.conf, including literal backslashes.
func escapePostgresPath(path string) string {
	return strings.NewReplacer(`\`, `\\`, "'", "''", "\n", `\n`, "\r", `\r`).Replace(path)
}

func managedPostgresConfig(logDirectory string) string {
	return "\n# Written by the node: loopback only, over TCP, logs rotated by PostgreSQL itself.\n" +
		"listen_addresses = '127.0.0.1'\nunix_socket_directories = ''\nmax_connections = 100\n" +
		"logging_collector = on\nlog_directory = '" + logDirectory + "'\n" +
		"log_filename = 'postgres-%a.log'\nlog_truncate_on_rotation = on\nlog_rotation_size = 10MB\n"
}

// Repair the old node-generated block on an already initialised cluster. The rest of the
// configuration, including settings added by the owner, is kept as written.
func (p *Postgres) repairLogDirectory() error {
	oldPath := filepath.ToSlash(p.Layout.LogsDir)
	newPath := escapePostgresPath(oldPath)
	if oldPath == newPath {
		return nil
	}
	config, err := readFileIn(p.dataDir(), postgresConfigFile)
	if err != nil {
		return err
	}
	oldBlock := []byte(managedPostgresConfig(oldPath))
	if !bytes.Contains(config, oldBlock) {
		return nil
	}
	updated := bytes.Replace(config, oldBlock, []byte(managedPostgresConfig(newPath)), 1)
	return writeFileAtomic(p.dataDir(), postgresConfigFile, updated)
}

// runInitdb runs initdb into the side folder as the node's child, recorded so that a node killed
// during it lets the next start stop it; Stop and a cut-off start end it.
func (p *Postgres) runInitdb(ctx context.Context) error {
	ictx, cancel := context.WithCancel(ctx)
	defer cancel()
	p.mu.Lock()
	p.initdb = cancel
	p.mu.Unlock()
	defer func() {
		p.mu.Lock()
		p.initdb = nil
		p.mu.Unlock()
	}()
	argv := p.initdbArgv(p.building())
	cmd := program(ictx, pgdist.Exe(p.bin, "initdb"), argv[1:]...)
	logFile, err := appendLog(p.Layout.LogsDir, "initdb.log")
	if err != nil {
		return err
	}
	defer func() { _ = logFile.Close() }()
	cmd.Stdout, cmd.Stderr = logFile, logFile
	closeInitdb, err := startInitdb(ictx, cmd)
	if err != nil {
		return &Failure{Code: CodeStartFailed, Service: "postgres", Detail: "cannot run initdb", Err: err}
	}
	if closeInitdb != nil {
		defer closeInitdb()
	}
	if id, err := identifyStarted(ictx, pid32(cmd.Process.Pid), argv); err == nil {
		_, _ = WriteRecord(p.Layout.RunDir, "initdb", id)
		defer func() { _ = RemoveRecord(p.Layout.RunDir, "initdb", id.PID) }()
	}
	err = cmd.Wait()
	switch {
	case ctx.Err() != nil || ictx.Err() != nil:
		return &Failure{Code: CodeStartTimeout, Service: "postgres", Detail: "initdb was stopped"}
	case err != nil:
		return &Failure{Code: CodeStartFailed, Service: "postgres", Detail: "initdb failed", Err: err}
	}
	return nil
}

// identifyStarted waits until a just-started process shows argv (until exec has happened it
// still shows its parent's), then reads its identity.
func identifyStarted(ctx context.Context, pid int32, argv []string) (Identity, error) {
	for range 100 {
		if id, err := Identify(ctx, pid); err == nil && equal(id.Command, argv) {
			return id, nil
		}
		if !sleep(ctx, 20*time.Millisecond) {
			break
		}
	}
	return Identity{}, errors.New("supervisor: the program did not start")
}

func equal(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

// clearPostmasterPid handles a postmaster.pid left by an unclean exit: one whose process is gone,
// or is an unrelated program that reused its id, is removed so PostgreSQL can start; a live
// process that names this data folder but cannot be shown to be ours is left alone (never signal
// what we cannot identify): PostgreSQL then refuses to start and its log says why.
func (p *Postgres) clearPostmasterPid(ctx context.Context) error {
	raw, err := readFileIn(p.dataDir(), postmasterPIDFile)
	if err != nil {
		return nil
	}
	first, _, _ := strings.Cut(string(raw), "\n")
	pid, err := strconv.Atoi(strings.TrimSpace(first))
	if err == nil && pid > 0 && IsAlive(ctx, pid32(pid)) {
		id, err := Identify(ctx, pid32(pid))
		if err != nil || strings.Contains(strings.Join(id.Command, " "), p.dataDir()) {
			p.logger().Warn("postmaster.pid names a process the node cannot identify", "pid", pid)
			return nil
		}
		p.logger().Warn("postmaster.pid names another program; removing it", "pid", pid)
	} else {
		p.logger().Warn("removing a stale postmaster.pid")
	}
	return removeIn(p.dataDir(), postmasterPIDFile)
}

// launch starts the postmaster with pg_ctl (which drops administrator rights on Windows and
// detaches it from the node), then records its identity.
func (p *Postgres) launch(ctx context.Context, port int) error {
	if err := p.setPort(port); err != nil {
		return err
	}
	logPath := filepath.Join(p.Layout.LogsDir, "pg_ctl.log")
	// Supply the pinned executable so pg_ctl uses the same path as the identity check,
	// even when the configured data folder is reached through a filesystem alias.
	expected := p.postmasterArgv()
	if out, err := p.pgCtl(ctx, "start", "-D", p.dataDir(), "-p", expected[0], "-w", "-t", "120", "-l", logPath); err != nil {
		if ctx.Err() != nil {
			return &Failure{Code: CodeStartTimeout, Service: "postgres", Detail: "gave up waiting", Err: err}
		}
		return &Failure{Code: CodeStartFailed, Service: "postgres", Detail: "pg_ctl start: " + out, Err: err}
	}
	raw, err := readFileIn(p.dataDir(), postmasterPIDFile)
	if err != nil {
		return &Failure{Code: CodeStartFailed, Service: "postgres", Detail: "no postmaster.pid after start", Err: err}
	}
	first, _, _ := strings.Cut(string(raw), "\n")
	pid, err := strconv.Atoi(strings.TrimSpace(first))
	if err != nil {
		return &Failure{Code: CodeStartFailed, Service: "postgres", Detail: "bad postmaster.pid", Err: err}
	}
	id, err := identifyStarted(ctx, pid32(pid), expected)
	if err != nil {
		// Started, but not provably ours: stop it rather than leave a copy nobody records.
		found, _ := Identify(ctx, pid32(pid))
		_, _ = p.pgCtl(ctx, "stop", "-D", p.dataDir(), "-m", "fast", "-w", "-t", "60")
		return &Failure{Code: CodeStartFailed, Service: "postgres", Err: err,
			Detail: fmt.Sprintf("the postmaster runs %q, not %q", found.Command, expected)}
	}
	if _, err := WriteRecord(p.Layout.RunDir, "postgres", id); err != nil {
		// The caller's startup deadline may already have elapsed. Finish cleaning up the
		// postmaster before reporting that it could not be recorded.
		cleanup, cancel := context.WithTimeout(context.WithoutCancel(ctx), 85*time.Second)
		defer cancel()
		return &Failure{Code: CodeDataDirUnwritable, Service: "postgres", Detail: "cannot write the process record",
			Err: errors.Join(err, p.stopPostmaster(cleanup, id))}
	}
	p.setRunning(&id)
	return nil
}

// setPort writes the port into postgresql.auto.conf (its own file for settings the node owns).
func (p *Postgres) setPort(port int) error {
	return writeFileAtomic(p.dataDir(), "postgresql.auto.conf", []byte("# Written by the node.\nport = "+strconv.Itoa(port)+"\n"))
}

func (p *Postgres) pgCtl(ctx context.Context, args ...string) (string, error) {
	cmd := program(ctx, pgdist.Exe(p.bin, "pg_ctl"), args...)
	// pg_ctl's output goes to a file: postgres inherits the handles (on Windows) and would keep
	// a pipe open after pg_ctl exits.
	out, err := appendLog(p.Layout.LogsDir, "pg_ctl.out")
	if err != nil {
		return "", err
	}
	defer func() { _ = out.Close() }()
	cmd.Stdout, cmd.Stderr = out, out
	runErr := cmd.Run()
	if runErr != nil {
		raw, _ := readFileIn(p.Layout.LogsDir, "pg_ctl.out")
		if len(raw) > 2000 {
			raw = raw[len(raw)-2000:]
		}
		return string(raw), runErr
	}
	return "", nil
}

func (p *Postgres) setRunning(id *Identity) {
	wctx, cancel := context.WithCancel(context.Background())
	p.mu.Lock()
	p.running = id
	if p.watching != nil {
		p.watching()
	}
	p.watching = cancel
	p.mu.Unlock()
	go p.watch(wctx, *id)
}

// watch tells the supervisor when the running PostgreSQL stops on its own.
func (p *Postgres) watch(ctx context.Context, id Identity) {
	for sleep(ctx, 500*time.Millisecond) {
		if SameProcess(ctx, id) {
			continue
		}
		if ctx.Err() != nil {
			return
		}
		p.mu.Lock()
		ours := p.running != nil && p.running.PID == id.PID
		if ours {
			p.running = nil
		}
		fn := p.exitFn
		p.mu.Unlock()
		if ours && fn != nil {
			p.logger().Warn("postgres exited", "pid", id.PID)
			fn()
		}
		return
	}
}

func (p *Postgres) query(ctx context.Context, database, sql string, args ...any) (pgx.Rows, *pgx.Conn, error) {
	cctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	conn, err := pgx.Connect(cctx, p.DSN(database))
	if err != nil {
		return nil, nil, err
	}
	rows, err := conn.Query(ctx, sql, args...)
	if err != nil {
		_ = conn.Close(context.Background())
		return nil, nil, err
	}
	return rows, conn, nil
}

func (p *Postgres) ping(ctx context.Context) bool {
	rows, conn, err := p.query(ctx, "postgres", "SELECT 1")
	if err != nil {
		return false
	}
	rows.Close()
	_ = conn.Close(context.Background())
	return rows.Err() == nil
}

func (p *Postgres) waitReady(ctx context.Context) error {
	for {
		if p.Running() == nil {
			return &Failure{Code: CodeStartFailed, Service: "postgres", Detail: "exited while starting"}
		}
		if p.ping(ctx) {
			return nil
		}
		if !sleep(ctx, 200*time.Millisecond) {
			return &Failure{Code: CodeStartTimeout, Service: "postgres", Detail: "gave up waiting"}
		}
	}
}

func (p *Postgres) ensureDatabase(ctx context.Context) error {
	rows, conn, err := p.query(ctx, "postgres", "SELECT 1 FROM pg_database WHERE datname = $1", Database)
	if err != nil {
		return &Failure{Code: CodeStartFailed, Service: "postgres", Detail: "cannot read the databases", Err: err}
	}
	exists := rows.Next()
	rows.Close()
	defer func() { _ = conn.Close(context.Background()) }()
	if exists {
		return nil
	}
	if _, err := conn.Exec(ctx, createDatabase); err != nil {
		return &Failure{Code: CodeStartFailed, Service: "postgres", Detail: "cannot create the database", Err: err}
	}
	p.logger().Info("database created", "database", Database)
	return nil
}

// Check is one health check: the running PostgreSQL answers a query.
func (p *Postgres) Check(ctx context.Context) bool {
	return p.Running() != nil && p.ping(ctx)
}

// Stop ends a running initdb, then stops PostgreSQL with a fast shutdown (pg_ctl), and only
// then, if it is still the same process, by signals; its record is removed.
func (p *Postgres) Stop(ctx context.Context) error {
	p.mu.Lock()
	cancelInit := p.initdb
	running := p.running
	p.running = nil
	if p.watching != nil {
		p.watching()
		p.watching = nil
	}
	p.mu.Unlock()
	if cancelInit != nil {
		cancelInit()
	}
	if running == nil {
		return nil
	}
	if err := p.stopPostmaster(ctx, *running); err != nil {
		return err
	}
	return RemoveRecord(p.Layout.RunDir, "postgres", running.PID)
}

func (p *Postgres) stopPostmaster(ctx context.Context, id Identity) error {
	if _, err := p.pgCtl(ctx, "stop", "-D", p.dataDir(), "-m", "fast", "-w", "-t", "60"); err != nil {
		p.logger().Warn("pg_ctl stop failed; stopping by signal", "error", err)
	}
	TerminateIdentified(ctx, id, postmasterSteps)
	if err := ctx.Err(); err != nil {
		return fmt.Errorf("supervisor: cannot confirm postgres %d stopped: %w", id.PID, err)
	}
	if SameProcess(ctx, id) {
		return fmt.Errorf("supervisor: postgres %d did not stop", id.PID)
	}
	return nil
}

func appendFile(path, text string) error {
	root, err := os.OpenRoot(filepath.Dir(path))
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	f, err := root.OpenFile(filepath.Base(path), os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	if _, err := f.WriteString(text); err != nil {
		_ = f.Close()
		return err
	}
	return f.Close()
}

func appendLog(dir, name string) (*os.File, error) {
	root, err := os.OpenRoot(dir)
	if err != nil {
		return nil, err
	}
	defer func() { _ = root.Close() }()
	return root.OpenFile(name, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
}

// pid32 is a process id as gopsutil takes it; an id out of range is 0, which names no process.
func pid32(pid int) int32 {
	if pid < 1 || pid > math.MaxInt32 {
		return 0
	}
	return int32(pid)
}

// program is a PostgreSQL program, one of the pinned binaries, with its arguments after it.
func program(ctx context.Context, path string, args ...string) *exec.Cmd {
	cmd := exec.CommandContext(ctx, path)
	cmd.Args = append(cmd.Args, args...)
	return cmd
}

// clusterRuns reports whether pg_ctl finds a server running on the data folder.
func (p *Postgres) clusterRuns(ctx context.Context) bool {
	_, err := p.pgCtl(ctx, "status", "-D", p.dataDir())
	return err == nil
}
