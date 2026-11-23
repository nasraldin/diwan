package auth

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
)

// The failed-attempt lock, as apps/server/src/auth/sign-in.ts sets it.
const (
	// MaxFailedAttempts in a row lock sign-in.
	MaxFailedAttempts = 5
)

// LockSteps is how long each consecutive lock lasts; the fourth and later stay at the last.
var LockSteps = []time.Duration{time.Minute, 5 * time.Minute, 15 * time.Minute, 60 * time.Minute}

// LockWindow is how long a lock remembers: a failure more than LockWindow after the one before
// starts the count and the escalation again. It is 24 times the longest step, so waiting it out
// never helps a guesser: at the last step they get five guesses an hour, 120 a day, and starting
// again after a quiet day gives them 20 before the 60-minute step returns. A sign_in_attempts row
// past it holds nothing, so it can be deleted.
const LockWindow = 24 * time.Hour

// Event is one entry for the event log (DIW-959 appends them in the caller's transaction).
type Event struct {
	Type    string // "device.updated", "notification.created", …
	Payload any
}

// Events appends events in the transaction that made them; the event log implements it.
type Events interface {
	Append(ctx context.Context, tx Executor, events ...Event) error
}

// Notifier renders the auth notifications (docs/08 §3) in every UI language.
type Notifier interface {
	// NewDevice: a device signed in for the first time ("It was me" or "Revoke").
	NewDevice(device *Device) any
	// FailedAttempts: sign-in locked after count failed attempts, for minutes.
	FailedAttempts(count, minutes int) any
}

// Service is sign-in, devices and people: what DIW-958's API serves.
type Service struct {
	DB       Beginner
	Sessions *Sessions
	Events   Events
	Notify   Notifier
	// SecondFactors are passkeys, two-step codes and recovery codes (DIW-957); without them
	// there are no recovery codes, two-step setup or passkeys.
	SecondFactors *SecondFactors
}

// SecondFactors is what passkeys, two-step codes and recovery codes need.
type SecondFactors struct {
	// Secrets keeps TOTP secrets encrypted under the node's secret key.
	Secrets *Secrets
	// RecoveryKey is RecoveryCodeKey of the node's secret key.
	RecoveryKey []byte
	// WebAuthn is the relying party's ceremonies.
	WebAuthn *WebAuthn
	// Issuer is the name authenticator apps show for a two-step code: the product's (ADR-0022).
	Issuer string
}

// NewSecondFactors derives everything from the node's secret key.
func NewSecondFactors(secretKey []byte, webauthn WebAuthnConfig, issuer string) (*SecondFactors, error) {
	secrets, err := NewSecrets(secretKey)
	if err != nil {
		return nil, err
	}
	key, err := RecoveryCodeKey(secretKey)
	if err != nil {
		return nil, err
	}
	w, err := NewWebAuthn(webauthn)
	if err != nil {
		return nil, err
	}
	return &SecondFactors{Secrets: secrets, RecoveryKey: key, WebAuthn: w, Issuer: issuer}, nil
}

func (s *Service) now() time.Time { return s.Sessions.now() }

// DeviceInfo is what a client says about the device it signs in from.
type DeviceInfo struct {
	Name, Platform, Locale string
}

// SignInInput is a device signing in once the person has proved who they are.
type SignInInput struct {
	UserID string
	Device DeviceInfo
	// Credential is what a device that signed in before sends; nil on a new device.
	Credential *DeviceCredential
	// FirstAccount: the first device, signed in when the first account is made: confirmed
	// already and announced to no one.
	FirstAccount bool
}

// SignedIn is a completed sign-in.
type SignedIn struct {
	Device *Device
	IsNew  bool
	// DeviceKey is set only when this sign-in created the device: the client stores it.
	DeviceKey string
	Session   *Session
	Tokens    TokenPair
	// AfterCommit closes the streams of the session this sign-in replaced.
	AfterCommit AfterCommit
	// RecoveryCodes are the person's new recovery codes, set only when this sign-in made the
	// account (the first account, or an invitation accepted): shown once, never again.
	RecoveryCodes []string
}

