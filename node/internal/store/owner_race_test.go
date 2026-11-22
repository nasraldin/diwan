package store

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
)

const secondOwnerID = "00000000-0000-4000-8000-0000000000a3"

// statement is one SQL statement with its arguments.
type statement struct {
	sql  string
	args []any
}

// race runs two transactions at level, interleaved: both begin (and read users, so under
// REPEATABLE READ both snapshots are taken now), the first runs its statement, the second runs
// its own while the first is still open, then the first commits and the second commits. It
// returns each transaction's error and whether the second statement waited for the first.
func race(t *testing.T, dsn string, level pgx.TxIsoLevel, first, second statement) (firstErr, secondErr error, waited bool) {
	t.Helper()
	ctx := context.WithoutCancel(t.Context())
	watcher := connect(t, dsn)
	a, bConn := begin(t, connect(t, dsn), level), connect(t, dsn)
	bPID := bConn.PgConn().PID()
	b := begin(t, bConn, level)
	_, firstErr = a.Exec(ctx, first.sql, first.args...)
	done := make(chan error, 1)
	go func() {
		_, err := b.Exec(ctx, second.sql, second.args...)
		done <- err
	}()
	// Whether the second statement is blocked is what PostgreSQL says, not a guess from the clock:
	// it either finishes, or its backend shows up waiting on a lock.
	secondErr, waited = blockedOrDone(t, watcher, bPID, done)
	firstErr = finish(ctx, a, firstErr)
	if waited {
		secondErr = <-done
	}
	return firstErr, finish(ctx, b, secondErr), waited
}

// blockedOrDone waits until the statement on the backend pid either finishes (its error is
// returned) or is waiting on a lock (waited is true), whichever PostgreSQL reports first. It
// has no time limit of its own: the test's context bounds it.
func blockedOrDone(t *testing.T, watcher *pgx.Conn, pid uint32, done <-chan error) (error, bool) {
	t.Helper()
	for {
		select {
		case err := <-done:
			return err, false
		default:
		}
		var blocked bool
		if err := watcher.QueryRow(t.Context(),
			`SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE pid = $1 AND wait_event_type = 'Lock')`,
			int64(pid)).Scan(&blocked); err != nil {
			t.Fatal(err)
		}
		if blocked {
			return nil, true
		}
		select {
		case err := <-done:
			return err, false
		case <-t.Context().Done():
			t.Fatal(t.Context().Err())
		case <-time.After(5 * time.Millisecond):
		}
	}
}

// finish commits tx, or rolls it back after err; it returns the transaction's error.
func finish(ctx context.Context, tx pgx.Tx, err error) error {
	if err != nil {
		_ = tx.Rollback(ctx)
		return err
	}
	return tx.Commit(ctx)
}

// begin starts a transaction at level and reads users once, so its snapshot is taken now.
func begin(t *testing.T, conn *pgx.Conn, level pgx.TxIsoLevel) pgx.Tx {
	t.Helper()
	tx, err := conn.BeginTx(t.Context(), pgx.TxOptions{IsoLevel: level})
	if err != nil {
		t.Fatal(err)
	}
	var n int
	if err := tx.QueryRow(t.Context(), `SELECT count(*) FROM users`).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return tx
}

// emptyInstallation is a migrated database with no account, and its DSN.
func emptyInstallation(t *testing.T) (string, *pgx.Conn) {
	t.Helper()
	dsn := newDatabase(t)
	conn := connect(t, dsn)
	if _, err := Migrate(t.Context(), conn, shipped(t)); err != nil {
		t.Fatal(err)
	}
	return dsn, conn
}

// people counts the Owners and the accounts that have not been removed.
func people(t *testing.T, conn *pgx.Conn) (owners, accounts int) {
	t.Helper()
	if err := conn.QueryRow(t.Context(),
		`SELECT count(*) FILTER (WHERE role = 'owner'), count(*) FROM users WHERE removed_at IS NULL`).Scan(&owners, &accounts); err != nil {
		t.Fatal(err)
	}
	return owners, accounts
}

