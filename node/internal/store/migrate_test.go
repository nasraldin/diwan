package store

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"testing/fstest"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// identityTables are the Go node's additions over migrations 0000–0006 (DIW-955).
var identityTables = []string{"schema_migrations", "roles", "users", "memberships", "users_keep_an_owner", "users_serialise_changes"}

func TestTheShippedMigrationsAreNumberedWithoutGaps(t *testing.T) {
	ms := shipped(t)
	names := make([]string, len(ms))
	for i, m := range ms {
		names[i] = m.Name
	}
	want := []string{"0000_events", "0001_events_append_only", "0002_owner_auth", "0003_runners",
		"0004_runs", "0005_workspaces", "0006_usage", "0007_identity"}
	if !slices.Equal(names, want) {
		t.Fatalf("migrations %v, want %v", names, want)
	}
}

func TestMigratesAnEmptyDatabase(t *testing.T) {
	ms := shipped(t)
	conn := connect(t, newDatabase(t))
	done, err := Migrate(t.Context(), conn, ms)
	if err != nil {
		t.Fatal(err)
	}
	if len(done) != len(ms) {
		t.Fatalf("applied %d migrations, want %d", len(done), len(ms))
	}
	if v, err := Version(t.Context(), conn); err != nil || v != len(ms)-1 {
		t.Fatalf("Version = %d, %v; want %d", v, err, len(ms)-1)
	}
	// Running it again applies nothing: migrations are applied once.
	if again, err := Migrate(t.Context(), conn, ms); err != nil || len(again) != 0 {
		t.Fatalf("second Migrate applied %d, %v; want none", len(again), err)
	}
}

// From every earlier version, migrating to the latest gives the same schema as from empty.
func TestMigratesFromEveryEarlierVersion(t *testing.T) {
	ms := shipped(t)
	want := catalog(t, migrated(t, ms))
	for k := range ms[:len(ms)-1] {
		t.Run(ms[k].Name, func(t *testing.T) {
			conn := migrated(t, ms[:k+1])
			if v, _ := Version(t.Context(), conn); v != k {
				t.Fatalf("at %s the version is %d", ms[k].Name, v)
			}
			done, err := Migrate(t.Context(), conn, ms)
			if err != nil {
				t.Fatal(err)
			}
			if len(done) != len(ms)-k-1 {
				t.Fatalf("applied %d, want %d", len(done), len(ms)-k-1)
			}
			if onlyFrom, onlyEmpty := difference(catalog(t, conn), want); len(onlyFrom) > 0 || len(onlyEmpty) > 0 {
				t.Fatalf("schema differs from a database migrated from empty:\nonly here: %v\nonly from empty: %v", onlyFrom, onlyEmpty)
			}
		})
	}
}

