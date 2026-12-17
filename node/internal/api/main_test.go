package api

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"sync"
	"testing"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"node/internal/auth"
	"node/internal/events"
	authv1 "node/internal/gen/app/auth/v1"
	"node/internal/gen/app/auth/v1/authv1connect"
	"node/internal/gen/app/devices/v1/devicesv1connect"
	"node/internal/gen/app/people/v1/peoplev1connect"
	"node/internal/runner/channel"
	"node/internal/runs"
	"node/internal/store"
	"node/internal/store/pgtest"
	"node/internal/usage"
	"node/internal/workspaces"
)

// cluster is the throwaway PostgreSQL 18 the API tests run against; each test gets its own
// database, migrated by the node's migrations (as node/internal/auth's tests do).
var cluster *pgtest.Cluster

func TestMain(m *testing.M) { os.Exit(runTests(m)) }

func runTests(m *testing.M) int {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()
	c, err := pgtest.Start(ctx)
	if err != nil {
		fmt.Fprintln(os.Stderr, "API tests need PostgreSQL and could not start it:", err)
		return 1
	}
	cluster = c
	code := m.Run()
	_ = c.Stop(context.Background())
	return code
}

type testClock struct {
	mu sync.Mutex
	at time.Time
}

func (c *testClock) Now() time.Time          { c.mu.Lock(); defer c.mu.Unlock(); return c.at }
func (c *testClock) Advance(d time.Duration) { c.mu.Lock(); c.at = c.at.Add(d); c.mu.Unlock() }

type noEvents struct{}

func (noEvents) Append(context.Context, auth.Executor, ...auth.Event) error { return nil }

type noStreams struct{}

func (noStreams) CloseSessions([]string) {}
func (noStreams) CloseDevice(string)     {}

type noNotes struct{}

func (noNotes) NewDevice(*auth.Device) any  { return nil }
func (noNotes) FailedAttempts(int, int) any { return nil }

// node is the API on a fresh database, served on 127.0.0.1 by httptest.
type node struct {
	pool    *pgxpool.Pool
	url     string
	clock   *testClock
	svc     *auth.Service
	http    *http.Client
	auth    authv1connect.AuthServiceClient
	devices devicesv1connect.DeviceServiceClient
	people  peoplev1connect.PeopleServiceClient
	runner  *RunnerServer
	hub     *channel.Hub
	store   *channel.Store
}

func database(t *testing.T) *pgxpool.Pool {
	t.Helper()
	ctx := t.Context()
	suffix := make([]byte, 6)
	_, _ = rand.Read(suffix)
	name := "t_" + hex.EncodeToString(suffix)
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
		if c, err := pgx.Connect(context.Background(), cluster.DSN("postgres")); err == nil {
			_, _ = c.Exec(context.Background(), `DROP DATABASE IF EXISTS "`+name+`" WITH (FORCE)`)
			_ = c.Close(context.Background())
		}
	})
	return pool
}

// The relying party the tests use (apps/server/test/server.ts).
const (
	testRPID   = "diwan.example.test"
	testOrigin = "https://" + testRPID
)

// testFactors are passkeys, two-step codes and recovery codes under a random secret key.
func testFactors(t *testing.T) *auth.SecondFactors {
	t.Helper()
	key := make([]byte, auth.SecretKeyBytes)
	_, _ = rand.Read(key)
	f, err := auth.NewSecondFactors(key, auth.WebAuthnConfig{RPID: testRPID, RPName: "Diwan", Origins: []string{testOrigin}}, "Diwan")
	if err != nil {
		t.Fatal(err)
	}
	return f
}

// newNode starts the API with the services of DIW-956, DIW-957 and DIW-966 over a new database.
func newNode(t *testing.T, configure ...func(*Options)) *node {
	t.Helper()
	return newNodeOn(t, database(t), &testClock{at: time.Date(2026, 11, 22, 9, 0, 0, 0, time.UTC)}, testFactors(t), configure...)
}