// Two transactions, interleaved, each take away a different Owner of the two (demote, remove or
// delete). The second waits behind the first and must then be refused — by the Owner rule under
// READ COMMITTED, with a serialisation failure (40001) under REPEATABLE READ and SERIALIZABLE —
// so one Owner remains.
func TestTwoConcurrentChangesCannotLeaveNoOwner(t *testing.T) {
	changes := map[string]string{
		"demote": `UPDATE users SET role = 'admin' WHERE id = $1`,
		"remove": `UPDATE users SET removed_at = clock_timestamp() WHERE id = $1`,
		"delete": `DELETE FROM users WHERE id = $1`,
	}
	levels := map[string]struct {
		level pgx.TxIsoLevel
		code  string
	}{
		"read committed":  {pgx.ReadCommitted, "23000"},
		"repeatable read": {pgx.RepeatableRead, "40001"},
		"serializable":    {pgx.Serializable, "40001"},
	}
	for levelName, lv := range levels {
		for changeName, change := range changes {
			t.Run(levelName+"/"+changeName, func(t *testing.T) { concurrentChange(t, lv.level, lv.code, change) })
		}
	}
}

// concurrentChange takes the two Owners away in two interleaved transactions at level and
// checks the second is refused with code and one Owner remains.
func concurrentChange(t *testing.T, level pgx.TxIsoLevel, wantCode, change string) {
	t.Helper()
	dsn, setup := emptyInstallation(t)
	if err := addUser(setup, t, ownerID, "owner", "o1@example.com"); err != nil {
		t.Fatal(err)
	}
	if err := addUser(setup, t, secondOwnerID, "owner", "o2@example.com"); err != nil {
		t.Fatal(err)
	}
	firstErr, secondErr, waited := race(t, dsn, level,
		statement{change, []any{ownerID}}, statement{change, []any{secondOwnerID}})
	if firstErr != nil || !waited {
		t.Fatalf("first change: %v; second waited: %t", firstErr, waited)
	}
	if code(secondErr) != wantCode {
		t.Fatalf("second change: %v, want code %s", secondErr, wantCode)
	}
	if owners, _ := people(t, setup); owners != 1 {
		t.Fatalf("%d Owners remain, want 1", owners)
	}
}

// Two first accounts created at once on an empty installation. Both as Owners: both are kept,
// which ADR-0032 allows (at least one Owner, more are allowed); that only one person can make
// the first account is the single-use setup code's job (DIW-956), not the table's. Whatever the
// roles and the order, an installation is never left with accounts and no Owner.
func TestConcurrentFirstAccounts(t *testing.T) {
	cases := []struct {
		name              string
		firstRole, second string
		owners            int
		accounts          int
		// Under REPEATABLE READ the second transaction's snapshot predates the first's Owner, so
		// a Member added behind it is refused (fail closed; adding it again succeeds).
		accountsRR int
	}{
		{"two Owners", "owner", "owner", 2, 2, 2},
		{"a Member, then an Owner", "member", "owner", 1, 1, 1},
		{"an Owner, then a Member", "owner", "member", 1, 2, 1},
		{"two Members", "member", "member", 0, 0, 0},
	}
	insert := `INSERT INTO users (id, full_name, preferred_name, email, role) VALUES ($1, 'Full Name', 'Name', $2, $3)`
	for _, lv := range []pgx.TxIsoLevel{pgx.ReadCommitted, pgx.RepeatableRead} {
		for _, tc := range cases {
			t.Run(fmt.Sprintf("%s/%s", lv, tc.name), func(t *testing.T) {
				dsn, setup := emptyInstallation(t)
				firstErr, secondErr, _ := race(t, dsn, lv,
					statement{insert, []any{ownerID, "a@example.com", tc.firstRole}},
					statement{insert, []any{secondOwnerID, "b@example.com", tc.second}})
				want := tc.accounts
				if lv == pgx.RepeatableRead {
					want = tc.accountsRR
				}
				if owners, accounts := people(t, setup); owners != tc.owners || accounts != want {
					t.Fatalf("%d Owners and %d accounts, want %d and %d (first: %v, second: %v)",
						owners, accounts, tc.owners, want, firstErr, secondErr)
				}
			})
		}
	}
}
