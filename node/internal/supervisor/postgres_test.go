package supervisor

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/shirou/gopsutil/v4/process"

	"node/internal/supervisor/pgdist"
)

// The PostgreSQL cases of control-plane.integration.test.ts and postgres.test.ts, carried by
// name with the lifetime rule inverted (ADR-0023 point 3), against a real PostgreSQL 18.

// testBin is the pinned PostgreSQL, unpacked once in the user's cache folder (shared with the
// store's tests). A test that needs it fails when it cannot be had; it is never skipped.
func testBin(t *testing.T) string {
	t.Helper()
	name, ok := pgdist.Archive()
	if !ok {
		t.Fatal("no PostgreSQL build pinned for this system")
	}
	cache, err := os.UserCacheDir()
	if err != nil {
		t.Fatal(err)
	}
	base := filepath.Join(cache, "appnode-tests")
	bin, err := pgdist.Install(t.Context(), filepath.Join(base, "postgres-"+pgdist.Version+"-"+name), base)
	if err != nil {
		t.Fatalf("PostgreSQL is needed for this test: %v", err)
	}
	return bin
}

// testLogger writes the services' log lines into the test's output.
func testLogger(t *testing.T) *slog.Logger {
	return slog.New(slog.NewTextHandler(t.Output(), &slog.HandlerOptions{Level: slog.LevelDebug}))
}

func startServices(t *testing.T, root string) *Services {
	t.Helper()
	s := NewServices(root, testLogger(t), testBin(t))
	st := s.Supervisor.Start()
	if st.Phase != PhaseReady {
		cleanup(t, s)
		for _, name := range []string{"pg_ctl.out", "pg_ctl.log", "initdb.log"} {
			if raw, err := readFileIn(s.Layout.LogsDir, name); err == nil {
				t.Logf("%s:\n%s", name, raw)
			}
		}
		t.Fatalf("not ready: %+v %+v", st, st.Error)
	}
	return s
}

func cleanup(t *testing.T, s *Services) {
	t.Cleanup(func() { s.Supervisor.Stop() })
}

func queryOne(t *testing.T, dsn, sql string) string {
	t.Helper()
	conn, err := pgx.Connect(t.Context(), dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.Close(context.Background()) }()
	var v string
	if err := conn.QueryRow(t.Context(), sql).Scan(&v); err != nil {
		t.Fatal(err)
	}
	return v
}

// embedded control plane on a fresh data folder
func TestStartsPostgresOnAFreshDataFolderWithNoDocker(t *testing.T) {
	s := startServices(t, t.TempDir())
	cleanup(t, s)
	if got := queryOne(t, s.Postgres.DSN(Database), "SELECT current_database()"); got != Database {
		t.Fatalf("database %s", got)
	}
	if got := queryOne(t, s.Postgres.DSN(Database), "SHOW password_encryption"); got != "scram-sha-256" {
		t.Fatalf("password encryption %s", got)
	}
	info, err := os.Stat(filepath.Join(s.Layout.Postgres, "password"))
	if err != nil {
		t.Fatal(err)
	}
	// Owner-only by mode on macOS and Linux. Windows has no such mode: the file is in the user's
	// own data folder, protected by that folder's access list; the node sets no ACL itself.
	if runtime.GOOS != "windows" && info.Mode().Perm() != 0o600 {
		t.Fatalf("password file mode %v", info.Mode())
	}
	if len(RecordFiles(s.Layout.RunDir, "postgres")) != 1 {
		t.Fatal("no process record")
	}
}

func TestListensOn127001OnlyAndHasNoUnixSocket(t *testing.T) {
	s := startServices(t, t.TempDir())
	cleanup(t, s)
	if got := queryOne(t, s.Postgres.DSN("postgres"), "SHOW listen_addresses"); got != "127.0.0.1" {
		t.Fatalf("listen_addresses %s", got)
	}
	if got := queryOne(t, s.Postgres.DSN("postgres"), "SHOW unix_socket_directories"); got != "" {
		t.Fatalf("unix_socket_directories %q", got)
	}
}

func TestUsesPostgresLogDirectoryWithAnApostrophe(t *testing.T) {
	root := filepath.Join(t.TempDir(), "O'Brien")
	s := startServices(t, root)
	cleanup(t, s)
	if got := queryOne(t, s.Postgres.DSN(Database), "SHOW log_directory"); got != filepath.ToSlash(s.Layout.LogsDir) {
		t.Fatalf("log_directory %q, want %q", got, filepath.ToSlash(s.Layout.LogsDir))
	}
}

