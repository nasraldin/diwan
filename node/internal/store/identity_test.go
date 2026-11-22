package store

import (
	"errors"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

const (
	ownerID  = "00000000-0000-4000-8000-0000000000a1"
	memberID = "00000000-0000-4000-8000-0000000000a2"
	space    = "00000000-0000-4000-8000-0000000000b1"
)

func addUser(conn *pgx.Conn, t *testing.T, id, role, email string) error {
	t.Helper()
	_, err := conn.Exec(t.Context(),
		`INSERT INTO users (id, full_name, preferred_name, email, role) VALUES ($1, 'Full Name', 'Name', $2, $3)`, id, email, role)
	return err
}

func code(err error) string {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return pgErr.Code
	}
	return ""
}

func TestTheFourRolesAreSeededAndOthersRefused(t *testing.T) {
	conn := migrated(t, shipped(t))
	rows, err := conn.Query(t.Context(), `SELECT id FROM roles ORDER BY id`)
	if err != nil {
		t.Fatal(err)
	}
	roles, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		t.Fatal(err)
	}
	if want := []string{"admin", "member", "owner", "viewer"}; len(roles) != 4 || roles[0] != want[0] || roles[3] != want[3] {
		t.Fatalf("roles %v, want %v", roles, want)
	}
	if err := addUser(conn, t, ownerID, "superuser", "a@example.com"); code(err) != "23503" {
		t.Fatalf("a role that does not exist: %v, want foreign_key_violation", err)
	}
}

// The first account is an Owner, and the last Owner can be neither removed nor demoted.
func TestAnInstallationKeepsAnOwner(t *testing.T) {
	conn := migrated(t, shipped(t))
	ctx := t.Context()
	if err := addUser(conn, t, memberID, "member", "m@example.com"); code(err) != "23000" {
		t.Fatalf("a first account that is not an Owner: %v, want integrity_constraint_violation", err)
	}
	if err := addUser(conn, t, ownerID, "owner", "o@example.com"); err != nil {
		t.Fatal(err)
	}
	// Alone, the last Owner can be neither removed nor deleted either.
	for _, q := range []string{
		`UPDATE users SET removed_at = clock_timestamp() WHERE id = '` + ownerID + `'`,
		`DELETE FROM users WHERE id = '` + ownerID + `'`,
	} {
		if _, err := conn.Exec(ctx, q); code(err) != "23000" {
			t.Errorf("the only account: %s: %v, want integrity_constraint_violation", q, err)
		}
	}
	if err := addUser(conn, t, memberID, "member", "m@example.com"); err != nil {
		t.Fatal(err)
	}
	for _, q := range []string{
		`UPDATE users SET role = 'admin' WHERE id = '` + ownerID + `'`,
		`UPDATE users SET removed_at = clock_timestamp() WHERE id = '` + ownerID + `'`,
		`DELETE FROM users WHERE id = '` + ownerID + `'`,
	} {
		if _, err := conn.Exec(ctx, q); code(err) != "23000" {
			t.Errorf("%s: %v, want integrity_constraint_violation", q, err)
		}
	}
	// With a second Owner, the first can step down.
	if _, err := conn.Exec(ctx, `UPDATE users SET role = 'owner' WHERE id = '`+memberID+`'`); err != nil {
		t.Fatal(err)
	}
	if _, err := conn.Exec(ctx, `UPDATE users SET role = 'admin' WHERE id = '`+ownerID+`'`); err != nil {
		t.Fatalf("an Owner stepping down while another remains: %v", err)
	}
}

func TestOneAddressOneAccount(t *testing.T) {
	conn := migrated(t, shipped(t))
	if err := addUser(conn, t, ownerID, "owner", "Owner@Example.com"); err != nil {
		t.Fatal(err)
	}
	if err := addUser(conn, t, memberID, "member", "owner@example.com"); code(err) != "23505" {
		t.Fatalf("the same address in another case: %v, want unique_violation", err)
	}
}

func TestAMembershipHasExactlyOneScopeAndOneInForce(t *testing.T) {
	conn := migrated(t, shipped(t))
	ctx := t.Context()
	if err := addUser(conn, t, ownerID, "owner", "o@example.com"); err != nil {
		t.Fatal(err)
	}
	if err := addUser(conn, t, memberID, "member", "m@example.com"); err != nil {
		t.Fatal(err)
	}
	// In the table's column order: id, name, colour, icon, default preset, archived, created.
	if _, err := conn.Exec(ctx, `INSERT INTO workspaces VALUES ($1, 'W', 'teal', 'folder', 'balanced', NULL, clock_timestamp())`, space); err != nil {
		t.Fatal(err)
	}
	grant := `INSERT INTO memberships (id, user_id, workspace_id, project_id, granted_by) VALUES (gen_random_uuid(), $1, $2, $3, $4)`
	if _, err := conn.Exec(ctx, grant, memberID, nil, nil, ownerID); code(err) != "23514" {
		t.Fatalf("no scope: %v, want check_violation", err)
	}
	if _, err := conn.Exec(ctx, grant, memberID, space, "00000000-0000-4000-8000-0000000000c1", ownerID); code(err) != "23514" {
		t.Fatalf("two scopes: %v, want check_violation", err)
	}
	if _, err := conn.Exec(ctx, grant, memberID, space, nil, ownerID); err != nil {
		t.Fatal(err)
	}
	if _, err := conn.Exec(ctx, grant, memberID, space, nil, ownerID); code(err) != "23505" {
		t.Fatalf("a second membership in force for the same workspace: %v, want unique_violation", err)
	}
	if _, err := conn.Exec(ctx, `UPDATE memberships SET revoked_at = clock_timestamp()`); err != nil {
		t.Fatal(err)
	}
	if _, err := conn.Exec(ctx, grant, memberID, space, nil, ownerID); err != nil {
		t.Fatalf("granting again after a revocation: %v", err)
	}
	// Removing the workspace removes the access to it.
	if _, err := conn.Exec(ctx, `DELETE FROM workspaces`); err != nil {
		t.Fatal(err)
	}
	var n int
	if err := conn.QueryRow(ctx, `SELECT count(*) FROM memberships`).Scan(&n); err != nil || n != 0 {
		t.Fatalf("memberships after the workspace went: %d, %v", n, err)
	}
}
