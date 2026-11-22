package auth

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"regexp"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
)

// Session lifetimes, as apps/server/src/auth/sessions.ts sets them.
const (
	// AccessTTL is how long an access token lasts.
	AccessTTL = 15 * time.Minute
	// RefreshTTL is how long a session lasts after its last refresh (sliding).
	RefreshTTL = 30 * 24 * time.Hour
	// RefreshGrace is how long the refresh token just replaced is accepted once more, from the
	// same device (a client whose answer was lost retries).
	RefreshGrace = 60 * time.Second
	// TouchInterval is how often last_active_at is written at most.
	TouchInterval = 30 * time.Second
	// ReauthWindow is how long after a sign-in or unlock credentials may be changed.
	ReauthWindow = 10 * time.Minute
)

// IdleLockMinutes is how long a session on each platform may be idle before it locks.
var IdleLockMinutes = map[string]int{"macos": 30, "web": 15, "ios": 5, "cli": 30}

var (
	accessTokenForm  = regexp.MustCompile(`^dwa_[A-Za-z0-9_-]{43}$`)
	refreshTokenForm = regexp.MustCompile(`^dwr_[A-Za-z0-9_-]{43}$`)
)

// SessionState is where a session stands: ended (revoked or past expiresAt), locked (idle for
// more than its lock minutes) or active.
type SessionState string

// The session states.
const (
	SessionActive SessionState = "active"
	SessionLocked SessionState = "locked"
	SessionEnded  SessionState = "ended"
)

// StateAt is where a session stands at now, ignoring its access token (streams outlive it).
func StateAt(s *Session, now time.Time) SessionState {
	if s.RevokedAt != nil || !now.Before(s.ExpiresAt) {
		return SessionEnded
	}
	if now.Sub(s.LastActiveAt) > time.Duration(s.IdleLockMinutes)*time.Minute {
		return SessionLocked
	}
	return SessionActive
}

// StreamCloser closes the open event streams of ended sessions or of a device with close code
// 4401 (StreamCloseCode.sessionEnded). The event stream (DIW-959) implements it.
type StreamCloser interface {
	CloseSessions(sessionIDs []string)
	CloseDevice(deviceID string)
}

// AfterCommit closes the streams of the sessions a call ended. Run it once the caller's
// transaction has committed; it does nothing the second time.
type AfterCommit func()

// TokenPair is what a client holds for a session.
type TokenPair struct {
	AccessToken      string
	AccessExpiresAt  time.Time
	RefreshToken     string
	RefreshExpiresAt time.Time
}

// DeviceCredential is what a device that signed in before proves itself with.
type DeviceCredential struct {
	DeviceID  string
	DeviceKey string
}

// ErrRefreshReused is a refresh token used again after its grace: the session is revoked.
var ErrRefreshReused = errors.New("auth: refresh token reused; the session is revoked")

// Sessions are device sessions (docs/14 §3): one rotating access and refresh token pair per
// signed-in device. Only token hashes are stored. Ending a session closes its event streams.
type Sessions struct {
	DB      Beginner
	Streams StreamCloser
	// Now is the clock every decision uses.
	Now func() time.Time
}

func (s *Sessions) now() time.Time { return s.Now().UTC().Truncate(time.Microsecond) }

// inTx runs work in tx, or in its own transaction, committing it.
func inTx[T any](ctx context.Context, db Beginner, tx Executor, work func(Executor) (T, error)) (T, error) {
	if tx != nil {
		return work(tx)
	}
	var zero T
	own, err := db.Begin(ctx)
	if err != nil {
		return zero, err
	}
	defer func() { _ = own.Rollback(ctx) }()
	out, err := work(own)
	if err != nil {
		return zero, err
	}
	return out, own.Commit(ctx)
}

func (s *Sessions) closer(sessionIDs []string, deviceID string) AfterCommit {
	var once sync.Once
	return func() {
		once.Do(func() {
			if s.Streams == nil {
				return
			}
			if deviceID != "" {
				s.Streams.CloseDevice(deviceID)
			}
			if len(sessionIDs) > 0 {
				s.Streams.CloseSessions(sessionIDs)
			}
		})
	}
}