func TestRepairsTheManagedLogDirectoryInAnExistingCluster(t *testing.T) {
	root := filepath.Join(t.TempDir(), "O'Brien")
	s := startServices(t, root)
	cleanup(t, s)
	s.Supervisor.Stop()
	data := filepath.Join(s.Layout.Postgres, "data")
	config, err := readFileIn(data, postgresConfigFile)
	if err != nil {
		t.Fatal(err)
	}
	wantDirectory := filepath.ToSlash(s.Layout.LogsDir)
	legacy := strings.Replace(string(config), "log_directory = '"+escapePostgresPath(wantDirectory)+"'", "log_directory = '"+wantDirectory+"'", 1)
	if legacy == string(config) {
		t.Fatal("the installed configuration did not contain the managed log path")
	}
	legacy += "\nlog_min_duration_statement = 250ms\n"
	if err := writeFileAtomic(data, postgresConfigFile, []byte(legacy)); err != nil {
		t.Fatal(err)
	}

	again := startServices(t, root)
	cleanup(t, again)
	if got := queryOne(t, again.Postgres.DSN(Database), "SHOW log_directory"); got != wantDirectory {
		t.Fatalf("log_directory %q, want %q", got, wantDirectory)
	}
	if got := queryOne(t, again.Postgres.DSN(Database), "SHOW log_min_duration_statement"); got != "250ms" {
		t.Fatalf("the existing log duration setting changed: %q", got)
	}
}

// restart safety
func TestKeepsTheDataAndThePortAcrossARestart(t *testing.T) {
	root := t.TempDir()
	s := startServices(t, root)
	dsn := s.Postgres.DSN(Database)
	conn, err := pgx.Connect(t.Context(), dsn)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := conn.Exec(t.Context(), "CREATE TABLE kept (v text); INSERT INTO kept VALUES ('across')"); err != nil {
		t.Fatal(err)
	}
	_ = conn.Close(context.Background())
	s.Supervisor.Stop()
	again := startServices(t, root)
	cleanup(t, again)
	if again.Postgres.DSN(Database) != dsn {
		t.Fatal("the port or the password changed")
	}
	if got := queryOne(t, again.Postgres.DSN(Database), "SELECT v FROM kept"); got != "across" {
		t.Fatalf("lost the data: %q", got)
	}
}

func persistAClusterRow(t *testing.T, postgres *Postgres) {
	t.Helper()
	conn, err := pgx.Connect(t.Context(), postgres.DSN(Database))
	if err != nil {
		t.Fatal(err)
	}
	_, err = conn.Exec(t.Context(), "CREATE TABLE preserved AS SELECT 'kept'::text AS item")
	_ = conn.Close(context.Background())
	if err != nil {
		t.Fatal(err)
	}
}

func TestPostgresRefusesToReinitialiseAClusterMissingItsPassword(t *testing.T) {
	root := t.TempDir()
	s := startServices(t, root)
	cleanup(t, s)
	persistAClusterRow(t, s.Postgres)
	s.Supervisor.Stop()

	files, err := os.OpenRoot(s.Layout.Postgres)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = files.Close() }()
	if err := files.Rename("password", "password.saved"); err != nil {
		t.Fatal(err)
	}
	refused := NewServices(root, testLogger(t), testBin(t))
	cleanup(t, refused)
	st := refused.Supervisor.Start()
	if st.Phase != PhaseFailed || st.Error == nil || st.Error.Code != CodeStartFailed || st.Error.Service != "postgres" {
		t.Fatalf("startup without the existing database password: %+v", st)
	}
	refused.Supervisor.Stop()
	if err := files.Rename("password.saved", "password"); err != nil {
		t.Fatal(err)
	}
	again := startServices(t, root)
	cleanup(t, again)
	if got := queryOne(t, again.Postgres.DSN(Database), "SELECT item FROM preserved"); got != "kept" {
		t.Fatalf("restored database lost its committed row: %q", got)
	}
}

func TestStopsAndLeavesNoProcessBehind(t *testing.T) {
	s := startServices(t, t.TempDir())
	id := s.Postgres.Running()
	s.Supervisor.Stop()
	if id == nil || SameProcess(t.Context(), *id) {
		t.Fatal("postgres still runs after a stop")
	}
	if len(RecordFiles(s.Layout.RunDir, "postgres")) != 0 {
		t.Fatal("its record was left")
	}
}

