package e2e

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"google.golang.org/protobuf/types/known/structpb"

	"node/internal/auth"
	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/runner"
	"node/internal/runner/channel"
	"node/internal/runner/connection"
	"node/internal/runner/keystore"
	"node/internal/runner/outbox"
)

// until waits for condition, failing with what it was waiting for.
func until(t *testing.T, what string, timeout time.Duration, condition func() bool) {
	t.Helper()
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		if condition() {
			return
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for %s", what)
}

// mintToken stores a one-time enrolment token on the server's database, as the owner's request
// for one would, and returns it.
func mintToken(t *testing.T, pool *pgxpool.Pool) string {
	t.Helper()
	token := auth.NewToken(auth.EnrollmentToken)
	now := time.Now().UTC()
	store := &channel.Store{DB: pool}
	if err := store.InsertEnrollment(t.Context(), nil, uuid.NewString(), auth.HashToken(token), now.Add(15*time.Minute), "", now); err != nil {
		t.Fatal(err)
	}
	return token
}

// storedSeqs are the run's events as the server stored them, in log order.
func storedSeqs(t *testing.T, pool *pgxpool.Pool, runID string) []int {
	t.Helper()
	rows, err := pool.Query(t.Context(), `SELECT run_seq FROM events WHERE run_id = $1 ORDER BY seq`, runID)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var seqs []int
	for rows.Next() {
		var seq int
		if err := rows.Scan(&seq); err != nil {
			t.Fatal(err)
		}
		seqs = append(seqs, seq)
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	return seqs
}

func runnerState(t *testing.T, pool *pgxpool.Pool, runnerID string) string {
	t.Helper()
	var state string
	if err := pool.QueryRow(t.Context(), `SELECT state FROM runners WHERE id = $1`, runnerID).Scan(&state); err != nil {
		t.Fatal(err)
	}
	return state
}

func sequence(from, to int) []int {
	var seqs []int
	for i := from; i <= to; i++ {
		seqs = append(seqs, i)
	}
	return seqs
}

func equal(a, b []int) bool {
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

// pendingRuns are the run folders still in the outbox (the tombstones do not count).
func pendingRuns(t *testing.T, folder string) int {
	t.Helper()
	entries, err := os.ReadDir(folder)
	if err != nil {
		t.Fatal(err)
	}
	n := 0
	for _, entry := range entries {
		if !strings.HasPrefix(entry.Name(), ".") {
			n++
		}
	}
	return n
}

// machine is an enrolled runner: its home folder and key stores.
type machine struct {
	home     string
	stores   *runner.KeyStores
	runnerID string
}

// world is a real server process on a real database, and one enrolled machine.
type world struct {
	pool   *pgxpool.Pool
	dsn    string
	port   int
	server *serverProcess
	machine
}

func newWorld(t *testing.T) *world {
	t.Helper()
	pool, dsn := database(t)
	w := &world{pool: pool, dsn: dsn, port: freePort(t)}
	w.server = startServer(t, dsn, w.port)

	folder := t.TempDir()
	w.stores = &runner.KeyStores{
		Identity: keystore.NewFileStore(filepath.Join(folder, "keys", "identity")),
		Secrets:  keystore.NewFileStore(filepath.Join(folder, "keys", "secrets")),
	}
	w.home = filepath.Join(folder, "Home")
	enrolled, err := runner.Enroll(t.Context(), runner.EnrollOptions{
		ServerURL: w.server.URL, Token: mintToken(t, pool), Home: w.home, Name: "MacBook", KeyStores: w.stores,
	})
	if err != nil {
		t.Fatal(err)
	}
	w.runnerID = enrolled.Runner.Id
	return w
}

// restartServer starts the server again on the same port and database.
func (w *world) restartServer(t *testing.T) { t.Helper(); w.server = startServer(t, w.dsn, w.port) }

// spec is a run for the runner to start.
func spec(runID string) channel.RunSpec {
	return channel.RunSpec{
		RunID: runID, Adapter: "scripted", ProviderAccountID: uuid.NewString(), Workspace: "acme", Project: "web",
		TaskKey: "DIW-12", Slug: "fix-it", BaseBranch: "main", Prompt: "do it", Secrets: []channel.RunSecret{},
	}
}

// agent is what the run manager will be (DIW-962 onwards), as far as the channel can tell: a
// run that writes events into the runner's outbox as it goes. It reports `steps` activities of
// `size` bytes, `every` apart, then finishes. With a gate, it waits for the gate before them.
type agent struct {
	steps int
	size  int
	every time.Duration
	gate  chan struct{}

	box  *outbox.Outbox
	quit chan struct{}
	wg   sync.WaitGroup

	mu      sync.Mutex
	active  []string
	settled map[string]chan struct{}
}

func newAgent(steps, size int, every time.Duration, gate chan struct{}) *agent {
	return &agent{steps: steps, size: size, every: every, gate: gate, quit: make(chan struct{}), settled: map[string]chan struct{}{}}
}

// factory is the runner's NewRuns.
func (a *agent) factory(env runner.RunsEnv) (runner.Runs, error) { a.box = env.Outbox; return a, nil }

func (a *agent) Recover(context.Context) error { return nil }
func (a *agent) Adapters() []*domainv1.RunnerAdapter {
	return []*domainv1.RunnerAdapter{{Id: "scripted", Version: "1.0.0"}}
}

func (a *agent) ActiveRuns() []string {
	a.mu.Lock()
	defer a.mu.Unlock()
	return append([]string{}, a.active...)
}

func (a *agent) ReserveStart(_ context.Context, s *channel.RunSpec) channel.PendingCommand {
	return func() (*channel.RunnerCommandError, error) {
		run, err := a.box.Create(s.RunID, s.Project)
		if err != nil {
			return nil, err
		}
		if err := run.Append(event(s.RunID, 0, "started", map[string]any{"adapter": "scripted", "adapterVersion": "1.0.0"})); err != nil {
			return nil, err
		}
		done := make(chan struct{})
		a.mu.Lock()
		a.active = append(a.active, s.RunID)
		a.settled[s.RunID] = done
		a.mu.Unlock()
		a.wg.Add(1)
		go a.play(run, s.RunID, done)
		return nil, nil
	}
}

// play is the agent's work: its events, then the end of the run.
func (a *agent) play(run *outbox.Run, runID string, done chan struct{}) {
	defer a.wg.Done()
	defer close(done)
	if a.gate != nil {
		select {
		case <-a.gate:
		case <-a.quit:
			return
		}
	}
	for step := 1; step <= a.steps; step++ {
		summary := fmt.Sprintf("Step %d", step)
		if a.size > 0 {
			summary = fmt.Sprintf("%-*d", a.size, step)
		}
		if err := run.Append(event(runID, int64(step), "activity", map[string]any{"summary": summary})); err != nil {
			return
		}
		select {
		case <-time.After(a.every):
		case <-a.quit:
			return
		}
	}
	if err := run.Append(event(runID, int64(a.steps+1), "finished", map[string]any{"outcome": "succeeded"})); err != nil {
		return
	}
	_ = run.Close()
	a.mu.Lock()
	a.active = nil
	a.mu.Unlock()
}

// wait blocks until the run has written its last event.
func (a *agent) wait(t *testing.T, runID string, timeout time.Duration) {
	t.Helper()
	a.mu.Lock()
	done := a.settled[runID]
	a.mu.Unlock()
	select {
	case <-done:
	case <-time.After(timeout):
		t.Fatal("timed out waiting for the run to settle")
	}
}

func unknown(runID string) (*channel.RunnerCommandError, error) {
	return &channel.RunnerCommandError{Code: "unknown_run", Message: "no run " + runID}, nil
}

func (a *agent) Send(_ context.Context, runID, _ string) (*channel.RunnerCommandError, error) {
	return unknown(runID)
}
func (a *agent) Pause(_ context.Context, runID string) (*channel.RunnerCommandError, error) {
	return unknown(runID)
}
func (a *agent) Stop(_ context.Context, runID string) (*channel.RunnerCommandError, error) {
	return unknown(runID)
}
func (a *agent) Discard(context.Context, string) error { return nil }
func (a *agent) Redact(text string) string             { return text }

// Shutdown stops the agent where it is: what it wrote is in the outbox.
func (a *agent) Shutdown(context.Context) error {
	select {
	case <-a.quit:
	default:
		close(a.quit)
	}
	a.wg.Wait()
	return nil
}

func event(runID string, seq int64, kind string, payload map[string]any) *domainv1.RunEvent {
	fields, err := structpb.NewStruct(payload)
	if err != nil {
		panic(err)
	}
	return &domainv1.RunEvent{RunId: runID, Seq: float64(seq), At: time.Now().UTC().Format(time.RFC3339), Type: kind, Payload: fields}
}

// startDaemon starts the machine's runner over its home folder with the agent as its runs.
func (m machine) startDaemon(t *testing.T, a *agent) *runner.Daemon {
	t.Helper()
	d, err := runner.Start(t.Context(), runner.Options{
		AuthorizeRun: func(context.Context, channel.RunSpec) error { return nil }, Version: "e2e", Home: m.home, KeyStores: m.stores, Runs: a.factory,
		MinBackoff: 100 * time.Millisecond, MaxBackoff: 400 * time.Millisecond,
	})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = d.Stop(context.Background()) })
	return d
}

func (m machine) outbox() string { return filepath.Join(m.home, ".diwan", "outbox") }

func online(d *runner.Daemon) bool { return d.State() == connection.StateOnline }
