package e2e

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"node/internal/store"
	"node/internal/store/pgtest"
)

var cluster *pgtest.Cluster

// TestMain is two programs: the tests, and — when the tests start themselves as a child with the
// server's environment set — the server those tests kill.
func TestMain(m *testing.M) { os.Exit(runMain(m)) }

func runMain(m *testing.M) int {
	if dsn := os.Getenv(serverDSN); dsn != "" {
		return runServer(dsn, os.Getenv(serverPort))
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()
	c, err := pgtest.Start(ctx)
	if err != nil {
		fmt.Fprintln(os.Stderr, "runner end-to-end tests need PostgreSQL and could not start it:", err)
		return 1
	}
	cluster = c
	code := m.Run()
	_ = c.Stop(context.Background())
	removeBuilt()
	return code
}

// database is a new migrated database; the test gets its pool and the DSN a server process uses.
func database(t *testing.T) (pool *pgxpool.Pool, dsn string) {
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
	migrations, err := store.Migrations()
	if err != nil {
		t.Fatal(err)
	}
	if _, err := store.Migrate(ctx, conn, migrations); err != nil {
		t.Fatal(err)
	}
	_ = conn.Close(ctx)
	pool, err = pgxpool.New(ctx, cluster.DSN(name))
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
	return pool, cluster.DSN(name)
}
