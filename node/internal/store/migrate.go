// Package store holds the node's PostgreSQL schema and the migrator that brings a database to
// it (DIW-955). Migrations are SQL files embedded in the binary, numbered from 0000 with no gaps,
// and run forward only: each in its own transaction, recorded with its checksum, by one node at
// a time. A database migrated by a newer build, or whose recorded migrations differ from this
// build's, is refused rather than guessed at.
package store

import (
	"context"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"slices"
	"strconv"

	"github.com/jackc/pgx/v5"
)

//go:embed migrations/*.sql
var embedded embed.FS

// Migration is one SQL file.
type Migration struct {
	Version  int    // from the file name: 0003_runners.sql is 3
	Name     string // the file name without .sql: 0003_runners
	SQL      string
	Checksum string // SHA-256 of SQL, hex
}

// lockKey is the advisory lock every node takes to migrate ("nodemigr"). It is not the
// TypeScript server's key: the two never migrate the same database.
const lockKey int64 = 0x6e6f64656d696772

var fileName = regexp.MustCompile(`^(\d{4})_[a-z0-9_]+\.sql$`)

// ErrBusy is returned when another node holds the migration lock: it is migrating now.
var ErrBusy = errors.New("store: another node is migrating this database; try again when it has finished")

// MigrationError says which migration failed. The database is left at the version before it.
type MigrationError struct {
	Migration Migration
	Err       error
}

func (e *MigrationError) Error() string {
	return fmt.Sprintf("store: migration %s failed, the database stays at the version before it: %v", e.Migration.Name, e.Err)
}

func (e *MigrationError) Unwrap() error { return e.Err }

// Migrations are the migrations this build ships.
func Migrations() ([]Migration, error) {
	sub, err := fs.Sub(embedded, "migrations")
	if err != nil {
		return nil, err
	}
	return Load(sub)
}

// Load reads the migrations in the top folder of fsys: files named NNNN_name.sql, numbered
// from 0000 with no gap and no repeat. Any other file is refused, so a stray file cannot be
// skipped by mistake.
func Load(fsys fs.FS) ([]Migration, error) {
	entries, err := fs.ReadDir(fsys, ".")
	if err != nil {
		return nil, err
	}
	var out []Migration
	for _, e := range entries {
		if e.IsDir() {
			return nil, fmt.Errorf("store: unexpected folder %s among the migrations", e.Name())
		}
		m := fileName.FindStringSubmatch(e.Name())
		if m == nil {
			return nil, fmt.Errorf("store: %s is not a migration name (NNNN_name.sql)", e.Name())
		}
		version, _ := strconv.Atoi(m[1])
		raw, err := fs.ReadFile(fsys, e.Name())
		if err != nil {
			return nil, err
		}
		sum := sha256.Sum256(raw)
		out = append(out, Migration{
			Version: version, Name: e.Name()[:len(e.Name())-len(path.Ext(e.Name()))],
			SQL: string(raw), Checksum: hex.EncodeToString(sum[:]),
		})
	}
	slices.SortFunc(out, func(a, b Migration) int { return a.Version - b.Version })
	for i, m := range out {
		if m.Version != i {
			return nil, fmt.Errorf("store: migration %s found where %04d was expected (numbered from 0000, no gaps)", m.Name, i)
		}
	}
	return out, nil
}

// applied is a migration recorded in the database.
type applied struct {
	version  int
	name     string
	checksum string
}

// Migrate applies every migration of ms the database does not have yet, in order, and returns
// those it applied. It takes the migration lock without waiting: if another node holds it,
// Migrate returns ErrBusy. conn must be a connection of its own: the lock belongs to its session.
func Migrate(ctx context.Context, conn *pgx.Conn, ms []Migration) (done []Migration, err error) {
	var locked bool
	if err := conn.QueryRow(ctx, "SELECT pg_try_advisory_lock($1)", lockKey).Scan(&locked); err != nil {
		return nil, fmt.Errorf("store: taking the migration lock: %w", err)
	}
	if !locked {
		return nil, ErrBusy
	}
	defer func() {
		// The lock is the session's; if unlocking fails the caller closes the connection, which
		// releases it.
		if _, uerr := conn.Exec(ctx, "SELECT pg_advisory_unlock($1)", lockKey); uerr != nil && err == nil {
			err = fmt.Errorf("store: releasing the migration lock: %w", uerr)
		}
	}()
	if _, err := conn.Exec(ctx, `CREATE TABLE IF NOT EXISTS "schema_migrations" (
	"version" integer PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"checksum" text NOT NULL,
	"applied_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL
)`); err != nil {
		return nil, fmt.Errorf("store: preparing the migrations table: %w", err)
	}
	have, err := recorded(ctx, conn)
	if err != nil {
		return nil, err
	}
	if err := compatible(have, ms); err != nil {
		return nil, err
	}
	for _, m := range ms[len(have):] {
		if err := apply(ctx, conn, m); err != nil {
			return done, err
		}
		done = append(done, m)
	}
	return done, nil
}

