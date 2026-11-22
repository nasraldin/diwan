package auth

import (
	"context"
	"errors"
	"slices"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"node/internal/store"
)

// The findings of the second and third security reviews of DIW-956, each as refusal tests.

// legacy is a database a node of 0007 made: the one owner, signed in on one device, with no
// users row and no devices.user_id. Migration 0008 then runs on it.
type legacy struct {
	e        *env
	ownerID  string
	deviceID string
	cred     DeviceCredential
	access   string
}

func newLegacy(t *testing.T) *legacy {
	t.Helper()
	l := &legacy{ownerID: newID(), deviceID: newID()}
	key := NewToken(DeviceToken)
	l.cred = DeviceCredential{DeviceID: l.deviceID, DeviceKey: key}
	l.access = NewToken(AccessToken)
	l.e = newEnvBefore(t, "0008_people", func(conn *pgx.Conn) {
		ctx := context.Background()
		now := time.Now().UTC()
		for _, q := range []struct {
			sql  string
			args []any
		}{
			{`INSERT INTO owner (owner_id, full_name, preferred_name, email, timezone, working_hours, update_preference, password_hash)
				VALUES ($1, 'Rana Haddad', 'Rana', 'owner@example.com', 'Asia/Dubai', $2, 'balanced', $3)`,
				[]any{l.ownerID, defaultWorkingHours, HashPassword(ownerPassword)}},
			{`INSERT INTO devices (id, name, platform, locale, key_hash, last_seen_at, confirmed_at) VALUES ($1, 'Old Mac', 'macos', 'en', $2, $3, $3)`,
				[]any{l.deviceID, HashToken(key), now}},
			{`INSERT INTO sessions (id, device_id, access_token_hash, access_expires_at, refresh_token_hash, refreshed_at,
				authenticated_at, last_active_at, expires_at, idle_lock_minutes) VALUES ($1, $2, $3, $4, $5, $6, $6, $6, $7, 30)`,
				[]any{newID(), l.deviceID, HashToken(l.access), now.Add(time.Hour), HashToken(NewToken(RefreshToken)), now, now.Add(30 * day)}},
		} {
			if _, err := conn.Exec(ctx, q.sql, q.args...); err != nil {
				t.Fatal(err)
			}
		}
	})
	// The test clock is now, so the session made just above is live.
	l.e.clock.at = time.Now().UTC()
	return l
}

// 1. A device made before 0008 belongs to the first account, and goes when it is removed.
func TestAPreMigrationDeviceGoesWithTheFirstAccount(t *testing.T) {
	l := newLegacy(t)
	ctx := context.Background()
	if d := l.e.device(t, l.deviceID); d.UserID != l.ownerID {
		t.Fatalf("0008 gave the device to %q, not the first account %q", d.UserID, l.ownerID)
	}
	if !l.e.live(t, l.access) {
		t.Fatal("the pre-0008 session is not live before the removal")
	}
	b := invite(l.e, t, l.ownerID, "b@example.com", RoleOwner).Device.UserID
	if err := l.e.svc.RemoveUser(ctx, b, l.ownerID); err != nil {
		t.Fatal(err)
	}
	if d := l.e.device(t, l.deviceID); d.RevokedAt == nil {
		t.Fatal("the pre-0008 device of the removed first account is not revoked")
	}
	if l.e.live(t, l.access) || !l.e.streams.deviceClosed(l.deviceID) {
		t.Fatal("the pre-0008 device's session is live or its stream open")
	}
}

// Migration 0008 refuses to guess: a device with no owner to give it to stops it, and the
// database stays at 0007.
func TestMigration0008RefusesDevicesWithoutAnOwner(t *testing.T) {
	ctx := t.Context()
	name := "t_orphan_" + newID()[:8]
	admin, err := pgx.Connect(ctx, cluster.DSN("postgres"))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = admin.Close(context.Background()) }()
	if _, err := admin.Exec(ctx, `CREATE DATABASE "`+name+`"`); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = admin.Exec(context.Background(), `DROP DATABASE IF EXISTS "`+name+`" WITH (FORCE)`) })
	conn, err := pgx.Connect(ctx, cluster.DSN(name))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.Close(context.Background()) }()
	ms, err := store.Migrations()
	if err != nil {
		t.Fatal(err)
	}
	i := slices.IndexFunc(ms, func(m store.Migration) bool { return m.Name == "0008_people" })
	if _, err := store.Migrate(ctx, conn, ms[:i]); err != nil {
		t.Fatal(err)
	}
	if _, err := conn.Exec(ctx, `INSERT INTO devices (id, name, platform, locale, key_hash, last_seen_at)
		VALUES ($1, 'Orphan', 'web', 'en', $2, now())`, newID(), HashToken("x")); err != nil {
		t.Fatal(err)
	}
	if _, err := store.Migrate(ctx, conn, ms); err == nil || !strings.Contains(err.Error(), "devices exist without an owner") {
		t.Fatalf("0008 with an orphan device: %v", err)
	}
	if v, err := store.Version(ctx, conn); err != nil || v != 7 {
		t.Fatalf("the database is at %d (%v), want 7", v, err)
	}
}