func mint(now time.Time) (TokenPair, string, string) {
	p := TokenPair{
		AccessToken: NewToken(AccessToken), AccessExpiresAt: now.Add(AccessTTL),
		RefreshToken: NewToken(RefreshToken), RefreshExpiresAt: now.Add(RefreshTTL),
	}
	return p, HashToken(p.AccessToken), HashToken(p.RefreshToken)
}

// Issue signs a device in: a new session authenticated now, with fresh tokens. The device's
// earlier sessions are revoked (one session per device). With a caller's tx, their streams close
// when the caller runs the returned AfterCommit; without one, here once it has committed.
func (s *Sessions) Issue(ctx context.Context, deviceID, platform string, tx Executor) (*Session, TokenPair, AfterCommit, error) {
	type issued struct {
		session *Session
		tokens  TokenPair
		after   AfterCommit
	}
	minutes, ok := IdleLockMinutes[platform]
	if !ok {
		return nil, TokenPair{}, nil, fmt.Errorf("auth: unknown platform %q", platform)
	}
	out, err := inTx(ctx, s.DB, tx, func(x Executor) (issued, error) {
		if err := deviceOwnerActive(ctx, x, deviceID); err != nil {
			return issued{}, err
		}
		now := s.now()
		revoked, err := revokeSessionsWhere(ctx, x, "device_id = $1", deviceID, now)
		if err != nil {
			return issued{}, err
		}
		tokens, access, refresh := mint(now)
		session := &Session{
			ID: newID(), DeviceID: deviceID, CreatedAt: now, LastActiveAt: now, AuthenticatedAt: now,
			ExpiresAt: tokens.RefreshExpiresAt, IdleLockMinutes: minutes,
			AccessTokenHash: access, AccessExpiresAt: tokens.AccessExpiresAt,
			RefreshTokenHash: refresh, RefreshedAt: now,
		}
		if err := insertSession(ctx, x, session); err != nil {
			return issued{}, err
		}
		return issued{session, tokens, s.closer(revoked, "")}, nil
	})
	if err != nil {
		return nil, TokenPair{}, nil, err
	}
	if tx == nil {
		out.after()
	}
	return out.session, out.tokens, out.after, nil
}

// ErrDeviceUnusable: the device is unknown or revoked, or its person has been removed.
var ErrDeviceUnusable = errors.New("auth: the device or its person cannot sign in")

// deviceOwnerActive refuses to issue a session for a revoked device or a removed person's
// device (defence in depth: sign-in checks the person first). It holds the person's row FOR
// SHARE until the transaction commits.
func deviceOwnerActive(ctx context.Context, x Executor, deviceID string) error {
	var revoked, removed *time.Time
	err := x.QueryRow(ctx, `SELECT d.revoked_at, u.removed_at FROM devices d
		JOIN users u ON u.id = d.user_id WHERE d.id = $1 FOR SHARE OF d, u`, deviceID).Scan(&revoked, &removed)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrDeviceUnusable
	}
	if err != nil {
		return err
	}
	if revoked != nil || removed != nil {
		return ErrDeviceUnusable
	}
	return nil
}

// Authenticate is the session an access token belongs to, or nil when the token is malformed,
// unknown, expired, or its session has ended; locked says whether it is idle-locked.
func (s *Sessions) Authenticate(ctx context.Context, accessToken string) (*Session, bool, error) {
	if !accessTokenForm.MatchString(accessToken) {
		return nil, false, nil
	}
	session, err := findSessionByAccessHash(ctx, s.DB, HashToken(accessToken))
	if err != nil || session == nil {
		return nil, false, err
	}
	now := s.now()
	if !now.Before(session.AccessExpiresAt) {
		return nil, false, nil
	}
	state := StateAt(session, now)
	if state == SessionEnded {
		return nil, false, nil
	}
	return session, state == SessionLocked, nil
}

// State is where a session stands now; an unknown id, or a revoked device, has ended. Open
// streams check this at each ping.
func (s *Sessions) State(ctx context.Context, sessionID string) (SessionState, error) {
	session, err := findSessionByID(ctx, s.DB, sessionID, false)
	if err != nil {
		return SessionEnded, err
	}
	if session == nil {
		return SessionEnded, nil
	}
	return StateAt(session, s.now()), nil
}

