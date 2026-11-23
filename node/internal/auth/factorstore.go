package auth

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

// TwoStep is a person's two-step sign-in: the active secret (nil when off), the last step used,
// and a secret being set up.
type TwoStep struct {
	SecretRef    *string
	PendingRef   *string
	LastUsedStep *int64
}

// credentialsOf is where a person's password, lock and two-step sign-in live: the owner row for
// the first account, their user_credentials row for anyone else.
func credentialsOf(ctx context.Context, x Executor, userID string) (attemptTable, error) {
	var first bool
	if err := x.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM owner WHERE owner_id = $1)`, userID).Scan(&first); err != nil {
		return attemptTable{}, err
	}
	if first {
		return ownerAttempts, nil
	}
	return userAttempts(userID), nil
}

// lockCredentials locks a person's credentials row until commit: the first lock of anything
// that changes their credentials, so every such change takes its locks in one order.
func lockCredentials(ctx context.Context, x Executor, userID string) (attemptTable, error) {
	creds, err := credentialsOf(ctx, x, userID)
	if err != nil {
		return attemptTable{}, err
	}
	_, err = creds.get(ctx, x, true)
	return creds, err
}

// getTwoStep reads the two-step state; the row is the one withAttemptLimit or withCaller holds.
func getTwoStep(ctx context.Context, x Executor, t attemptTable) (*TwoStep, error) {
	var s TwoStep
	err := x.QueryRow(ctx, `SELECT totp_secret_ref::text, totp_pending_secret_ref::text, totp_last_used_step FROM `+t.table+` WHERE `+t.where, t.arg).
		Scan(&s.SecretRef, &s.PendingRef, &s.LastUsedStep)
	if errors.Is(err, pgx.ErrNoRows) {
		return &TwoStep{}, nil
	}
	return &s, err
}

func setLastUsedStep(ctx context.Context, x Executor, t attemptTable, step int64) error {
	_, err := x.Exec(ctx, `UPDATE `+t.table+` SET totp_last_used_step = $2 WHERE `+t.where, t.arg, step)
	return wrap("use two-step code", err)
}

func setTwoStepPending(ctx context.Context, x Executor, t attemptTable, ref *string) error {
	_, err := x.Exec(ctx, `UPDATE `+t.table+` SET totp_pending_secret_ref = $2 WHERE `+t.where, t.arg, ref)
	return wrap("set two-step setup", err)
}

// setTwoStep turns two-step sign-in on with this secret, or off with nil; either way nothing is
// being set up any more. Delete the secrets it replaces after it, not before (the row points at
// them).
func setTwoStep(ctx context.Context, x Executor, t attemptTable, ref *string, confirmedAt *time.Time, lastUsed *int64) error {
	_, err := x.Exec(ctx, `UPDATE `+t.table+` SET totp_secret_ref = $2, totp_confirmed_at = $3, totp_last_used_step = $4,
		totp_pending_secret_ref = NULL WHERE `+t.where, t.arg, ref, confirmedAt, lastUsed)
	return wrap("set two-step sign-in", err)
}

const webauthnColumns = `id, user_id::text, name, public_key, counter, transports, device_id::text, device_type, backed_up, created_at, last_used_at`

func scanPasskey(row pgx.Row) (*Passkey, error) {
	var p Passkey
	err := row.Scan(&p.ID, &p.UserID, &p.Name, &p.PublicKey, &p.Counter, &p.Transports, &p.DeviceID, &p.DeviceType, &p.BackedUp, &p.CreatedAt, &p.LastUsedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return &p, err
}

func findPasskey(ctx context.Context, x Executor, id string, lock bool) (*Passkey, error) {
	return scanPasskey(x.QueryRow(ctx, `SELECT `+webauthnColumns+` FROM passkeys WHERE id = $1`+forUpdate(lock, ""), id))
}

// passkeysOf is a person's passkeys, oldest first.
func passkeysOf(ctx context.Context, x Executor, userID string) ([]Passkey, error) {
	rows, err := x.Query(ctx, `SELECT `+webauthnColumns+` FROM passkeys WHERE user_id = $1 ORDER BY created_at, id`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Passkey
	for rows.Next() {
		p, err := scanPasskey(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *p)
	}
	return out, rows.Err()
}

// insertPasskey saves a passkey; false when one with this credential id exists already.
func insertPasskey(ctx context.Context, x Executor, p *Passkey) (bool, error) {
	tag, err := x.Exec(ctx, `INSERT INTO passkeys (id, user_id, name, public_key, counter, transports, device_id, device_type, backed_up, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (id) DO NOTHING`,
		p.ID, p.UserID, p.Name, p.PublicKey, p.Counter, p.Transports, p.DeviceID, p.DeviceType, p.BackedUp, p.CreatedAt)
	return tag.RowsAffected() == 1, wrap("store passkey", err)
}

func usePasskey(ctx context.Context, x Executor, id string, counter int64, at time.Time) error {
	_, err := x.Exec(ctx, `UPDATE passkeys SET counter = $2, last_used_at = $3 WHERE id = $1`, id, counter, at)
	return wrap("use passkey", err)
}

// deleteSingleDevicePasskeys deletes every singleDevice passkey bound to a device. Transports are
// client hints nobody vouches for, so one that claims usb or nfc goes too (fail closed): a
// security key used on the device must be registered again.
func deleteSingleDevicePasskeys(ctx context.Context, x Executor, deviceID string) (int64, error) {
	tag, err := x.Exec(ctx, `DELETE FROM passkeys WHERE device_id = $1 AND device_type = 'singleDevice'`, deviceID)
	return tag.RowsAffected(), wrap("delete device passkeys", err)
}

// useRecoveryCode marks a person's unused code with this hash used, atomically; false when there
// is none (of two concurrent uses one wins).
func useRecoveryCode(ctx context.Context, x Executor, userID, hash string, at time.Time) (bool, error) {
	tag, err := x.Exec(ctx, `UPDATE recovery_codes SET used_at = $3 WHERE user_id = $1 AND hash = $2 AND used_at IS NULL`, userID, hash, at)
	return tag.RowsAffected() == 1, wrap("use recovery code", err)
}

func unusedRecoveryCodes(ctx context.Context, x Executor, userID string) (int, error) {
	var n int
	err := x.QueryRow(ctx, `SELECT count(*) FROM recovery_codes WHERE user_id = $1 AND used_at IS NULL`, userID).Scan(&n)
	return n, err
}

// replaceRecoveryCodes deletes a person's codes, used or not, and stores these hashes instead.
func replaceRecoveryCodes(ctx context.Context, x Executor, userID string, hashes []string, at time.Time) error {
	if _, err := x.Exec(ctx, `DELETE FROM recovery_codes WHERE user_id = $1`, userID); err != nil {
		return wrap("delete recovery codes", err)
	}
	for _, h := range hashes {
		if _, err := x.Exec(ctx, `INSERT INTO recovery_codes (user_id, hash, created_at) VALUES ($1, $2, $3)`, userID, h, at); err != nil {
			return wrap("store recovery code", err)
		}
	}
	return nil
}

// The anonymous sign-in challenge budget (apps/server/src/auth/store.ts): at most 60 issued in
// any minute across every copy of the node, checked and written under one transaction lock;
// used challenges still count until the minute passes.
const (
	challengeLock       = 0x64697763 // "diwc", the TypeScript server's key
	challengeWindow     = time.Minute
	challengesPerWindow = 60
)

// ChallengeLimited is the anonymous challenge budget spent: retry after RetryAfterSeconds.
type ChallengeLimited struct{ RetryAfterSeconds int }

func (e *ChallengeLimited) Error() string {
	return fmt.Sprintf("auth: too many passkey challenges; retry after %d s", e.RetryAfterSeconds)
}

// insertChallenge stores a challenge and prunes expired ones. Sign-in challenges are anonymous
// and share the budget; unlock and registration challenges belong to a session and do not.
func insertChallenge(ctx context.Context, x Executor, now func() time.Time, id, purpose, challenge string, sessionID *string) error {
	if purpose == ChallengeSignIn {
		if _, err := x.Exec(ctx, `SELECT pg_advisory_xact_lock($1)`, challengeLock); err != nil {
			return err
		}
	}
	// The clock after waiting for the budget lock, not before entering its queue.
	at := now()
	if _, err := x.Exec(ctx, `DELETE FROM webauthn_challenges WHERE expires_at <= $1`, at); err != nil {
		return err
	}
	if purpose == ChallengeSignIn {
		if err := checkChallengeBudget(ctx, x, at); err != nil {
			return err
		}
	}
	_, err := x.Exec(ctx, `INSERT INTO webauthn_challenges (id, purpose, challenge, session_id, expires_at, created_at)
		VALUES ($1, $2, $3, $4, $5, $6)`, id, purpose, challenge, sessionID, at.Add(ChallengeTTL), at)
	return wrap("store challenge", err)
}

func checkChallengeBudget(ctx context.Context, x Executor, at time.Time) error {
	rows, err := x.Query(ctx, `SELECT created_at FROM webauthn_challenges WHERE purpose = 'sign_in' AND created_at > $1
		ORDER BY created_at LIMIT $2`, at.Add(-challengeWindow), challengesPerWindow)
	if err != nil {
		return err
	}
	var times []time.Time
	for rows.Next() {
		var t time.Time
		if err := rows.Scan(&t); err != nil {
			rows.Close()
			return err
		}
		times = append(times, t)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	if len(times) >= challengesPerWindow {
		wait := times[0].Add(challengeWindow).Sub(at)
		return &ChallengeLimited{RetryAfterSeconds: max(1, int((wait+time.Second-1)/time.Second))}
	}
	return nil
}

// consumeChallenge uses up an unused, unexpired challenge with this id and purpose (and session,
// for unlock and registration) in one statement, so of two uses one wins. It returns the
// challenge, or false when there is no such challenge.
func consumeChallenge(ctx context.Context, x Executor, id, purpose string, sessionID *string, now time.Time) (string, bool, error) {
	if !uuidForm.MatchString(id) {
		return "", false, nil
	}
	var challenge string
	err := x.QueryRow(ctx, `UPDATE webauthn_challenges SET used_at = $4 WHERE id = $1 AND purpose = $2
		AND session_id IS NOT DISTINCT FROM $3::uuid AND used_at IS NULL AND expires_at > $4 RETURNING challenge`,
		id, purpose, sessionID, now).Scan(&challenge)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", false, nil
	}
	return challenge, err == nil, err
}
