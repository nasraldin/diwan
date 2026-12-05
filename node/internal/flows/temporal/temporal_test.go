package temporal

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

	"node/internal/flows"
	"node/internal/flows/flowstest"
	"node/internal/store"
	"node/internal/store/pgtest"
)

var testCluster *pgtest.Cluster

func TestMain(m *testing.M) { os.Exit(runTests(m)) }

func runTests(m *testing.M) int {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()
	c, err := pgtest.Start(ctx)
	if err != nil {
		// Never skip: the conformance suite is the evidence for the engine.
		fmt.Fprintln(os.Stderr, "the workflow tests need PostgreSQL and could not start it:", err)
		return 1
	}
	testCluster = c
	code := m.Run()
	if err := c.Stop(context.Background()); err != nil {
		fmt.Fprintln(os.Stderr, "stopping PostgreSQL:", err)
	}
	return code
}

// harness is Temporal in this process on its own two databases of the test cluster, with the
// node's database migrated beside them.
type harness struct {
	pg           PostgreSQL
	ports        Ports
	releasePorts func()
	db           *pgxpool.Pool
}

func (h *harness) Open(ctx context.Context, reg flows.Registry) (flows.Engine, error) {
	return Open(ctx, Options{PostgreSQL: h.pg, Ports: h.ports, ReleasePorts: h.releasePorts}, reg)
}

func (h *harness) DB() *pgxpool.Pool { return h.db }

// Erase drops the engine's two databases: its whole history.
func (h *harness) Erase(ctx context.Context) error {
	admin, err := pgx.Connect(ctx, testCluster.DSN("postgres"))
	if err != nil {
		return err
	}
	defer func() { _ = admin.Close(ctx) }()
	for _, db := range []string{h.pg.Default, h.pg.Visibility} {
		if _, err := admin.Exec(ctx, `DROP DATABASE IF EXISTS "`+db+`" WITH (FORCE)`); err != nil {
			return err
		}
	}
	return nil
}

func newHarness(t *testing.T) *harness {
	t.Helper()
	ctx := t.Context()
	suffix := make([]byte, 6)
	if _, err := rand.Read(suffix); err != nil {
		t.Fatal(err)
	}
	// Letters, digits and underscores only: safe to quote as they are.
	name := "t_" + hex.EncodeToString(suffix)
	admin, err := pgx.Connect(ctx, testCluster.DSN("postgres"))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = admin.Close(ctx) }()
	if _, err := admin.Exec(ctx, `CREATE DATABASE "`+name+`"`); err != nil {
		t.Fatal(err)
	}
	if _, err := store.Prepare(ctx, testCluster.DSN(name)); err != nil {
		t.Fatal(err)
	}
	db, err := pgxpool.New(ctx, testCluster.DSN(name))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(db.Close)
	cfg, err := pgx.ParseConfig(testCluster.DSN("postgres"))
	if err != nil {
		t.Fatal(err)
	}
	ports, release, err := FreePorts(ctx)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(release)
	return &harness{
		pg: PostgreSQL{
			Host: cfg.Host, Port: int(cfg.Port), User: cfg.User, Password: cfg.Password,
			Default: name + "_temporal", Visibility: name + "_visibility",
		},
		ports: ports, releasePorts: release, db: db,
	}
}

// TestConformance runs the suite every engine must pass against Temporal in this process
// (DIW-949: inside the node on a personal installation).
func TestConformance(t *testing.T) {
	flowstest.Run(t, newHarness(t))
}

func TestOpenRefusesAnInvalidRegistry(t *testing.T) {
	_, err := Open(t.Context(), Options{}, flows.Registry{Steps: []flows.Step{{Name: "x"}}})
	if err == nil {
		t.Fatal("Open accepted a step with no function")
	}
}