// Touch records activity: it moves last_active_at to now when it is older than 30 s. A known
// lastActiveAt that is recent skips the write; the UPDATE is conditional anyway.
func (s *Sessions) Touch(ctx context.Context, sessionID string, lastActiveAt *time.Time) error {
	now := s.now()
	before := now.Add(-TouchInterval)
	if lastActiveAt != nil && !lastActiveAt.Before(before) {
		return nil
	}
	_, err := s.DB.Exec(ctx, `UPDATE sessions SET last_active_at = $2 WHERE id = $1 AND last_active_at < $3 AND revoked_at IS NULL`, sessionID, now, before)
	return err
}

// MarkAuthenticated is a sign-in or passkey unlock on this session: it may change credentials
// for a while.
func (s *Sessions) MarkAuthenticated(ctx context.Context, sessionID string, tx Executor) error {
	if tx == nil {
		tx = s.DB
	}
	now := s.now()
	_, err := tx.Exec(ctx, `UPDATE sessions SET authenticated_at = $2, last_active_at = $2 WHERE id = $1`, sessionID, now)
	return err
}

// Refresh rotates a session's tokens.
//   - The current refresh token, with the session's own device credential, gets a new pair. With
//     any other credential it gets nil and the session is left alone.
//   - The token it just replaced gets one more pair within 60 s of the rotation, from the same
//     device. Any other use of it, or a use after 60 s, is reuse: the session is revoked and
//     ErrRefreshReused returned.
//   - Anything else (unknown, older, expired or revoked) is nil.
func (s *Sessions) Refresh(ctx context.Context, refreshToken string, credential DeviceCredential) (*TokenPair, error) {
	if !refreshTokenForm.MatchString(refreshToken) {
		return nil, nil
	}
	hash := HashToken(refreshToken)
	var reused string
	pair, err := inTx(ctx, s.DB, nil, func(x Executor) (*TokenPair, error) {
		current, err := findSession(ctx, x, "s.refresh_token_hash = $1", hash, true)
		if err != nil {
			return nil, err
		}
		if current != nil {
			return s.refreshCurrent(ctx, x, current, credential)
		}
		var pair *TokenPair
		pair, reused, err = s.refreshPrevious(ctx, x, hash, credential)
		return pair, err
	})
	if err != nil {
		return nil, err
	}
	if reused != "" {
		s.closer([]string{reused}, "")()
		return nil, ErrRefreshReused
	}
	return pair, nil
}

// refreshCurrent rotates a session whose current refresh token was given, from its own device.
func (s *Sessions) refreshCurrent(ctx context.Context, x Executor, current *Session, credential DeviceCredential) (*TokenPair, error) {
	// A refresh can wait behind another session write until its deadline has passed.
	now := s.now()
	if StateAt(current, now) == SessionEnded {
		return nil, nil
	}
	if ok, err := isSessionDevice(ctx, x, current, credential); err != nil || !ok {
		return nil, err
	}
	return rotate(ctx, x, current, now)
}

// refreshPrevious handles the token a session just replaced: one more rotation within the grace
// from the same device; anything else revokes the session (the returned id).
func (s *Sessions) refreshPrevious(ctx context.Context, x Executor, hash string, credential DeviceCredential) (*TokenPair, string, error) {
	previous, err := findSession(ctx, x, "s.previous_refresh_token_hash = $1", hash, true)
	if err != nil {
		return nil, "", err
	}
	now := s.now()
	if previous == nil || StateAt(previous, now) == SessionEnded {
		return nil, "", nil
	}
	if now.Sub(previous.RefreshedAt) <= RefreshGrace {
		ok, err := isSessionDevice(ctx, x, previous, credential)
		if err != nil {
			return nil, "", err
		}
		if ok {
			pair, err := rotate(ctx, x, previous, now)
			return pair, "", err
		}
	}
	if _, err := revokeSessionsWhere(ctx, x, "id = $1", previous.ID, now); err != nil {
		return nil, "", err
	}
	return nil, previous.ID, nil
}

