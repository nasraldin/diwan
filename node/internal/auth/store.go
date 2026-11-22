package auth

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// Executor is a connection, a pool or a transaction: every store method runs on the one it is
// given, so a caller can group several in one transaction.
type Executor interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// Beginner starts transactions (a pgxpool.Pool or a pgx.Conn).
type Beginner interface {
	Executor
	Begin(ctx context.Context) (pgx.Tx, error)
}

// Device is a signed-in device (docs/04 Device), as the devices table holds it.
type Device struct {
	ID          string
	UserID      string // the person it belongs to (every device has one: migration 0008)
	Name        string
	Platform    string
	Locale      string
	KeyHash     string
	CreatedAt   time.Time
	LastSeenAt  time.Time
	ConfirmedAt *time.Time
	RevokedAt   *time.Time
}

// Session is a device session (docs/04 Session): only token hashes are stored.
type Session struct {
	ID                       string
	DeviceID                 string
	CreatedAt                time.Time
	LastActiveAt             time.Time
	AuthenticatedAt          time.Time
	ExpiresAt                time.Time
	IdleLockMinutes          int
	AccessTokenHash          string
	AccessExpiresAt          time.Time
	RefreshTokenHash         string
	PreviousRefreshTokenHash *string
	RefreshedAt              time.Time
	RevokedAt                *time.Time
}

// AttemptState is a failed-attempt lock: the owner's (0002) or an invited person's (0008).
type AttemptState struct {
	FailedAttempts int
	LockCount      int
	LockedUntil    *time.Time
}

const deviceColumns = `id, user_id::text, name, platform, locale, key_hash, created_at, last_seen_at, confirmed_at, revoked_at`

const sessionColumns = `s.id, s.device_id, s.created_at, s.last_active_at, s.authenticated_at, s.expires_at,
	s.idle_lock_minutes, s.access_token_hash, s.access_expires_at, s.refresh_token_hash,
	s.previous_refresh_token_hash, s.refreshed_at, s.revoked_at`