// 2. Another person cannot sign in as the first account's (pre-0008) device.
func TestAnotherPersonCannotUseTheFirstAccountsDevice(t *testing.T) {
	l := newLegacy(t)
	inv, err := l.e.svc.Invite(t.Context(), l.ownerID, "layla@example.com", RoleMember)
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := l.e.svc.AcceptInvitation(t.Context(), Acceptance{Token: inv.Token, FullName: "Layla", PreferredName: "Layla", Password: "another long passphrase", Device: mac}); err != nil {
		t.Fatal(err)
	}
	in, err := l.e.svc.SignInWithPassword(t.Context(), PasswordSignIn{Email: "layla@example.com", Password: "another long passphrase", Device: mac, Credential: &l.cred})
	if err != nil {
		t.Fatal(err)
	}
	if !in.IsNew || in.Device.ID == l.deviceID {
		t.Fatal("Layla signed in as the first account's device")
	}
	if d := l.e.device(t, l.deviceID); d.UserID != l.ownerID {
		t.Fatal("the first account's device changed hands")
	}
}

// 3. An unknown or removed address costs one password verification, as a real one does.
func TestEverySignInVerifiesOnePassword(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	gone := invite(e, t, e.ownerID(t), "gone@example.com", RoleMember).Device.UserID
	if err := e.svc.RemoveUser(t.Context(), e.ownerID(t), gone); err != nil {
		t.Fatal(err)
	}
	var calls atomic.Int32
	counted := verifyPassword
	verifyPassword = func(password, hash string) bool { calls.Add(1); return counted(password, hash) }
	t.Cleanup(func() { verifyPassword = counted })
	for _, email := range []string{"nobody@example.com", "gone@example.com", "owner@example.com"} {
		t.Run(email, func(t *testing.T) {
			calls.Store(0)
			_, err := e.svc.SignInWithPassword(t.Context(), PasswordSignIn{Email: email, Password: "a wrong password here", Device: mac})
			if !errors.Is(err, ErrSignInFailed) {
				t.Fatalf("%v", err)
			}
			if n := calls.Load(); n != 1 {
				t.Fatalf("%d password verifications, want 1", n)
			}
		})
	}
}

// 4. An unknown, a removed and a known address answer five wrong passwords alike, lock on the
// same schedule, and the unknown address is not stored.
func TestUnknownAndKnownAddressesLockAlike(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	gone := invite(e, t, e.ownerID(t), "gone@example.com", RoleMember).Device.UserID
	if err := e.svc.RemoveUser(t.Context(), e.ownerID(t), gone); err != nil {
		t.Fatal(err)
	}
	answers := func(email string) []string {
		var got []string
		for range MaxFailedAttempts + 1 {
			_, err := e.svc.SignInWithPassword(t.Context(), PasswordSignIn{Email: email, Password: "a wrong password here", Device: mac})
			got = append(got, answerOf(err, e.clock.Now()))
		}
		return got
	}
	want := answers("owner@example.com")
	if want[MaxFailedAttempts-1] != "locked 1m0s" || want[MaxFailedAttempts] != "locked 1m0s" {
		t.Fatalf("the known address answered %v", want)
	}
	for _, email := range []string{"  Nobody@Example.com ", "gone@example.com"} {
		if got := answers(email); !slices.Equal(got, want) {
			t.Fatalf("%q answered %v, the known address %v", email, got, want)
		}
	}
	// The next lock is longer, for every address alike.
	e.clock.Advance(2 * time.Minute)
	if got, want := answers("nobody@example.com"), answers("owner@example.com"); !slices.Equal(got, want) || got[MaxFailedAttempts-1] != "locked 5m0s" {
		t.Fatalf("after the first lock: unknown %v, known %v", got, want)
	}
	var stored int
	if err := e.pool.QueryRow(t.Context(), `SELECT count(*) FROM sign_in_attempts WHERE address_hash LIKE '%@%' OR address_hash = $1`,
		HashToken("nobody@example.com")).Scan(&stored); err != nil || stored != 1 {
		t.Fatalf("sign_in_attempts holds %d matching rows (%v), want the one hash", stored, err)
	}
}

