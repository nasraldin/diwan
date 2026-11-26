package auth

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"os"
	"slices"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"node/internal/store"
	"node/internal/store/pgtest"
)

// cluster is the throwaway PostgreSQL 18 these tests run against; each test gets its own
// database, migrated by the node's own migrations.
var cluster *pgtest.Cluster

func TestMain(m *testing.M) { os.Exit(runTests(m)) }

func runTests(m *testing.M) int {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()
	c, err := pgtest.Start(ctx)
	if err != nil {
		fmt.Fprintln(os.Stderr, "auth tests need PostgreSQL and could not start it:", err)
		return 1
	}
	cluster = c
	code := m.Run()
	_ = c.Stop(context.Background())
	return code
}

// clock is a test clock that moves only when told (createTestClock in apps/server/test/clock.ts).
type clock struct {
	mu sync.Mutex
	at time.Time
}

func (c *clock) Now() time.Time { c.mu.Lock(); defer c.mu.Unlock(); return c.at }

func (c *clock) Advance(d time.Duration) { c.mu.Lock(); c.at = c.at.Add(d); c.mu.Unlock() }

// events records what would go to the event log, in order.
type events struct {
	mu   sync.Mutex
	list []Event
}

func (e *events) Append(_ context.Context, _ Executor, ev ...Event) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.list = append(e.list, ev...)
	return nil
}

func (e *events) types() []string {
	e.mu.Lock()
	defer e.mu.Unlock()
	out := make([]string, len(e.list))
	for i, ev := range e.list {
		out[i] = ev.Type
	}
	return out
}

func (e *events) reset() { e.mu.Lock(); e.list = nil; e.mu.Unlock() }

// streams records the closes a StreamCloser receives (each one is a 4401 close).
type streams struct {
	mu       sync.Mutex
	sessions []string
	devices  []string
}

func (s *streams) CloseSessions(ids []string) {
	s.mu.Lock()
	s.sessions = append(s.sessions, ids...)
	s.mu.Unlock()
}

func (s *streams) CloseDevice(id string) {
	s.mu.Lock()
	s.devices = append(s.devices, id)
	s.mu.Unlock()
}

func (s *streams) sessionClosed(id string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return slices.Contains(s.sessions, id)
}

func (s *streams) deviceClosed(id string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return slices.Contains(s.devices, id)
}

// notify renders notifications as plain records; the catalogs' text is the interface's (DIW-958).
type notify struct{}

type newDeviceNote struct{ DeviceID, Name string }
type failedNote struct{ Count, Minutes int }

func (notify) NewDevice(d *Device) any               { return newDeviceNote{d.ID, d.Name} }
func (notify) FailedAttempts(count, minutes int) any { return failedNote{count, minutes} }

// env is one test's node: its database, services and recorders.
type env struct {
	pool    *pgxpool.Pool
	clock   *clock
	events  *events
	streams *streams
	svc     *Service
	// first is the first account's sign-in, once signUpOwner has run.
	first *SignedIn
}

func newEnv(t *testing.T) *env {
	t.Helper()
	return newEnvBefore(t, "", nil)
}