func TestStoppingDuringPostgresAuthenticationFailurePreservesTheCluster(t *testing.T) {
	root := t.TempDir()
	initial := startServices(t, root)
	cleanup(t, initial)
	persistAClusterRow(t, initial.Postgres)
	initial.Supervisor.Stop()

	passwordFile := initial.Postgres.passwordFile()
	saved := passwordFile + ".saved"
	if err := os.Rename(passwordFile, saved); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(passwordFile, []byte("does-not-match-test-cluster\n"), 0o600); err != nil {
		t.Fatal(err)
	}

	rejected := NewServices(root, testLogger(t), testBin(t))
	cleanup(t, rejected)
	started := make(chan Status, 1)
	go func() { started <- rejected.Supervisor.Start() }()
	ctx, cancel := context.WithTimeout(t.Context(), 30*time.Second)
	defer cancel()
	postmaster := rejected.Postgres.Running()
	for postmaster == nil && sleep(ctx, 20*time.Millisecond) {
		postmaster = rejected.Postgres.Running()
	}
	if postmaster == nil {
		t.Fatal("the test cluster did not start listening")
	}
	conn, err := pgx.Connect(ctx, rejected.Postgres.DSN(Database))
	if conn != nil {
		_ = conn.Close(t.Context())
	}
	var denied *pgconn.PgError
	if !errors.As(err, &denied) || denied.Code != "28P01" {
		t.Fatal("PostgreSQL did not refuse authentication with the changed password file")
	}
	if status := rejected.Supervisor.Status(); status.Phase != PhaseStarting {
		t.Fatalf("an unauthenticated cluster was published as ready: %v", status.Phase)
	}
	rejected.Supervisor.Stop()
	<-started
	if SameProcess(t.Context(), *postmaster) || len(RecordFiles(rejected.Layout.RunDir, "postgres")) != 0 {
		t.Fatal("the postmaster or its process record survived the refused start")
	}
	if err := os.Remove(passwordFile); err != nil {
		t.Fatal(err)
	}
	if err := os.Rename(saved, passwordFile); err != nil {
		t.Fatal(err)
	}
	again := startServices(t, root)
	cleanup(t, again)
	if got := queryOne(t, again.Postgres.DSN(Database), "SELECT item FROM preserved"); got != "kept" {
		t.Fatalf("retry with the original password lost its committed row: %q", got)
	}
}

func TestPostgresClosesItsListenerWhenItsProcessRecordCannotBeWritten(t *testing.T) {
	root := t.TempDir()
	s := startServices(t, root)
	s.Supervisor.Stop()
	p := s.Postgres
	// Use the real cluster and only fail publication of the new process record.
	p.Layout.RunDir = filepath.Join(t.TempDir(), "record-folder")
	if err := os.WriteFile(p.Layout.RunDir, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if p.ping(context.Background()) {
			ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
			defer cancel()
			_, _ = p.pgCtl(ctx, "stop", "-D", p.dataDir(), "-m", "fast", "-w", "-t", "10")
		}
	})

	ctx, cancel := context.WithTimeout(t.Context(), 45*time.Second)
	defer cancel()
	var failure *Failure
	if err := p.Start(ctx); !errors.As(err, &failure) || failure.Code != CodeDataDirUnwritable {
		t.Fatalf("expected the process record write failure, got %v", err)
	}
	if p.ping(ctx) {
		t.Fatal("postgres still accepts queries after startup failed")
	}
	if _, err := os.Stat(filepath.Join(p.dataDir(), postmasterPIDFile)); !os.IsNotExist(err) {
		t.Fatalf("the database shutdown did not remove postmaster.pid: %v", err)
	}

	restarted := startServices(t, root)
	cleanup(t, restarted)
	if got := queryOne(t, restarted.Postgres.DSN(Database), "SELECT current_database()"); got != Database {
		t.Fatalf("retry opened database %q, want %q", got, Database)
	}
}