// 0006 counts usage that was already in the event log (its backfill): a database at 0005 with a
// usage event gets one usage record for it.
func TestUsageStoredBefore0006IsBackfilled(t *testing.T) {
	ms := shipped(t)
	conn := migrated(t, ms[:6])
	ctx := t.Context()
	for _, q := range []string{
		`INSERT INTO runners (id, name, os, public_key, home_folder) VALUES ('00000000-0000-4000-8000-000000000001', 'm', 'linux', 'k', '/h')`,
		`INSERT INTO runs (id, runner_id, provider_account_id, adapter, task_key, title, slug, workspace, project, branch, prompt, stage, state, activity)
		 VALUES ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003',
		         'claude-code', 'AB-1', 't', 's', 'w', 'p', 'b', 'x', 'build', 'running', 'a')`,
		`INSERT INTO events (seq, type, payload, run_id, run_seq) VALUES (1, 'run.event',
		 '{"at":"2026-11-22T08:00:00Z","type":"usage","payload":{"inputTokens":10,"outputTokens":2,"cacheTokens":0,"costUsd":0.01,"exact":true}}',
		 '00000000-0000-4000-8000-000000000002', 0)`,
	} {
		if _, err := conn.Exec(ctx, q); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := Migrate(ctx, conn, ms); err != nil {
		t.Fatal(err)
	}
	var input, cost int64
	if err := conn.QueryRow(ctx, `SELECT input_tokens, cost_micro_usd FROM usage_records`).Scan(&input, &cost); err != nil {
		t.Fatal(err)
	}
	if input != 10 || cost != 10000 {
		t.Fatalf("backfilled record: %d tokens, %d micro-USD; want 10 and 10000", input, cost)
	}
}

// The schema of 0000–0006 is the TypeScript server's: its own SQL files (apps/server/drizzle),
// applied statement by statement as Drizzle does, give the same tables, columns, constraints,
// indexes, triggers, functions and sequences. The only difference allowed is the trigger
// function's name, which no longer carries the product name (ADR-0022).
func TestTheSchemaIsTheTypeScriptServers(t *testing.T) {
	ts := connect(t, newDatabase(t))
	applyTypeScriptMigrations(t, ts, shipped(t)[:7])
	tsCatalog := catalog(t, ts)
	for i, line := range tsCatalog {
		tsCatalog[i] = strings.ReplaceAll(line, "diwan_events_append_only", "events_append_only")
	}
	goCatalog := without(catalog(t, migrated(t, shipped(t))), identityTables...)
	if onlyTS, onlyGo := difference(tsCatalog, goCatalog); len(onlyTS) > 0 || len(onlyGo) > 0 {
		t.Fatalf("schemas differ:\nonly TypeScript: %v\nonly Go: %v", onlyTS, onlyGo)
	}
	if len(goCatalog) < 100 {
		t.Fatalf("compared only %d catalog lines; the comparison is not seeing the schema", len(goCatalog))
	}
}

// applyTypeScriptMigrations runs the TypeScript server's files of the same names as ms
// (apps/server/drizzle), statement by statement, as Drizzle does.
func applyTypeScriptMigrations(t *testing.T, conn *pgx.Conn, ms []Migration) {
	t.Helper()
	root, err := os.OpenRoot(filepath.Join("..", "..", "..", "apps", "server", "drizzle"))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	for _, m := range ms {
		raw, err := root.ReadFile(m.Name + ".sql")
		if err != nil {
			t.Fatal(err)
		}
		for _, stmt := range strings.Split(string(raw), "--> statement-breakpoint") {
			if strings.TrimSpace(stmt) == "" {
				continue
			}
			if _, err := conn.Exec(t.Context(), stmt); err != nil {
				t.Fatalf("%s (TypeScript): %v", m.Name, err)
			}
		}
	}
}

func TestEventsAreAppendOnly(t *testing.T) {
	conn := migrated(t, shipped(t))
	ctx := t.Context()
	if _, err := conn.Exec(ctx, `INSERT INTO events (seq, type, payload) VALUES (1, 'task.updated', '{}')`); err != nil {
		t.Fatal(err)
	}
	for _, q := range []string{`UPDATE events SET type = 'x'`, `DELETE FROM events`, `TRUNCATE events`} {
		_, err := conn.Exec(ctx, q)
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != "42501" {
			t.Errorf("%s: %v, want insufficient_privilege (42501)", q, err)
		}
	}
	var n int
	if err := conn.QueryRow(ctx, `SELECT count(*) FROM events`).Scan(&n); err != nil || n != 1 {
		t.Fatalf("events: %d rows, %v; want the one inserted", n, err)
	}
}

// While one node migrates (here, a migration that waits), a second is refused at once; once the
// first has finished, the second finds nothing to do.
func TestASecondNodeIsRefusedWhileOneMigrates(t *testing.T) {
	dsn := newDatabase(t)
	// A first migration that waits two seconds, then the shipped ones, each moved up by one.
	slow := append([]Migration{{Version: 0, Name: "0000_slow", SQL: "SELECT pg_sleep(2)", Checksum: "slow"}}, shipped(t)...)
	for i := range slow[1:] {
		slow[i+1].Version = i + 1
	}
	first, second := connect(t, dsn), connect(t, dsn)
	started := make(chan struct{})
	var wg sync.WaitGroup
	var firstErr error
	wg.Go(func() {
		close(started)
		_, firstErr = Migrate(t.Context(), first, slow)
	})
	<-started
	// Wait until the first holds the lock, so the second's refusal is not a race.
	waitForLock(t, second)
	if _, err := Migrate(t.Context(), second, slow); !errors.Is(err, ErrBusy) {
		t.Fatalf("second node while the first migrates: %v, want ErrBusy", err)
	}
	wg.Wait()
	if firstErr != nil {
		t.Fatal(firstErr)
	}
	if done, err := Migrate(t.Context(), second, slow); err != nil || len(done) != 0 {
		t.Fatalf("second node afterwards: applied %d, %v; want none", len(done), err)
	}
}

func waitForLock(t *testing.T, conn *pgx.Conn) {
	t.Helper()
	// No fixed number of tries: on a loaded machine the first node may take a while to get there.
	// The test's context bounds the wait.
	for {
		var held bool
		if err := conn.QueryRow(t.Context(),
			`SELECT EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND granted
			  AND database = (SELECT oid FROM pg_database WHERE datname = current_database()))`).Scan(&held); err != nil {
			t.Fatal(err)
		}
		if held {
			return
		}
		select {
		case <-t.Context().Done():
			t.Fatal(t.Context().Err())
		case <-time.After(10 * time.Millisecond):
		}
	}
}

// A migration that fails is undone whole: the database stays at the version before it, and the
// error, which stops the node from starting, names the migration.
func TestAFailedMigrationLeavesThePreviousVersion(t *testing.T) {
	ms, err := Load(fstest.MapFS{
		"0000_first.sql":  {Data: []byte(`CREATE TABLE first (id int PRIMARY KEY);`)},
		"0001_broken.sql": {Data: []byte(`CREATE TABLE second (id int PRIMARY KEY); INSERT INTO nowhere VALUES (1);`)},
		"0002_never.sql":  {Data: []byte(`CREATE TABLE third (id int PRIMARY KEY);`)},
	})
	if err != nil {
		t.Fatal(err)
	}
	conn := connect(t, newDatabase(t))
	done, err := Migrate(t.Context(), conn, ms)
	var me *MigrationError
	if !errors.As(err, &me) || me.Migration.Name != "0001_broken" {
		t.Fatalf("Migrate: %v, want a MigrationError for 0001_broken", err)
	}
	if !strings.Contains(err.Error(), "0001_broken") {
		t.Fatalf("the error does not name the migration: %v", err)
	}
	if len(done) != 1 || done[0].Name != "0000_first" {
		t.Fatalf("applied %v, want only 0000_first", done)
	}
	if v, _ := Version(t.Context(), conn); v != 0 {
		t.Fatalf("version %d after the failure, want 0", v)
	}
	var second, third bool
	if err := conn.QueryRow(t.Context(), `SELECT to_regclass('second') IS NOT NULL, to_regclass('third') IS NOT NULL`).Scan(&second, &third); err != nil {
		t.Fatal(err)
	}
	if second || third {
		t.Fatalf("tables left behind by the failed migration: second %t, third %t", second, third)
	}
}

func TestTheNodeRefusesToStartWhenTheDatabaseCannotBeMigrated(t *testing.T) {
	dsn := newDatabase(t)
	conn := connect(t, dsn)
	// A database migrated by a newer node: its last migration is one this build does not have.
	ms := shipped(t)
	if _, err := Migrate(t.Context(), conn, ms); err != nil {
		t.Fatal(err)
	}
	if _, err := conn.Exec(t.Context(), `INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, '9999_from_the_future', 'x')`, len(ms)); err != nil {
		t.Fatal(err)
	}
	_, err := Prepare(t.Context(), dsn)
	if err == nil || !strings.HasPrefix(err.Error(), "the node cannot start:") || !strings.Contains(err.Error(), "9999_from_the_future") {
		t.Fatalf("Prepare on a newer database: %v", err)
	}
}

func TestAnEditedMigrationIsRefused(t *testing.T) {
	ms := shipped(t)
	conn := migrated(t, ms)
	edited := slices.Clone(ms)
	edited[2].Checksum = "edited"
	if _, err := Migrate(t.Context(), conn, edited); err == nil || !strings.Contains(err.Error(), "changed after it was applied") {
		t.Fatalf("Migrate with an edited migration: %v", err)
	}
}

func TestLoadRefusesAGapAStrayFileAndAFolder(t *testing.T) {
	for name, fsys := range map[string]fstest.MapFS{
		"a gap":        {"0000_a.sql": {}, "0002_c.sql": {}},
		"not from 0":   {"0001_a.sql": {}},
		"a stray file": {"0000_a.sql": {}, "notes.txt": {}},
		"a folder":     {"0000_a.sql": {}, "old/0001_b.sql": {}},
	} {
		if _, err := Load(fsys); err == nil {
			t.Errorf("%s: Load accepted it", name)
		}
	}
}

func TestPrepareMigratesAndReports(t *testing.T) {
	dsn := newDatabase(t)
	done, err := Prepare(context.Background(), dsn)
	if err != nil || len(done) != len(shipped(t)) {
		t.Fatalf("Prepare: %d applied, %v", len(done), err)
	}
}
