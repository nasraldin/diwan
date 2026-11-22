package store

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"node/internal/store/pgtest"
)

// cluster is the throwaway PostgreSQL every test of this package uses; each test gets its own
// database in it.
var cluster *pgtest.Cluster

func TestMain(m *testing.M) {
	os.Exit(runTests(m))
}

func runTests(m *testing.M) int {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()
	c, err := pgtest.Start(ctx)
	if err != nil {
		// Never skip: these tests are the evidence for the schema.
		fmt.Fprintln(os.Stderr, "store tests need PostgreSQL and could not start it:", err)
		return 1
	}
	cluster = c
	code := m.Run()
	if err := c.Stop(context.Background()); err != nil {
		fmt.Fprintln(os.Stderr, "stopping PostgreSQL:", err)
	}
	return code
}

// newDatabase creates an empty database for one test and returns its DSN.
func newDatabase(t *testing.T) string {
	t.Helper()
	suffix := make([]byte, 6)
	if _, err := rand.Read(suffix); err != nil {
		t.Fatal(err)
	}
	// Only letters, digits and an underscore: safe to quote as it is.
	name := "t_" + hex.EncodeToString(suffix)
	admin := connect(t, cluster.DSN("postgres"))
	if _, err := admin.Exec(t.Context(), `CREATE DATABASE "`+name+`"`); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		ctx := context.Background()
		c, err := pgx.Connect(ctx, cluster.DSN("postgres"))
		if err != nil {
			return
		}
		defer func() { _ = c.Close(ctx) }()
		_, _ = c.Exec(ctx, `DROP DATABASE IF EXISTS "`+name+`" WITH (FORCE)`)
	})
	return cluster.DSN(name)
}

// connect opens a connection that the test closes.
func connect(t *testing.T, dsn string) *pgx.Conn {
	t.Helper()
	conn, err := pgx.Connect(t.Context(), dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conn.Close(context.Background()) })
	return conn
}

// migrated is a new database migrated with ms, and a connection to it.
func migrated(t *testing.T, ms []Migration) *pgx.Conn {
	t.Helper()
	conn := connect(t, newDatabase(t))
	if _, err := Migrate(t.Context(), conn, ms); err != nil {
		t.Fatal(err)
	}
	return conn
}

func shipped(t *testing.T) []Migration {
	t.Helper()
	ms, err := Migrations()
	if err != nil {
		t.Fatal(err)
	}
	return ms
}