func TestRestartsPostgresAfterAnIndependentShutdownAndKeepsCommittedData(t *testing.T) {
	s := startServices(t, t.TempDir())
	cleanup(t, s)
	before := s.Postgres.Running()
	if before == nil {
		t.Fatal("no running postmaster")
	}
	dsn := s.Postgres.DSN(Database)
	conn, err := pgx.Connect(t.Context(), dsn)
	if err != nil {
		t.Fatal(err)
	}
	_, writeErr := conn.Exec(t.Context(), "CREATE TABLE restart_check AS SELECT 'persisted'::text AS value")
	closeErr := conn.Close(t.Context())
	if writeErr != nil || closeErr != nil {
		t.Fatalf("prepare committed data: write=%v close=%v", writeErr, closeErr)
	}

	ready := subscribeToPostgresRestart(t, s.Supervisor)
	ctx, cancel := context.WithTimeout(t.Context(), 30*time.Second)
	defer cancel()
	stop := program(ctx, pgdist.Exe(s.Postgres.Bin, "pg_ctl"), "-D", s.Postgres.dataDir(), "-m", "fast", "-w", "stop")
	if output, err := stop.CombinedOutput(); err != nil {
		t.Fatalf("stop the test cluster: %v: %s", err, output)
	}
	select {
	case <-ready:
	case <-ctx.Done():
		t.Fatalf("the supervisor did not restore PostgreSQL: %+v", s.Supervisor.Status())
	}
	after := s.Postgres.Running()
	if after == nil || SameProcess(ctx, *before) || !SameProcess(ctx, *after) {
		t.Fatal("the supervisor did not replace the stopped postmaster")
	}
	if s.Postgres.DSN(Database) != dsn {
		t.Fatal("the database endpoint changed on restart")
	}
	if got := queryOne(t, dsn, "SELECT value FROM restart_check"); got != "persisted" {
		t.Fatalf("lost the committed value: %q", got)
	}
}

func subscribeToPostgresRestart(t *testing.T, supervisor *Supervisor) <-chan struct{} {
	t.Helper()
	ready := make(chan struct{}, 1)
	unsubscribe := supervisor.Subscribe(func(status Status) {
		for _, service := range status.Services {
			if service.Name == "postgres" && service.State == StateReady && service.Restarts == 1 {
				select {
				case ready <- struct{}{}:
				default:
				}
			}
		}
	})
	t.Cleanup(unsubscribe)
	return ready
}

// node runs the helper as a node on root and returns once it reports ready (or fails), with a
// function that kills it (-9) and waits until it is gone.
func node(t *testing.T, root, mode string) (func(), string) {
	t.Helper()
	self, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	cmd := helperCommand(t, self)
	cmd.Env = append(os.Environ(), helperEnv+"="+mode, "SUPERVISOR_TEST_FOLDER="+root, "SUPERVISOR_TEST_BIN="+testBin(t))
	out, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	reaped := make(chan struct{})
	var once sync.Once
	t.Cleanup(func() {
		once.Do(func() {
			_ = cmd.Process.Kill()
			<-reaped
		})
	})
	lines := make(chan string, 1)
	go func() {
		line, _ := bufio.NewReader(out).ReadString('\n')
		lines <- strings.TrimSpace(line)
		_ = cmd.Wait()
		close(reaped)
	}()
	kill := func() {
		once.Do(func() {
			_ = cmd.Process.Kill()
			<-reaped
		})
	}
	select {
	case line := <-lines:
		return kill, line
	case <-time.After(3 * time.Minute):
		t.Fatal("the node did not report")
		return nil, ""
	}
}

// runHelperNode is the helper's node: it starts the services and reports.
func runHelperNode(mode string) {
	s := NewServices(os.Getenv("SUPERVISOR_TEST_FOLDER"), nil, os.Getenv("SUPERVISOR_TEST_BIN"))
	if mode == "node-initdb" {
		// Report as soon as initdb runs, so the test can kill the node during it.
		go func() {
			for {
				if initdbReadyToInterrupt(s.Layout.RunDir) {
					fmt.Println("initdb")
					return
				}
				time.Sleep(10 * time.Millisecond)
			}
		}()
	}
	st := s.Supervisor.Start()
	if st.Phase == PhaseReady && mode == "node" {
		fmt.Println("ready", s.Postgres.Running().PID)
	} else if st.Error != nil {
		fmt.Println("failed", st.Error.Code)
	}
	time.Sleep(2 * time.Minute)
}