func recorded(ctx context.Context, conn *pgx.Conn) ([]applied, error) {
	rows, err := conn.Query(ctx, `SELECT "version", "name", "checksum" FROM "schema_migrations" ORDER BY "version"`)
	if err != nil {
		return nil, fmt.Errorf("store: reading the applied migrations: %w", err)
	}
	have, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (applied, error) {
		var a applied
		err := row.Scan(&a.version, &a.name, &a.checksum)
		return a, err
	})
	if err != nil {
		return nil, fmt.Errorf("store: reading the applied migrations: %w", err)
	}
	return have, nil
}

// compatible checks that the database's migrations are the first of this build's, unchanged.
func compatible(have []applied, ms []Migration) error {
	for i, a := range have {
		if i >= len(ms) {
			return fmt.Errorf("store: the database has migration %s, which this build does not have: it was migrated by a newer node", a.name)
		}
		m := ms[i]
		if a.version != m.Version || a.name != m.Name {
			return fmt.Errorf("store: the database's migration %04d is %s, this build's is %s", a.version, a.name, m.Name)
		}
		if a.checksum != m.Checksum {
			return fmt.Errorf("store: migration %s was changed after it was applied (checksum %s, this build %s); migrations are never edited, only added", m.Name, a.checksum, m.Checksum)
		}
	}
	return nil
}

// apply runs one migration and records it, in one transaction: it is applied whole or not at all.
func apply(ctx context.Context, conn *pgx.Conn, m Migration) error {
	tx, err := conn.Begin(ctx)
	if err != nil {
		return &MigrationError{Migration: m, Err: err}
	}
	defer func() { _ = tx.Rollback(ctx) }() // after a commit this does nothing
	// No arguments: pgx sends the file with the simple protocol, so it may hold several statements.
	if _, err := tx.Exec(ctx, m.SQL); err != nil {
		return &MigrationError{Migration: m, Err: err}
	}
	if _, err := tx.Exec(ctx, `INSERT INTO "schema_migrations" ("version", "name", "checksum") VALUES ($1, $2, $3)`,
		m.Version, m.Name, m.Checksum); err != nil {
		return &MigrationError{Migration: m, Err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return &MigrationError{Migration: m, Err: err}
	}
	return nil
}

// Version is the highest migration applied to the database, or -1 when none has been.
func Version(ctx context.Context, conn *pgx.Conn) (int, error) {
	var exists bool
	if err := conn.QueryRow(ctx, `SELECT to_regclass('schema_migrations') IS NOT NULL`).Scan(&exists); err != nil {
		return 0, err
	}
	if !exists {
		return -1, nil
	}
	var v int
	err := conn.QueryRow(ctx, `SELECT coalesce(max("version"), -1) FROM "schema_migrations"`).Scan(&v)
	return v, err
}

// Prepare connects to the database at dsn and migrates it to this build's schema. It is what
// the node runs before it serves: an error here means the node must not start, and says why
// (which migration failed, or that another node is migrating).
func Prepare(ctx context.Context, dsn string) ([]Migration, error) {
	ms, err := Migrations()
	if err != nil {
		return nil, err
	}
	conn, err := pgx.Connect(ctx, dsn)
	if err != nil {
		return nil, fmt.Errorf("store: connecting to the database: %w", err)
	}
	defer func() { _ = conn.Close(context.WithoutCancel(ctx)) }()
	done, err := Migrate(ctx, conn, ms)
	if err != nil {
		return done, fmt.Errorf("the node cannot start: %w", err)
	}
	return done, nil
}