func scanDevice(row pgx.Row) (*Device, error) {
	var d Device
	err := row.Scan(&d.ID, &d.UserID, &d.Name, &d.Platform, &d.Locale, &d.KeyHash, &d.CreatedAt, &d.LastSeenAt, &d.ConfirmedAt, &d.RevokedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &d, nil
}

func scanSession(row pgx.Row) (*Session, error) {
	var s Session
	err := row.Scan(&s.ID, &s.DeviceID, &s.CreatedAt, &s.LastActiveAt, &s.AuthenticatedAt, &s.ExpiresAt,
		&s.IdleLockMinutes, &s.AccessTokenHash, &s.AccessExpiresAt, &s.RefreshTokenHash,
		&s.PreviousRefreshTokenHash, &s.RefreshedAt, &s.RevokedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &s, nil
}

func forUpdate(lock bool, of string) string {
	if lock {
		return " FOR UPDATE" + of
	}
	return ""
}

// ── Devices ──────────────────────────────────────────────────────────────

func insertDevice(ctx context.Context, x Executor, d *Device) error {
	_, err := x.Exec(ctx, `INSERT INTO devices (id, user_id, name, platform, locale, key_hash, created_at, last_seen_at, confirmed_at, revoked_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
		d.ID, d.UserID, d.Name, d.Platform, d.Locale, d.KeyHash, d.CreatedAt, d.LastSeenAt, d.ConfirmedAt, d.RevokedAt)
	return err
}

// findDevice is the device, revoked or not; lock holds its row until the transaction commits.
func findDevice(ctx context.Context, x Executor, id string, lock bool) (*Device, error) {
	return scanDevice(x.QueryRow(ctx, `SELECT `+deviceColumns+` FROM devices WHERE id = $1`+forUpdate(lock, ""), id))
}

// findDeviceByKey is the device with this id and key hash, revoked or not.
func findDeviceByKey(ctx context.Context, x Executor, id, keyHash string, lock bool) (*Device, error) {
	return scanDevice(x.QueryRow(ctx, `SELECT `+deviceColumns+` FROM devices WHERE id = $1 AND key_hash = $2`+forUpdate(lock, ""), id, keyHash))
}

func listDevices(ctx context.Context, x Executor) ([]Device, error) {
	rows, err := x.Query(ctx, `SELECT `+deviceColumns+` FROM devices ORDER BY created_at, id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Device
	for rows.Next() {
		d, err := scanDevice(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *d)
	}
	return out, rows.Err()
}

// deviceSeen records a known device signing in again.
func deviceSeen(ctx context.Context, x Executor, id, name, locale string, at time.Time) (*Device, error) {
	return scanDevice(x.QueryRow(ctx, `UPDATE devices SET name = $2, locale = $3, last_seen_at = $4 WHERE id = $1 RETURNING `+deviceColumns, id, name, locale, at))
}

func setDeviceRevoked(ctx context.Context, x Executor, id string, at time.Time) (*Device, error) {
	return scanDevice(x.QueryRow(ctx, `UPDATE devices SET revoked_at = $2 WHERE id = $1 RETURNING `+deviceColumns, id, at))
}

func setDeviceConfirmed(ctx context.Context, x Executor, id string, at time.Time) (*Device, error) {
	return scanDevice(x.QueryRow(ctx, `UPDATE devices SET confirmed_at = $2 WHERE id = $1 RETURNING `+deviceColumns, id, at))
}

// ── Sessions ─────────────────────────────────────────────────────────────

func insertSession(ctx context.Context, x Executor, s *Session) error {
	_, err := x.Exec(ctx, `INSERT INTO sessions (id, device_id, access_token_hash, access_expires_at, refresh_token_hash,
		previous_refresh_token_hash, refreshed_at, authenticated_at, last_active_at, expires_at, idle_lock_minutes, created_at, revoked_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
		s.ID, s.DeviceID, s.AccessTokenHash, s.AccessExpiresAt, s.RefreshTokenHash, s.PreviousRefreshTokenHash,
		s.RefreshedAt, s.AuthenticatedAt, s.LastActiveAt, s.ExpiresAt, s.IdleLockMinutes, s.CreatedAt, s.RevokedAt)
	return err
}

// findLiveDeviceSession is a session whose device is not revoked: revoking a device cuts its
// sessions whatever the path. lock holds the device row and then the session row (the order a
// device revoke writes them in).
func findLiveDeviceSession(ctx context.Context, x Executor, where string, arg any, lock bool) (*Session, error) {
	return scanSession(x.QueryRow(ctx, `SELECT `+sessionColumns+` FROM sessions s
		JOIN devices d ON d.id = s.device_id AND d.revoked_at IS NULL WHERE `+where+forUpdate(lock, " OF d, s"), arg))
}

// FindSessionByID is the session, or nil when it is unknown or its device is revoked.
func findSessionByID(ctx context.Context, x Executor, id string, lock bool) (*Session, error) {
	return findLiveDeviceSession(ctx, x, "s.id = $1", id, lock)
}

func findSessionByAccessHash(ctx context.Context, x Executor, hash string) (*Session, error) {
	return findLiveDeviceSession(ctx, x, "s.access_token_hash = $1", hash, false)
}

// findSession reads a session whatever its device's state.
func findSession(ctx context.Context, x Executor, where string, arg any, lock bool) (*Session, error) {
	return scanSession(x.QueryRow(ctx, `SELECT `+sessionColumns+` FROM sessions s WHERE `+where+forUpdate(lock, ""), arg))
}

func revokeSessionsWhere(ctx context.Context, x Executor, where string, arg any, at time.Time) ([]string, error) {
	rows, err := x.Query(ctx, `UPDATE sessions SET revoked_at = $2 WHERE `+where+` AND revoked_at IS NULL RETURNING id`, arg, at)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

// ── Failed-attempt locks ─────────────────────────────────────────────────

// attemptTable is where a lock lives: the owner row, a person's user_credentials row, or the
// sign_in_attempts row of an address with no active account (whose locks notify nobody).
type attemptTable struct {
	table, where string
	arg          any
	noAccount    bool
}

var ownerAttempts = attemptTable{table: "owner", where: "id = $1", arg: 1}

func userAttempts(userID string) attemptTable {
	return attemptTable{table: "user_credentials", where: "user_id = $1", arg: userID}
}

// PruneBatch is how many forgotten sign_in_attempts rows one sign-in deletes at most.
const PruneBatch = 100

// addressAttempts is the lock of an address with no active account, made when first needed.
// The same statement deletes up to PruneBatch other rows that hold nothing: their last failure is
// more than LockWindow ago (so a failure now would start again) and they are not locked.
func addressAttempts(ctx context.Context, x Executor, email string, now time.Time) (attemptTable, error) {
	hash := HashToken(strings.ToLower(strings.TrimSpace(email)))
	_, err := x.Exec(ctx, `WITH forgotten AS (
			DELETE FROM sign_in_attempts WHERE address_hash IN (
				SELECT address_hash FROM sign_in_attempts
				WHERE last_failed_at < $2 AND (locked_until IS NULL OR locked_until <= $3) AND address_hash <> $1
				ORDER BY last_failed_at LIMIT $4 FOR UPDATE SKIP LOCKED))
		INSERT INTO sign_in_attempts (address_hash, last_failed_at) VALUES ($1, $3) ON CONFLICT DO NOTHING`,
		hash, now.Add(-LockWindow), now, PruneBatch)
	return attemptTable{table: "sign_in_attempts", where: "address_hash = $1", arg: hash, noAccount: true}, err
}

func (a attemptTable) get(ctx context.Context, x Executor, lock bool) (*AttemptState, error) {
	var s AttemptState
	err := x.QueryRow(ctx, `SELECT failed_attempts, lock_count, locked_until FROM `+a.table+` WHERE `+a.where+forUpdate(lock, ""), a.arg).
		Scan(&s.FailedAttempts, &s.LockCount, &s.LockedUntil)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return &s, err
}

// addFailure adds one failed attempt in one statement and returns the state after it. A failure
// more than LockWindow after the one before starts the count and the escalation again.
func (a attemptTable) addFailure(ctx context.Context, x Executor, now time.Time) (*AttemptState, error) {
	var s AttemptState
	err := x.QueryRow(ctx, `UPDATE `+a.table+` SET
			failed_attempts = CASE WHEN coalesce(last_failed_at, '-infinity') < $2 THEN 1 ELSE failed_attempts + 1 END,
			lock_count = CASE WHEN coalesce(last_failed_at, '-infinity') < $2 THEN 0 ELSE lock_count END,
			last_failed_at = $3
		WHERE `+a.where+` RETURNING failed_attempts, lock_count, locked_until`, a.arg, now.Add(-LockWindow), now).
		Scan(&s.FailedAttempts, &s.LockCount, &s.LockedUntil)
	return &s, err
}

// lock locks sign-in until until: one more lock, and the failure count starts again.
func (a attemptTable) lock(ctx context.Context, x Executor, until time.Time) error {
	_, err := x.Exec(ctx, `UPDATE `+a.table+` SET locked_until = $2, lock_count = lock_count + 1, failed_attempts = 0 WHERE `+a.where, a.arg, until)
	return err
}

// reset is a successful sign-in: no failures, and the next lock is the shortest again.
func (a attemptTable) reset(ctx context.Context, x Executor) error {
	_, err := x.Exec(ctx, `UPDATE `+a.table+` SET failed_attempts = 0, lock_count = 0 WHERE `+a.where, a.arg)
	return err
}