// KnownDevice is the device this credential proves, or nil for a new device (no credential,
// wrong key, revoked, or another person's). It locks the device row until tx commits.
func KnownDevice(ctx context.Context, tx Executor, userID string, credential *DeviceCredential) (*Device, error) {
	if credential == nil {
		return nil, nil
	}
	d, err := findDeviceByKey(ctx, tx, credential.DeviceID, HashToken(credential.DeviceKey), true)
	if err != nil || d == nil || d.RevokedAt != nil || d.UserID != userID {
		return nil, err
	}
	return d, nil
}

// CompleteSignIn is the device part every sign-in shares, after the person has proved who
// they are: find or create the device, then issue its session.
//   - A valid credential (this device id and key, not revoked) is a known device: its name,
//     locale and last_seen_at are updated.
//   - Anything else is a new device with a fresh dwd_ key; a revoked device's credential counts
//     as new. Except for the first account, a new device is published (device.updated) and
//     announced (notification.created).
//
// It runs in the caller's transaction; the caller runs AfterCommit after it commits.
func (s *Service) CompleteSignIn(ctx context.Context, tx Executor, in SignInInput) (*SignedIn, error) {
	if err := lockActiveUser(ctx, tx, in.UserID); err != nil {
		return nil, err
	}
	known, err := KnownDevice(ctx, tx, in.UserID, in.Credential)
	if err != nil {
		return nil, err
	}
	out := &SignedIn{IsNew: known == nil}
	if known != nil {
		out.Device, err = s.seen(ctx, tx, known, in.Device)
	} else {
		out.Device, out.DeviceKey, err = s.newDevice(ctx, tx, in)
	}
	if err != nil {
		return nil, err
	}
	if out.Session, out.Tokens, out.AfterCommit, err = s.Sessions.Issue(ctx, out.Device.ID, out.Device.Platform, tx); err != nil {
		return nil, err
	}
	// Appended last: the append holds the event log head until commit.
	if known == nil && !in.FirstAccount && s.Events != nil {
		err = s.Events.Append(ctx, tx,
			Event{Type: "device.updated", Payload: out.Device},
			Event{Type: "notification.created", Payload: s.notifyNewDevice(out.Device)})
	}
	return out, err
}

// lockActiveUser refuses a person who is unknown or removed, and holds their row FOR SHARE until
// the transaction commits: a removal (which takes it FOR UPDATE) then waits for this sign-in and
// revokes what it made, or this sign-in waits for the removal and is refused.
func lockActiveUser(ctx context.Context, tx Executor, userID string) error {
	if userID == "" {
		return ErrSignInFailed
	}
	var removed *time.Time
	err := tx.QueryRow(ctx, `SELECT removed_at FROM users WHERE id = $1 FOR SHARE`, userID).Scan(&removed)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && removed != nil) {
		return ErrSignInFailed
	}
	return err
}

// seen records a known device signing in again: its name, locale and last_seen_at.
func (s *Service) seen(ctx context.Context, tx Executor, known *Device, info DeviceInfo) (*Device, error) {
	d, err := deviceSeen(ctx, tx, known.ID, info.Name, info.Locale, s.now())
	if err == nil && d == nil {
		err = errors.New("auth: device disappeared during sign-in")
	}
	return d, err
}

// newDevice makes a device with a fresh key; the first account's is confirmed already.
func (s *Service) newDevice(ctx context.Context, tx Executor, in SignInInput) (*Device, string, error) {
	now := s.now()
	key := NewToken(DeviceToken)
	d := &Device{
		ID: newID(), UserID: in.UserID, Name: in.Device.Name, Platform: in.Device.Platform, Locale: in.Device.Locale,
		KeyHash: HashToken(key), CreatedAt: now, LastSeenAt: now,
	}
	if in.FirstAccount {
		d.ConfirmedAt = &now
	}
	return d, key, insertDevice(ctx, tx, d)
}

