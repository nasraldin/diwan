package events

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

	domainv1 "node/internal/gen/app/domain/v1"
	"node/internal/schema"
	"node/internal/store"
	"node/internal/store/pgtest"
)

// cluster is the throwaway PostgreSQL 18 the tests run against; each test gets its own database,
// migrated by the node's migrations.
var cluster *pgtest.Cluster

func TestMain(m *testing.M) { os.Exit(runTests(m)) }

func runTests(m *testing.M) int {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()
	c, err := pgtest.Start(ctx)
	if err != nil {
		fmt.Fprintln(os.Stderr, "event tests need PostgreSQL and could not start it:", err)
		return 1
	}
	cluster = c
	code := m.Run()
	_ = c.Stop(context.Background())
	return code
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

// device is a device.updated event (packages/contracts Device).
func device(name string) Event {
	return Event{Type: "device.updated", Payload: &domainv1.Device{
		Id: "00000000-0000-4000-8000-000000000002", Name: name, Platform: "macos", Locale: "en",
		LastSeenAt: "2026-11-07T11:13:00.000Z", CreatedAt: "2026-11-07T11:13:00.000Z",
	}}
}

// runEvent is a run.event of run, with its run seq.
func runEvent(t *testing.T, run string, seq int, summary string) Event {
	t.Helper()
	m := &domainv1.RunEvent{}
	raw := fmt.Sprintf(`{"runId":%q,"seq":%d,"at":"2026-11-07T11:13:00+04:00","type":"activity","payload":{"summary":%q}}`, run, seq, summary)
	if err := schema.UnmarshalJSON([]byte(raw), m); err != nil {
		t.Fatal(err)
	}
	return Event{Type: "run.event", Payload: m}
}

const (
	runA = "00000000-0000-4000-8000-000000000020"
	runB = "00000000-0000-4000-8000-000000000021"
)

func seqs(es []*domainv1.DomainEvent) []int64 {
	out := make([]int64, len(es))
	for i, e := range es {
		out[i] = int64(e.GetSeq())
	}
	return out
}