// Windows' initdb wrapper must have started its restricted child before
// the crash test can exercise termination of the whole process tree.
func initdbReadyToInterrupt(dir string) bool {
	records := RecordFiles(dir, "initdb")
	if runtime.GOOS != "windows" {
		return len(records) > 0
	}
	ctx := context.Background()
	for _, file := range records {
		record, ok := ReadRecord(file)
		if !ok {
			continue
		}
		parent, err := process.NewProcessWithContext(ctx, record.PID)
		if err != nil {
			continue
		}
		children, err := parent.ChildrenWithContext(ctx)
		if err == nil && len(children) > 0 {
			return true
		}
	}
	return false
}

// The lifetime rule inverted: killing the node (kill -9) stops nothing it supervises; the node
// started again adopts the PostgreSQL that is still running, and does not start a second one.
func TestKillingTheNodeLeavesPostgresRunningAndTheRestartedNodeAdoptsIt(t *testing.T) {
	root := t.TempDir()
	kill, line := node(t, root, "node")
	if !strings.HasPrefix(line, "ready ") {
		t.Fatalf("node said %q", line)
	}
	kill()
	records := RecordFiles(NewLayout(root).RunDir, "postgres")
	if len(records) != 1 {
		t.Fatalf("records %v", records)
	}
	before, _ := ReadRecord(records[0])
	if !SameProcess(t.Context(), before.Identity) {
		t.Fatal("killing the node stopped its PostgreSQL")
	}
	s := startServices(t, root)
	cleanup(t, s)
	if got := s.Postgres.Running(); got == nil || got.PID != before.PID {
		t.Fatalf("not adopted: running %+v, was %d", got, before.PID)
	}
	if len(RecordFiles(s.Layout.RunDir, "postgres")) != 1 {
		t.Fatal("a second postgres was started")
	}
}

// A PostgreSQL left by a killed node is stopped by StopLeftover, by signals to the process its
// record names, with no program run from the data folder (service removal uses it).
func TestStopLeftoverStopsThePostgresAKilledNodeLeft(t *testing.T) {
	root := t.TempDir()
	kill, line := node(t, root, "node")
	if !strings.HasPrefix(line, "ready ") {
		t.Fatalf("node said %q", line)
	}
	kill()
	records := RecordFiles(NewLayout(root).RunDir, "postgres")
	if len(records) != 1 {
		t.Fatalf("records %v", records)
	}
	left, _ := ReadRecord(records[0])
	stopped := StopLeftover(t.Context(), root, testBin(t))
	if len(stopped) != 1 || stopped[0] != left.PID {
		t.Fatalf("stopped %v, want [%d]", stopped, left.PID)
	}
	if SameProcess(t.Context(), left.Identity) {
		t.Fatal("the leftover postgres still runs")
	}
	if len(RecordFiles(NewLayout(root).RunDir, "postgres")) != 0 {
		t.Fatal("its record is still there")
	}
}

// A client going away stops nothing: the services run until the node itself stops them.
func TestAClientExitingStopsNothing(t *testing.T) {
	s := startServices(t, t.TempDir())
	cleanup(t, s)
	id := s.Postgres.Running()
	unsubscribe := s.Supervisor.Subscribe(func(Status) {})
	unsubscribe() // the client's subscription ends, as when a window closes
	time.Sleep(time.Second)
	if !SameProcess(t.Context(), *id) || s.Supervisor.Status().Phase != PhaseReady {
		t.Fatal("a client going away stopped a service")
	}
}

func TestRemovesAPostmasterPidThatNamesAnotherProgram(t *testing.T) {
	root := t.TempDir()
	s := startServices(t, root)
	s.Supervisor.Stop()
	other, _ := spawn(t, "sleep", "not-postgres")
	pidFile := filepath.Join(NewLayout(root).Postgres, "data", "postmaster.pid")
	if err := os.WriteFile(pidFile, fmt.Appendf(nil, "%d\n%s\n", other.Process.Pid, "/elsewhere"), 0o600); err != nil {
		t.Fatal(err)
	}
	again := startServices(t, root)
	cleanup(t, again)
	if !alive(t, other) {
		t.Fatal("the other program was signalled")
	}
}

func TestReInitialisesAHalfInitialisedDatabaseFolderKeepingTheOldOneAside(t *testing.T) {
	root := t.TempDir()
	layout := NewLayout(root)
	if err := os.MkdirAll(filepath.Join(layout.Postgres, "data"), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(layout.Postgres, "data", "half"), []byte("x"), 0o600); err != nil {
		t.Fatal(err)
	}
	s := startServices(t, root)
	cleanup(t, s)
	matches, _ := filepath.Glob(filepath.Join(layout.Postgres, "data.incomplete-*", "half"))
	if len(matches) != 1 {
		t.Fatalf("the half-made folder was not kept aside: %v", matches)
	}
}