// newEnvBefore migrates a new database up to (not including) the migration named before, runs
// setup on it as a node of that version would have left it, then migrates the rest.
func newEnvBefore(t *testing.T, before string, setup func(*pgx.Conn)) *env {
	t.Helper()
	ctx := t.Context()
	suffix := make([]byte, 6)
	_, _ = rand.Read(suffix)
	name := "t_" + hex.EncodeToString(suffix) // letters, digits and _ only: safe to quote
	admin, err := pgx.Connect(ctx, cluster.DSN("postgres"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := admin.Exec(ctx, `CREATE DATABASE "`+name+`"`); err != nil {
		t.Fatal(err)
	}
	_ = admin.Close(ctx)
	conn, err := pgx.Connect(ctx, cluster.DSN(name))
	if err != nil {
		t.Fatal(err)
	}
	ms, err := store.Migrations()
	if err != nil {
		t.Fatal(err)
	}
	if before != "" {
		i := slices.IndexFunc(ms, func(m store.Migration) bool { return m.Name == before })
		if i < 0 {
			t.Fatalf("no migration %s", before)
		}
		if _, err := store.Migrate(ctx, conn, ms[:i]); err != nil {
			t.Fatal(err)
		}
		setup(conn)
	}
	if _, err := store.Migrate(ctx, conn, ms); err != nil {
		t.Fatal(err)
	}
	_ = conn.Close(ctx)
	pool, err := pgxpool.New(ctx, cluster.DSN(name))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		pool.Close()
		c, err := pgx.Connect(context.Background(), cluster.DSN("postgres"))
		if err == nil {
			_, _ = c.Exec(context.Background(), `DROP DATABASE IF EXISTS "`+name+`" WITH (FORCE)`)
			_ = c.Close(context.Background())
		}
	})
	e := &env{pool: pool, clock: &clock{at: time.Date(2026, 11, 22, 9, 0, 0, 0, time.UTC)}, events: &events{}, streams: &streams{}}
	sessions := &Sessions{DB: pool, Streams: e.streams, Now: e.clock.Now}
	e.svc = &Service{DB: pool, Sessions: sessions, Events: e.events, Notify: notify{}, SecondFactors: newTestFactors(t, testWebAuthn)}
	return e
}

// The relying party the tests use (apps/server/test/server.ts).
const (
	testRPID   = "moca.example.test"
	testOrigin = "https://" + testRPID
)

var testWebAuthn = WebAuthnConfig{RPID: testRPID, RPName: "Moca Studio", Origins: []string{testOrigin}}

// newTestFactors makes second factors under a random secret key.
func newTestFactors(t *testing.T, cfg WebAuthnConfig) *SecondFactors {
	t.Helper()
	key := make([]byte, SecretKeyBytes)
	_, _ = rand.Read(key)
	f, err := NewSecondFactors(key, cfg, "Moca Studio")
	if err != nil {
		t.Fatal(err)
	}
	return f
}

const ownerPassword = "correct horse battery staple"

var mac = DeviceInfo{Name: "Nasr’s MacBook Pro", Platform: "macos", Locale: "en"}

// signUpOwner makes the first account (apps/server/test/auth.ts signUpOwner).
func (e *env) signUpOwner(t *testing.T) *SignedIn {
	t.Helper()
	in, err := e.svc.CreateFirstAccount(t.Context(), nil, FirstAccount{
		FullName: "Nasr Aldin", PreferredName: "Nasr", Email: "owner@example.com", Timezone: "Asia/Dubai",
		Password: ownerPassword, Device: mac,
	})
	if err != nil {
		t.Fatal(err)
	}
	e.first = in
	return in
}

// signInNewDevice signs the owner in on a device that has not signed in before.
func (e *env) signInNewDevice(t *testing.T, device DeviceInfo) *SignedIn {
	t.Helper()
	in, err := e.svc.SignInWithPassword(t.Context(), PasswordSignIn{Password: ownerPassword, Device: device})
	if err != nil {
		t.Fatal(err)
	}
	return in
}

func credentialOf(in *SignedIn) DeviceCredential {
	return DeviceCredential{DeviceID: in.Device.ID, DeviceKey: in.DeviceKey}
}

// live says whether an access token still authenticates (the TS tests' 200 from /v1/events).
func (e *env) live(t *testing.T, accessToken string) bool {
	t.Helper()
	s, _, err := e.svc.Sessions.Authenticate(t.Context(), accessToken)
	if err != nil {
		t.Fatal(err)
	}
	return s != nil
}

func (e *env) session(t *testing.T, id string) *Session {
	t.Helper()
	s, err := findSession(t.Context(), e.pool, "s.id = $1", id, false)
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func (e *env) device(t *testing.T, id string) *Device {
	t.Helper()
	d, err := findDevice(t.Context(), e.pool, id, false)
	if err != nil {
		t.Fatal(err)
	}
	return d
}