func (s *Service) notifyNewDevice(d *Device) any {
	if s.Notify == nil {
		return nil
	}
	return s.Notify.NewDevice(d)
}

// Locked is sign-in locked until Until.
type Locked struct{ Until time.Time }

func (l *Locked) Error() string {
	return "auth: sign-in is locked until " + l.Until.Format(time.RFC3339)
}

// Errors a counted attempt returns.
var (
	// ErrSignInFailed is wrong credentials, counted toward the lock, saying nothing more.
	ErrSignInFailed = errors.New("auth: unauthorised")
	// ErrTOTPRequired is a right password that still needs the two-step code (DIW-957): not
	// counted, and not a success either.
	ErrTOTPRequired = errors.New("auth: two-step code required")
)

// withAttemptLimit runs a password attempt under a person's failed-attempt lock (docs/14 §3):
//   - While sign-in is locked it answers *Locked without running attempt, so no password is
//     hashed. The check is repeated under the row lock inside the transaction.
//   - ErrSignInFailed adds one failure in one UPDATE. The fifth in a row locks sign-in for
//     LockSteps[min(lockCount, 3)], starts the count again and appends one auth.failed_attempts
//     notification, in the same transaction; that attempt answers *Locked.
//   - Success resets the failure count and the escalation. ErrTOTPRequired changes nothing.
//
// The row stays locked for the whole attempt, so attempts run one at a time.
func withAttemptLimit[T any](ctx context.Context, s *Service, table attemptTable, attempt func(Executor) (T, error)) (T, error) {
	var zero T
	if err := s.checkLock(ctx, s.DB, table, false); err != nil {
		return zero, err
	}
	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return zero, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := s.checkLock(ctx, tx, table, true); err != nil {
		return zero, err
	}
	out, err := attempt(tx)
	switch {
	case errors.Is(err, ErrTOTPRequired):
		return zero, err
	case errors.Is(err, ErrSignInFailed):
		return zero, s.failed(ctx, tx, table)
	case err != nil:
		return zero, err
	}
	if err := table.reset(ctx, tx); err != nil {
		return zero, err
	}
	return out, tx.Commit(ctx)
}

// checkLock answers ErrSignInFailed for no such person, *Locked while locked, nil otherwise;
// lock holds the row until the transaction commits.
func (s *Service) checkLock(ctx context.Context, x Executor, table attemptTable, lock bool) error {
	state, err := table.get(ctx, x, lock)
	if err != nil {
		return err
	}
	if state == nil {
		return ErrSignInFailed
	}
	if l := s.activeLock(state); l != nil {
		return l
	}
	return nil
}

