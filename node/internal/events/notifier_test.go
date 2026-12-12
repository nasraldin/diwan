package events

import (
	"context"
	"errors"
	"slices"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

func TestTheNotifierDeliversEventsWrittenBeforeItCanConnect(t *testing.T) {
	pool := database(t)
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	if _, err := pool.Exec(ctx, `CREATE ROLE notifier_fixture NOLOGIN PASSWORD 'disposable notifier password'`); err != nil {
		t.Fatal("could not create the isolated notifier role")
	}
	t.Cleanup(func() {
		if _, err := pool.Exec(context.Background(), `DROP ROLE notifier_fixture`); err != nil {
			t.Error("could not remove the isolated notifier role")
		}
	})
	cfg := pool.Config().ConnConfig.Copy()
	cfg.User = "notifier_fixture"
	cfg.Password = "disposable notifier password"
	attempted := make(chan error, 1)
	var first sync.Once
	n := &Notifier{Connect: func(ctx context.Context) (*pgx.Conn, error) {
		connection, err := pgx.ConnectConfig(ctx, cfg.Copy())
		first.Do(func() { attempted <- err })
		return connection, err
	}}
	stopped := make(chan error, 1)
	go func() { stopped <- n.Run(ctx) }()
	defer func() {
		cancel()
		if err := <-stopped; !errors.Is(err, context.Canceled) && !errors.Is(err, context.DeadlineExceeded) {
			t.Errorf("the notifier ended unexpectedly: %v", err)
		}
	}()
	awaitNotifierRefusal(t, ctx, attempted)
	log := &Log{DB: pool}
	if _, err := log.Append(ctx, nil, device("Written before the listener attached")); err != nil {
		t.Fatal(err)
	}
	wake := n.Changed(n.Version())
	if _, err := pool.Exec(ctx, `ALTER ROLE notifier_fixture LOGIN`); err != nil {
		t.Fatal("could not restore the listener's login")
	}
	awaitNotifierWake(t, ctx, wake, "after connecting")
	select {
	case <-n.Ready():
	default:
		t.Fatal("the listener woke readers before it was ready")
	}
	page, err := log.List(ctx, 0, 10)
	if err != nil || !slices.Equal(seqs(page.Events), []int64{1}) {
		t.Fatalf("could not read the event written before LISTEN: %v", err)
	}
	wake = n.Changed(n.Version())
	if _, err := log.Append(ctx, nil, device("Written after the listener attached")); err != nil {
		t.Fatal(err)
	}
	awaitNotifierWake(t, ctx, wake, "on a live append")
	page, err = log.List(ctx, 1, 10)
	if err != nil || !slices.Equal(seqs(page.Events), []int64{2}) {
		t.Fatalf("could not read the live event after cursor 1: %v", err)
	}
}

func awaitNotifierRefusal(t *testing.T, ctx context.Context, attempted <-chan error) {
	t.Helper()
	select {
	case err := <-attempted:
		var refusal *pgconn.PgError
		if !errors.As(err, &refusal) || refusal.Code != "28000" {
			t.Fatal("PostgreSQL did not refuse the initial listener login")
		}
	case <-ctx.Done():
		t.Fatal("the notifier did not attempt to connect")
	}
}

func awaitNotifierWake(t *testing.T, ctx context.Context, wake <-chan struct{}, phase string) {
	t.Helper()
	select {
	case <-wake:
	case <-ctx.Done():
		t.Fatalf("the listener did not wake readers %s", phase)
	}
}