// newNodeOn starts the API over this database: a second copy of the node when it is another's.
func newNodeOn(t *testing.T, pool *pgxpool.Pool, clock *testClock, factors *auth.SecondFactors, configure ...func(*Options)) *node {
	t.Helper()
	sessions := &auth.Sessions{DB: pool, Streams: noStreams{}, Now: clock.Now}
	svc := &auth.Service{DB: pool, Sessions: sessions, Events: noEvents{}, Notify: noNotes{}, SecondFactors: factors}
	eventLog := &events.Log{DB: pool}
	runnerStore := &channel.Store{DB: pool}
	runStore := &runs.Store{DB: pool}
	hubOpts := channel.HubOptions{
		Store:          runnerStore,
		EventLog:       eventLog,
		Now:            clock.Now,
		AuthTimeout:    time.Second,
		HelloTimeout:   time.Second,
		CommandTimeout: 3 * time.Second,
	}
	runs.Wire(&hubOpts, runStore)
	runnerHub := channel.NewHub(hubOpts)
	_ = runnerHub.Start(t.Context())
	runnerServer := &RunnerServer{
		Store:     runnerStore,
		Hub:       runnerHub,
		Auth:      svc,
		EventLog:  eventLog,
		Now:       clock.Now,
		OnRevoked: runStore.PauseRevoked,
	}
	opts := Options{
		Services: Services{
			System:  &System{Version: "1.2.3", Migrated: func(context.Context) bool { return true }},
			Auth:    &AuthServer{Auth: svc, LoopbackOnly: true},
			Devices: &DeviceServer{Auth: svc},
			People:  &PeopleServer{Auth: svc},
			// The event log with a notifier that never listens: enough for every method to be
			// served; newEventNode serves the real one.
			Events:     &EventServer{Log: eventLog, Notifier: &events.Notifier{}, Sessions: sessions, Streams: &StreamRegistry{}},
			Workspaces: &WorkspaceServer{Store: &workspaces.Store{DB: pool, Auth: svc, Events: noEvents{}, Now: clock.Now}},
			Owner:      &OwnerServer{Auth: svc},
			Usage:      &UsageServer{Auth: svc, Store: &usage.Store{DB: pool}, Now: clock.Now},
			Runner:     runnerServer,
			Runs:       &runs.Service{Store: runStore, Runners: runnerStore, Hub: runnerHub, Events: eventLog, Now: clock.Now},
		},
		Authn:  NewAuthenticator(svc),
		Guard:  GuardOptions{Listen: "127.0.0.1"},
		Limits: DefaultLimits(clock.Now),
	}
	for _, f := range configure {
		f(&opts)
	}
	ts := httptest.NewServer(New(opts))
	t.Cleanup(func() {
		runnerHub.Stop()
		ts.Close()
	})
	client := connect.NewClient(connecthttp.NewTransport(ts.Client(), ts.URL))
	return &node{
		pool: pool, url: ts.URL, clock: clock, svc: svc, http: ts.Client(),
		auth: authv1connect.NewAuthServiceClient(client), devices: devicesv1connect.NewDeviceServiceClient(client),
		people: peoplev1connect.NewPeopleServiceClient(client),
		runner: runnerServer, hub: runnerHub, store: runnerStore,
	}
}

var mac = &authv1.DeviceInfo{Name: "A test Mac", Platform: "macos", Locale: "en"}

const ownerPassword = "correct horse battery staple"

// signUpOwner makes the first account through the API (apps/server/test/auth.ts signUpOwner).
func (n *node) signUpOwner(t *testing.T) *authv1.SignIn {
	t.Helper()
	res, err := n.auth.CreateFirstAccount(t.Context(), &authv1.CreateFirstAccountRequest{
		FullName: "Alex Owner", PreferredName: "Alex", Email: "owner@example.com", Timezone: "Asia/Dubai",
		Password: ownerPassword, Device: mac,
	})
	if err != nil {
		t.Fatal(err)
	}
	return res.GetSignIn()
}

// as is a context whose calls carry the access token.
func as(ctx context.Context, token string) context.Context {
	ctx, info := connect.NewClientContext(ctx)
	info.RequestHeader().Set("Authorization", "Bearer "+token)
	return ctx
}

// codeOf is the ApiError code a call failed with.
func codeOf(err error) string {
	if body := ApiErrorOf(err); body != nil {
		return body.GetCode()
	}
	if err == nil {
		return ""
	}
	return "(no ApiError: " + err.Error() + ")"
}

func newServer(t *testing.T, h http.Handler) *httptest.Server {
	t.Helper()
	ts := httptest.NewServer(h)
	t.Cleanup(ts.Close)
	return ts
}