func TestRefusesASecondNodeOnTheSameDataFolder(t *testing.T) {
	root := t.TempDir()
	s := startServices(t, root)
	cleanup(t, s)
	second := NewServices(root, nil, testBin(t))
	cleanup(t, second)
	st := second.Supervisor.Start()
	if st.Phase != PhaseFailed || st.Error == nil || st.Error.Code != CodeDataDirLocked {
		t.Fatalf("second node: %+v %+v", st, st.Error)
	}
	if !SameProcess(t.Context(), *s.Postgres.Running()) {
		t.Fatal("the second node disturbed the first")
	}
}

// first-run initdb is supervised (R2 regression)
func TestAStartTimeoutDuringInitdbLeavesNoProcessTheNextLaunchRecoversTheFolder(t *testing.T) {
	root := t.TempDir()
	s := NewServices(root, testLogger(t), testBin(t))
	cleanup(t, s)
	s.Supervisor.opts.StartTimeout = 300 * time.Millisecond
	if st := s.Supervisor.Start(); st.Error == nil || st.Error.Code != CodeStartTimeout {
		t.Fatalf("status %+v", st)
	}
	s.Supervisor.Stop()
	if len(RecordFiles(s.Layout.RunDir, "initdb")) != 0 || initdbRuns(t, root) {
		t.Fatal("initdb was left running")
	}
	again := startServices(t, root)
	cleanup(t, again)
}

func TestStopDuringInitdbEndsItBeforeItResolves(t *testing.T) {
	root := t.TempDir()
	s := NewServices(root, testLogger(t), testBin(t))
	cleanup(t, s)
	done := make(chan Status, 1)
	go func() { done <- s.Supervisor.Start() }()
	until(t, func() bool { return len(RecordFiles(s.Layout.RunDir, "initdb")) > 0 })
	s.Supervisor.Stop()
	<-done
	if initdbRuns(t, root) {
		t.Fatal("initdb survived the stop")
	}
}

// An initdb orphaned by an unclean first run (R7 regression): the node is killed during initdb;
// the next start stops that initdb before it moves the folder aside and initialises again.
func TestAnOrphanedInitdbIsStoppedBeforeTheNextStartInitialisesAgain(t *testing.T) {
	root := t.TempDir()
	kill, line := node(t, root, "node-initdb")
	if line != "initdb" {
		t.Fatalf("node said %q", line)
	}
	kill()
	if runtime.GOOS == "windows" {
		until(t, func() bool { return !initdbRuns(t, root) })
	}
	s := startServices(t, root)
	cleanup(t, s)
	if initdbRuns(t, root) {
		t.Fatal("the orphaned initdb is still running")
	}
}

// initdbRuns reports whether an initdb for root's cluster still runs.
func initdbRuns(t *testing.T, root string) bool {
	t.Helper()
	building := filepath.Join(NewLayout(root).Postgres, "data.init")
	for _, file := range RecordFiles(NewLayout(root).RunDir, "initdb") {
		if r, ok := ReadRecord(file); ok && SameProcess(t.Context(), r.Identity) {
			return true
		}
	}
	// A record can be gone while the program is not: look for the program itself.
	procs, err := process.ProcessesWithContext(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range procs {
		if argv, err := p.CmdlineSliceWithContext(t.Context()); err == nil && slices.Contains(argv, "--pgdata="+building) && IsAlive(t.Context(), p.Pid) {
			return true
		}
	}
	return false
}

// postgresPackage
func TestUsesThePackageForThisSystemAndCPU(t *testing.T) {
	name, ok := pgdist.Archive()
	if !ok || name == "" {
		t.Fatal("no package for this system")
	}
}

func TestFailsWithBinaryMissingWhenPostgresIsMissing(t *testing.T) {
	s := NewServices(t.TempDir(), testLogger(t), t.TempDir()) // an empty folder: no programs
	cleanup(t, s)
	st := s.Supervisor.Start()
	if st.Error == nil || st.Error.Code != CodeBinaryMissing || st.Error.Service != "postgres" {
		t.Fatalf("status %+v", st)
	}
}

// health supervision: another program takes the recorded port while the node is down; the node
// starts PostgreSQL on another port, with its data.
func TestMovesToAnotherPortWhenAnotherProgramTakesIt(t *testing.T) {
	root := t.TempDir()
	s := startServices(t, root)
	before := s.Postgres.DSN(Database)
	recorded := s.Postgres.Ports.Recorded("postgres")
	s.Supervisor.Stop()
	var lc net.ListenConfig
	squatter, err := lc.Listen(t.Context(), "tcp", net.JoinHostPort("127.0.0.1", strconv.Itoa(recorded)))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = squatter.Close() }()
	again := startServices(t, root)
	cleanup(t, again)
	if again.Postgres.DSN(Database) == before || again.Postgres.Ports.Recorded("postgres") == recorded {
		t.Fatal("still on the taken port")
	}
	if got := queryOne(t, again.Postgres.DSN(Database), "SELECT current_database()"); got != Database {
		t.Fatal(got)
	}
}