// Revoke ends one session (sign-out). Streams close after commit, as for Issue.
func (s *Sessions) Revoke(ctx context.Context, sessionID string, tx Executor) (AfterCommit, error) {
	after, err := inTx(ctx, s.DB, tx, func(x Executor) (AfterCommit, error) {
		revoked, err := revokeSessionsWhere(ctx, x, "id = $1", sessionID, s.now())
		if err != nil {
			return nil, err
		}
		return s.closer(revoked, ""), nil
	})
	if err == nil && tx == nil {
		after()
	}
	return after, err
}

// RevokeDevice sets the device's revoked_at and ends all its sessions, in one transaction: the
// only way to revoke a device. Streams close after commit, as for Issue.
func (s *Sessions) RevokeDevice(ctx context.Context, deviceID string, tx Executor) (AfterCommit, error) {
	after, err := inTx(ctx, s.DB, tx, func(x Executor) (AfterCommit, error) {
		now := s.now()
		if _, err := setDeviceRevoked(ctx, x, deviceID, now); err != nil {
			return nil, err
		}
		if _, err := revokeSessionsWhere(ctx, x, "device_id = $1", deviceID, now); err != nil {
			return nil, err
		}
		return s.closer(nil, deviceID), nil
	})
	if err == nil && tx == nil {
		after()
	}
	return after, err
}

func isSessionDevice(ctx context.Context, x Executor, session *Session, credential DeviceCredential) (bool, error) {
	if credential.DeviceID != session.DeviceID {
		return false, nil
	}
	device, err := findDeviceByKey(ctx, x, credential.DeviceID, HashToken(credential.DeviceKey), false)
	if err != nil {
		return false, err
	}
	return device != nil && device.RevokedAt == nil, nil
}

// rotate gives a new pair; the refresh token being replaced becomes the previous one; the 30
// days slide.
func rotate(ctx context.Context, x Executor, session *Session, now time.Time) (*TokenPair, error) {
	tokens, access, refresh := mint(now)
	_, err := x.Exec(ctx, `UPDATE sessions SET access_token_hash = $2, access_expires_at = $3, refresh_token_hash = $4,
		previous_refresh_token_hash = $5, refreshed_at = $6, expires_at = $7 WHERE id = $1`,
		session.ID, access, tokens.AccessExpiresAt, refresh, session.RefreshTokenHash, now, tokens.RefreshExpiresAt)
	if err != nil {
		return nil, err
	}
	return &tokens, nil
}

// newID is a random version 4 UUID.
func newID() string {
	var b [16]byte
	_, _ = rand.Read(b[:])
	b[6] = b[6]&0x0f | 0x40
	b[8] = b[8]&0x3f | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:16])
}

// Access is what a method of the API needs from its caller's session (apps/server/src/auth/hook.ts).
type Access struct {
	// Kind is "public", "session" or "owner" (unlocked); StepUp asks for a recent sign-in.
	Kind   string
	StepUp bool
}

// Decision is the answer of Decide. The API (DIW-958) maps each to the error code the
// TypeScript server answers for it (its four access answers, by name).
type Decision int

// The access decisions.
const (
	DecisionOK Decision = iota
	DecisionUnauthorised
	DecisionSessionLocked
	DecisionReauthRequired
)

// Decide is the one access rule, as a pure function. A public method lets anyone in. Otherwise
// the session must exist, be live and have an unexpired access token. An "owner" method also
// needs it unlocked, and a step-up method a sign-in or unlock in the last ten minutes; locked
// comes first, since unlocking also re-authenticates.
func Decide(session *Session, now time.Time, access Access) Decision {
	if access.Kind == "public" {
		return DecisionOK
	}
	if session == nil || !now.Before(session.AccessExpiresAt) {
		return DecisionUnauthorised
	}
	state := StateAt(session, now)
	if state == SessionEnded {
		return DecisionUnauthorised
	}
	if access.Kind == "session" {
		return DecisionOK
	}
	if state == SessionLocked {
		return DecisionSessionLocked
	}
	if access.StepUp && now.Sub(session.AuthenticatedAt) > ReauthWindow {
		return DecisionReauthRequired
	}
	return DecisionOK
}