// answerOf is what a sign-in answered, as the person sees it: refused, or locked for how long.
func answerOf(err error, now time.Time) string {
	var locked *Locked
	switch {
	case errors.As(err, &locked):
		return "locked " + locked.Until.Sub(now).Round(time.Minute).String()
	case errors.Is(err, ErrSignInFailed):
		return "refused"
	default:
		return "error: " + err.Error()
	}
}

// 5. Sign-in deletes sign_in_attempts rows that hold nothing, a bounded batch at a time, and never
// one that is locked or still inside its window; the known address forgets alike.
func TestForgottenAddressesArePruned(t *testing.T) {
	p := newPruning(t)
	for i := range PruneBatch + 5 {
		p.row("stale"+strconv.Itoa(i)+"@example.com", 3, 3, nil, p.now.Add(-LockWindow-time.Minute))
	}
	until := p.now.Add(30 * time.Minute)
	p.row("locked@example.com", 0, 1, &until, p.now.Add(-LockWindow-time.Minute)) // locked: kept, whatever its age
	p.row("recent@example.com", 4, 2, nil, p.now.Add(-LockWindow+time.Hour))      // inside its window: kept

	p.expect("new@example.com", "refused")
	if n := p.forgotten(); n != 5 {
		t.Fatalf("%d forgotten rows left after one attempt, want 5 (a batch of %d removed)", n, PruneBatch)
	}
	p.wrong("other@example.com")
	if n := p.forgotten(); n != 0 {
		t.Fatalf("%d forgotten rows left after two attempts", n)
	}
	if !p.has("locked@example.com") || !p.has("recent@example.com") {
		t.Fatal("a locked row, or one inside its window, was pruned")
	}
	p.expect("locked@example.com", "locked 30m0s")
	p.expect("recent@example.com", "locked 15m0s") // its fifth failure, third lock

	// The known address forgets after a quiet day too, so it answers as a pruned address would.
	if _, err := p.e.pool.Exec(t.Context(), `UPDATE owner SET failed_attempts = 4, lock_count = 3, last_failed_at = $1`, p.now.Add(-LockWindow-time.Minute)); err != nil {
		t.Fatal(err)
	}
	p.startsAgain("owner@example.com")
	p.startsAgain("stale0@example.com")
}

// pruning is the fixture of TestForgottenAddressesArePruned.
type pruning struct {
	t   *testing.T
	e   *env
	now time.Time
}

func newPruning(t *testing.T) *pruning {
	e := newEnv(t)
	e.signUpOwner(t)
	return &pruning{t: t, e: e, now: e.clock.Now()}
}

func (p *pruning) row(address string, failed, locks int, lockedUntil *time.Time, lastFailed time.Time) {
	if _, err := p.e.pool.Exec(p.t.Context(), `INSERT INTO sign_in_attempts (address_hash, failed_attempts, lock_count, locked_until, last_failed_at)
		VALUES ($1, $2, $3, $4, $5)`, HashToken(address), failed, locks, lockedUntil, lastFailed); err != nil {
		p.t.Fatal(err)
	}
}

func (p *pruning) count(sql string, arg any) int {
	var n int
	if err := p.e.pool.QueryRow(p.t.Context(), sql, arg).Scan(&n); err != nil {
		p.t.Fatal(err)
	}
	return n
}

func (p *pruning) has(address string) bool {
	return p.count(`SELECT count(*) FROM sign_in_attempts WHERE address_hash = $1`, HashToken(address)) == 1
}

// forgotten is how many rows are past their window and unlocked.
func (p *pruning) forgotten() int {
	return p.count(`SELECT count(*) FROM sign_in_attempts WHERE last_failed_at < $1 AND locked_until IS NULL`, p.now.Add(-LockWindow))
}

func (p *pruning) wrong(email string) string {
	_, err := p.e.svc.SignInWithPassword(p.t.Context(), PasswordSignIn{Email: email, Password: "a wrong password here", Device: mac})
	return answerOf(err, p.e.clock.Now())
}

func (p *pruning) expect(email, want string) {
	if got := p.wrong(email); got != want {
		p.t.Fatalf("%s answered %s, want %s", email, got, want)
	}
}

// startsAgain: after a quiet day, the count and the escalation start again.
func (p *pruning) startsAgain(email string) {
	for range MaxFailedAttempts - 1 {
		p.expect(email, "refused")
	}
	p.expect(email, "locked 1m0s")
}