func TestMovesToAnotherPortWhenItIsTakenAfterSelection(t *testing.T) {
	root := t.TempDir()
	services := startServices(t, root)
	cleanup(t, services)
	persistAClusterRow(t, services.Postgres)
	port := services.Postgres.Ports.Recorded("postgres")
	services.Supervisor.Stop()
	if err := os.WriteFile(filepath.Join(services.Postgres.dataDir(), postmasterPIDFile), []byte("stale\n"), 0o600); err != nil {
		t.Fatal(err)
	}

	var occupied atomic.Bool
	logger := slog.New(slog.NewTextHandler(t.Output(), &slog.HandlerOptions{
		ReplaceAttr: func(_ []string, attr slog.Attr) slog.Attr {
			// This warning is emitted after port selection, before PostgreSQL is launched.
			if attr.Key == slog.MessageKey && attr.Value.String() == "removing a stale postmaster.pid" {
				var lc net.ListenConfig
				listener, err := lc.Listen(t.Context(), "tcp", net.JoinHostPort("127.0.0.1", strconv.Itoa(port)))
				if err != nil {
					t.Error(err)
				} else {
					occupied.Store(true)
					t.Cleanup(func() { _ = listener.Close() })
				}
			}
			return attr
		},
	}))
	resumed := NewServices(root, logger, services.Postgres.Bin)
	cleanup(t, resumed)
	if status := resumed.Supervisor.Start(); status.Phase != PhaseReady {
		t.Fatalf("node did not recover from the port conflict: %+v", status.Error)
	}
	if !occupied.Load() || resumed.Postgres.Ports.Recorded("postgres") == port {
		t.Fatal("PostgreSQL did not move away from the occupied port")
	}
	if got := queryOne(t, resumed.Postgres.DSN(Database), "SELECT item FROM preserved"); got != "kept" {
		t.Fatal(got)
	}
}

func TestKeepsPublishedPostgresAddressDuringAnInProcessRestart(t *testing.T) {
	layout := NewLayout(t.TempDir())
	if err := layout.Prepare(); err != nil {
		t.Fatal(err)
	}
	postgres := &Postgres{
		Layout: layout, Ports: LoadFolderState(layout.StateFile), Bin: testBin(t), Logger: testLogger(t),
	}
	ctx, cancel := context.WithTimeout(t.Context(), 30*time.Second)
	defer cancel()
	t.Cleanup(func() {
		cleanup, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		if err := postgres.Stop(cleanup); err != nil {
			t.Error(err)
		}
	})
	if err := postgres.Start(ctx); err != nil {
		t.Fatal(err)
	}
	dsn := postgres.DSN(Database)
	if err := postgres.Stop(ctx); err != nil {
		t.Fatal(err)
	}
	port := postgres.Ports.Recorded("postgres")
	var lc net.ListenConfig
	occupant, err := lc.Listen(ctx, "tcp", net.JoinHostPort("127.0.0.1", strconv.Itoa(port)))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = occupant.Close() }()
	if err := postgres.Start(ctx); err == nil {
		t.Fatal("a live node's database silently restarted on another address")
	}
	if postgres.DSN(Database) != dsn || postgres.Ports.Recorded("postgres") != port {
		t.Fatal("a failed in-process restart changed the published address")
	}
	if err := occupant.Close(); err != nil {
		t.Fatal(err)
	}
	if err := postgres.Start(ctx); err != nil {
		t.Fatal(err)
	}
	if got := queryOne(t, dsn, "SELECT current_database()"); got != Database {
		t.Fatalf("the existing address serves the wrong database: %q", got)
	}
}