// failed counts a failure, commits it, and answers *Locked at the fifth, ErrSignInFailed before.
func (s *Service) failed(ctx context.Context, tx pgx.Tx, table attemptTable) error {
	lockErr := s.countFailure(ctx, tx, table)
	var locked *Locked
	if lockErr != nil && !errors.As(lockErr, &locked) {
		return lockErr
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	if locked != nil {
		return locked
	}
	return ErrSignInFailed
}

func (s *Service) activeLock(state *AttemptState) *Locked {
	if state.LockedUntil != nil && state.LockedUntil.After(s.now()) {
		return &Locked{Until: *state.LockedUntil}
	}
	return nil
}

// countFailure adds a failure; at the fifth it locks and returns *Locked (or a database error).
func (s *Service) countFailure(ctx context.Context, tx Executor, table attemptTable) error {
	state, err := table.addFailure(ctx, tx, s.now())
	if err != nil {
		return err
	}
	if state.FailedAttempts < MaxFailedAttempts {
		return nil
	}
	step := LockSteps[min(state.LockCount, len(LockSteps)-1)]
	until := s.now().Add(step)
	if err := table.lock(ctx, tx, until); err != nil {
		return err
	}
	if s.Events != nil && !table.noAccount {
		var payload any
		if s.Notify != nil {
			payload = s.Notify.FailedAttempts(MaxFailedAttempts, int(step/time.Minute))
		}
		if err := s.Events.Append(ctx, tx, Event{Type: "notification.created", Payload: payload}); err != nil {
			return err
		}
	}
	return &Locked{Until: until}
}

// PasswordSignIn is a sign-in with a password. An empty Email is the first account (the one
// owner, as the TypeScript server's sign-in has no address); otherwise it names an invited
// person.
type PasswordSignIn struct {
	Email    string
	Password string
	// TwoStepCode is the person's current TOTP code, asked for on a new device when two-step
	// sign-in is on; empty when not given.
	TwoStepCode string
	Device      DeviceInfo
	Credential  *DeviceCredential
}

// SignInWithPassword runs the password attempt under the person's failed-attempt lock and, on
// success, signs the device in. It answers ErrSignInFailed for any wrong or unknown credential,
// *Locked while locked, and ErrTOTPRequired when the owner has two-step sign-in on and the
// device is new (DIW-957 checks the code).
func (s *Service) SignInWithPassword(ctx context.Context, in PasswordSignIn) (*SignedIn, error) {
	userID, table, err := s.whoSignsIn(ctx, in.Email)
	if errors.Is(err, ErrSignInFailed) {
		return nil, s.signInWithoutAccount(ctx, in)
	}
	if err != nil {
		return nil, err
	}
	verified := false
	signedIn, err := withAttemptLimit(ctx, s, table, func(tx Executor) (*SignedIn, error) {
		verified = true
		return s.passwordSignIn(ctx, tx, table, userID, in)
	})
	if errors.Is(err, ErrSignInFailed) && !verified {
		verifyPassword(in.Password, dummyPasswordHash()) // removed before the attempt began
	}
	if err != nil {
		return nil, err
	}
	signedIn.AfterCommit()
	return signedIn, nil
}

// signInWithoutAccount answers an address with no active account as a real one with a wrong
// password is answered: the same password work (against a dummy hash), and the same
// failed-attempt lock, kept for the address's hash. It never signs in.
func (s *Service) signInWithoutAccount(ctx context.Context, in PasswordSignIn) error {
	table, err := addressAttempts(ctx, s.DB, in.Email, s.now())
	if err != nil {
		return err
	}
	verified := false
	_, err = withAttemptLimit(ctx, s, table, func(Executor) (*SignedIn, error) {
		verified = true
		verifyPassword(in.Password, dummyPasswordHash())
		return nil, ErrSignInFailed
	})
	if !verified {
		verifyPassword(in.Password, dummyPasswordHash())
	}
	return err
}

// passwordSignIn verifies exactly one password, a dummy one when the person was removed
// meanwhile, and signs in.
func (s *Service) passwordSignIn(ctx context.Context, tx Executor, table attemptTable, userID string, in PasswordSignIn) (*SignedIn, error) {
	hash, err := passwordOf(ctx, tx, table, userID)
	if errors.Is(err, ErrSignInFailed) {
		verifyPassword(in.Password, dummyPasswordHash())
		return nil, err
	}
	if err != nil {
		return nil, err
	}
	if !verifyPassword(in.Password, hash) {
		return nil, ErrSignInFailed
	}
	// Two-step sign-in is asked for only on a device that has not signed in before.
	if err := s.checkTwoStep(ctx, tx, table, userID, in); err != nil {
		return nil, err
	}
	return s.CompleteSignIn(ctx, tx, SignInInput{UserID: userID, Device: in.Device, Credential: in.Credential})
}

// verifyPassword is VerifyPassword; a test counts its calls.
var verifyPassword = VerifyPassword

// dummyPasswordHash is a hash, with this node's argon2id parameters, of a random password
// nobody knows, made once. Sign-in verifies against it when there is no account to verify
// against (an unknown or removed address), so every attempt costs the same.
var dummyPasswordHash = sync.OnceValue(func() string { return HashPassword(NewToken(AccessToken)) })

// whoSignsIn is the person an address names (the owner when it is empty) and their lock. An
// unknown or removed address answers ErrSignInFailed, without saying which.
func (s *Service) whoSignsIn(ctx context.Context, email string) (string, attemptTable, error) {
	if email == "" {
		// The first account, unless it has been removed.
		var owner string
		err := s.DB.QueryRow(ctx, `SELECT o.owner_id::text FROM owner o JOIN users u ON u.id = o.owner_id
			WHERE o.id = 1 AND u.removed_at IS NULL`).Scan(&owner)
		if err != nil {
			return "", attemptTable{}, ErrSignInFailed
		}
		return owner, ownerAttempts, nil
	}
	var id string
	var isOwner bool
	err := s.DB.QueryRow(ctx, `SELECT u.id::text, EXISTS (SELECT 1 FROM owner o WHERE o.owner_id = u.id)
		FROM users u WHERE lower(u.email) = lower($1) AND u.removed_at IS NULL`, email).Scan(&id, &isOwner)
	if err != nil {
		return "", attemptTable{}, ErrSignInFailed
	}
	if isOwner {
		return id, ownerAttempts, nil
	}
	return id, userAttempts(id), nil
}

// passwordOf reads the stored hash, under the lock withAttemptLimit holds.
func passwordOf(ctx context.Context, tx Executor, table attemptTable, userID string) (string, error) {
	var hash string
	var err error
	if table.table == ownerAttempts.table {
		err = tx.QueryRow(ctx, `SELECT o.password_hash FROM owner o JOIN users u ON u.id = o.owner_id
			WHERE o.id = 1 AND u.removed_at IS NULL`).Scan(&hash)
	} else {
		err = tx.QueryRow(ctx, `SELECT c.password_hash FROM user_credentials c JOIN users u ON u.id = c.user_id
			WHERE c.user_id = $1 AND u.removed_at IS NULL`, userID).Scan(&hash)
	}
	if err != nil {
		return "", ErrSignInFailed
	}
	return hash, nil
}

// checkTwoStep asks a new device for the person's two-step code when two-step sign-in is on:
// none given is ErrTOTPRequired (not counted); a wrong or used one is ErrSignInFailed (counted
// toward the lock); the right one is used up.
func (s *Service) checkTwoStep(ctx context.Context, tx Executor, table attemptTable, userID string, in PasswordSignIn) error {
	state, err := getTwoStep(ctx, tx, table)
	if err != nil || state.SecretRef == nil {
		return err
	}
	known, err := KnownDevice(ctx, tx, userID, in.Credential)
	if err != nil || known != nil {
		return err
	}
	if in.TwoStepCode == "" {
		return ErrTOTPRequired
	}
	if s.SecondFactors == nil {
		return ErrSignInFailed
	}
	secret, err := s.SecondFactors.Secrets.Get(ctx, tx, *state.SecretRef)
	if err != nil {
		return err
	}
	step, ok := VerifyTOTP(secret, in.TwoStepCode, s.now(), state.LastUsedStep)
	if !ok {
		return ErrSignInFailed
	}
	return setLastUsedStep(ctx, tx, table, step)
}

// SignOut ends the caller's session; its streams close once it has.
func (s *Service) SignOut(ctx context.Context, sessionID string) error {
	_, err := s.Sessions.Revoke(ctx, sessionID, nil)
	return err
}

// Refresh rotates a session's tokens (Sessions.Refresh).
func (s *Service) Refresh(ctx context.Context, refreshToken string, credential DeviceCredential) (*TokenPair, error) {
	return s.Sessions.Refresh(ctx, refreshToken, credential)
}

// wrap names the step a database error came from.
func wrap(step string, err error) error {
	if err == nil {
		return nil
	}
	return fmt.Errorf("auth: %s: %w", step, err)
}
