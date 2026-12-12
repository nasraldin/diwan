package auth

import (
	"context"
	"errors"
	"regexp"

	"github.com/go-webauthn/webauthn/protocol"
)

var uuidForm = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

// Errors of the second-factor methods. Wrong codes here are not counted toward the sign-in
// lock: these methods need a session that signed in or unlocked in the last 10 minutes.
var (
	// ErrSecondFactorsOff is a node built without SecondFactors.
	ErrSecondFactorsOff = errors.New("auth: passkeys, two-step codes and recovery codes are not configured")
	// ErrWrongCode is a two-step code that matches no usable step (ValidationMessage twoStepCodeWrong).
	ErrWrongCode = errors.New("auth: two-step code wrong")
	// ErrTwoStepEnabled is a new secret while one is active: turn two-step sign-in off first.
	ErrTwoStepEnabled = errors.New("auth: two-step sign-in is on")
	// ErrNoPasskey is unlock for a person with no passkey.
	ErrNoPasskey = errors.New("auth: no passkey")
	// ErrBadPasskey is a registration that fails a check, a used or foreign challenge, or a
	// passkey that exists already (the API answers 400 bad_request).
	ErrBadPasskey = errors.New("auth: passkey not added")
)

// AccessDenied is a caller whose session cannot do this now; the API answers the decision.
type AccessDenied struct{ Decision Decision }

func (e *AccessDenied) Error() string { return "auth: access denied" }

// Caller is the authenticated session a request came with (Sessions.Authenticate).
type Caller struct{ Session *Session }

// What the methods need (packages/contracts/src/api/auth.ts): unlock takes any live session,
// locked included; the rest an unlocked one that signed in or unlocked in the last 10 minutes.
var (
	unlockAccess = Access{Kind: "session"}
	stepUpAccess = Access{Kind: "owner", StepUp: true}
)

// SecurityChanged is what the first account's owner.updated event carries after a passkey or
// two-step change; DIW-958/959 render the owner from it.
type SecurityChanged struct {
	UserID         string
	TwoStepEnabled bool
	Passkeys       []Passkey
}

// withCaller re-checks the caller under the locks held until a credential change commits (as
// apps/server/src/auth/transaction.ts does): the person's credentials row first, then the
// person, then the session; the session must still carry the access token the request came
// with, and Decide must let it in with access. A token rotated, a sign-out, a revoke, an expiry,
// an idle lock or a step-up that ran out while the request waited all fail closed. work gets the
// person and their credentials.
func withCaller[T any](ctx context.Context, s *Service, c Caller, access Access, work func(tx Executor, userID string, creds attemptTable) (T, error)) (T, error) {
	var zero T
	if c.Session == nil {
		return zero, &AccessDenied{Decision: DecisionUnauthorised}
	}
	return inTx(ctx, s.DB, nil, func(tx Executor) (T, error) {
		userID, creds, err := s.lockCaller(ctx, tx, c, access)
		if err != nil {
			return zero, err
		}
		return work(tx, userID, creds)
	})
}

func (s *Service) lockCaller(ctx context.Context, tx Executor, c Caller, access Access) (string, attemptTable, error) {
	denied := &AccessDenied{Decision: DecisionUnauthorised}
	var userID string
	if err := tx.QueryRow(ctx, `SELECT d.user_id::text FROM sessions s JOIN devices d ON d.id = s.device_id WHERE s.id = $1`, c.Session.ID).Scan(&userID); err != nil {
		return "", attemptTable{}, denied
	}
	creds, err := lockCredentials(ctx, tx, userID)
	if err != nil {
		return "", attemptTable{}, err
	}
	if err := lockActiveUser(ctx, tx, userID); err != nil {
		return "", attemptTable{}, denied
	}
	current, err := findSessionByID(ctx, tx, c.Session.ID, true)
	if err != nil {
		return "", attemptTable{}, err
	}
	if current == nil || current.AccessTokenHash != c.Session.AccessTokenHash {
		return "", attemptTable{}, denied
	}
	if d := Decide(current, s.now(), access); d != DecisionOK {
		return "", attemptTable{}, &AccessDenied{Decision: d}
	}
	return userID, creds, nil
}

func (s *Service) factors() (*SecondFactors, error) {
	if s.SecondFactors == nil {
		return nil, ErrSecondFactorsOff
	}
	return s.SecondFactors, nil
}

// securityChanged appends owner.updated for the first account (the only one the domain events
// describe yet); it is appended last, as it holds the event log head until commit.
func (s *Service) securityChanged(ctx context.Context, tx Executor, userID string, creds attemptTable) error {
	if s.Events == nil || creds.table != ownerAttempts.table {
		return nil
	}
	state, err := getTwoStep(ctx, tx, creds)
	if err != nil {
		return err
	}
	passkeys, err := passkeysOf(ctx, tx, userID)
	if err != nil {
		return err
	}
	return s.Events.Append(ctx, tx, Event{Type: "owner.updated", Payload: SecurityChanged{UserID: userID, TwoStepEnabled: state.SecretRef != nil, Passkeys: passkeys}})
}

// ── Recovery codes ──────────────────────────────────────────────────────────

// makeRecoveryCodes replaces a person's recovery codes with ten new ones and returns them; only
// their keyed hashes are stored.
func (s *Service) makeRecoveryCodes(ctx context.Context, tx Executor, userID string) ([]string, error) {
	f, err := s.factors()
	if err != nil {
		return nil, err
	}
	codes := NewRecoveryCodes()
	hashes := make([]string, len(codes))
	for i, c := range codes {
		hashes[i] = HashRecoveryCode(c, f.RecoveryKey)
	}
	return codes, replaceRecoveryCodes(ctx, tx, userID, hashes, s.now())
}

// RecoveryCodesLeft is how many unused recovery codes a person has.
func (s *Service) RecoveryCodesLeft(ctx context.Context, userID string) (int, error) {
	return unusedRecoveryCodes(ctx, s.DB, userID)
}

// RegenerateRecoveryCodes replaces the caller's recovery codes; the old ones stop working.
func (s *Service) RegenerateRecoveryCodes(ctx context.Context, c Caller) ([]string, error) {
	return withCaller(ctx, s, c, stepUpAccess, func(tx Executor, userID string, _ attemptTable) ([]string, error) {
		return s.makeRecoveryCodes(ctx, tx, userID)
	})
}

// RecoveryCodeSignIn is a sign-in with a recovery code; an empty Email is the first account, as
// for a password.
type RecoveryCodeSignIn struct {
	Email      string
	Code       string
	Device     DeviceInfo
	Credential *DeviceCredential
}

// SignInWithRecoveryCode signs in with one of the person's recovery codes, under the same
// failed-attempt lock as the password: a wrong, used or malformed code counts toward it. A code
// works once; of two concurrent uses one wins. It also passes a two-step check, being one.
func (s *Service) SignInWithRecoveryCode(ctx context.Context, in RecoveryCodeSignIn) (*SignedIn, error) {
	f, err := s.factors()
	if err != nil {
		return nil, err
	}
	normalised, valid := NormaliseRecoveryCode(in.Code)
	userID, table, err := s.whoSignsIn(ctx, in.Email)
	if errors.Is(err, ErrSignInFailed) {
		// An address with no active account locks as one with an account does.
		noAccount, err := addressAttempts(ctx, s.DB, in.Email, s.now())
		if err != nil {
			return nil, err
		}
		_, err = withAttemptLimit(ctx, s, noAccount, func(Executor) (*SignedIn, error) { return nil, ErrSignInFailed })
		return nil, err
	}
	if err != nil {
		return nil, err
	}
	signedIn, err := withAttemptLimit(ctx, s, table, func(tx Executor) (*SignedIn, error) {
		if !valid {
			return nil, ErrSignInFailed
		}
		used, err := useRecoveryCode(ctx, tx, userID, HashRecoveryCode(normalised, f.RecoveryKey), s.now())
		if err != nil {
			return nil, err
		}
		if !used {
			return nil, ErrSignInFailed
		}
		return s.CompleteSignIn(ctx, tx, SignInInput{UserID: userID, Device: in.Device, Credential: in.Credential})
	})
	if err != nil {
		return nil, err
	}
	signedIn.AfterCommit()
	return signedIn, nil
}

// ── Two-step sign-in (TOTP) ─────────────────────────────────────────────────

// Enrolment is a new two-step secret: the URI for a QR code and the secret in base32, shown
// once and never again.
type Enrolment struct {
	OTPAuthURI string
	Secret     string
}

// StartTOTPEnrolment makes a new pending secret for the caller, replacing one being set up. It
// is refused (ErrTwoStepEnabled) while a secret is active: replacing it must prove it first, by
// turning two-step sign-in off with a current code.
func (s *Service) StartTOTPEnrolment(ctx context.Context, c Caller) (*Enrolment, error) {
	f, err := s.factors()
	if err != nil {
		return nil, err
	}
	secret := NewTOTPSecret()
	email, err := withCaller(ctx, s, c, stepUpAccess, func(tx Executor, userID string, creds attemptTable) (string, error) {
		state, err := getTwoStep(ctx, tx, creds)
		if err != nil {
			return "", err
		}
		if state.SecretRef != nil {
			return "", ErrTwoStepEnabled
		}
		ref, err := f.Secrets.Put(ctx, tx, PurposeTOTPPending, secret)
		if err != nil {
			return "", err
		}
		if err := setTwoStepPending(ctx, tx, creds, &ref); err != nil {
			return "", err
		}
		// After the row points at the new one: the old one is no longer referenced.
		if state.PendingRef != nil {
			if err := f.Secrets.Delete(ctx, tx, *state.PendingRef); err != nil {
				return "", err
			}
		}
		var email string
		err = tx.QueryRow(ctx, `SELECT email FROM users WHERE id = $1`, userID).Scan(&email)
		return email, err
	})
	if err != nil {
		return nil, err
	}
	base32 := Base32Encode(secret)
	return &Enrolment{OTPAuthURI: OTPAuthURI(base32, f.Issuer, email), Secret: base32}, nil
}

// ConfirmTOTP turns two-step sign-in on with the newest pending secret, given a current code
// from it (ErrWrongCode otherwise). The purpose is bound into the encryption, so the active
// secret is stored again as a "totp" secret.
func (s *Service) ConfirmTOTP(ctx context.Context, c Caller, code string) error {
	f, err := s.factors()
	if err != nil {
		return err
	}
	_, err = withCaller(ctx, s, c, stepUpAccess, func(tx Executor, userID string, creds attemptTable) (struct{}, error) {
		return struct{}{}, s.confirmTOTP(ctx, tx, f, userID, creds, code)
	})
	return err
}

func (s *Service) confirmTOTP(ctx context.Context, tx Executor, f *SecondFactors, userID string, creds attemptTable, code string) error {
	state, err := getTwoStep(ctx, tx, creds)
	if err != nil {
		return err
	}
	if state.PendingRef == nil {
		return ErrWrongCode
	}
	secret, err := f.Secrets.Get(ctx, tx, *state.PendingRef)
	if err != nil {
		return err
	}
	// The clock after waiting for the locks: the code must be current when it is used.
	at := s.now()
	step, ok := VerifyTOTP(secret, code, at, nil)
	if !ok {
		return ErrWrongCode
	}
	ref, err := f.Secrets.Put(ctx, tx, PurposeTOTP, secret)
	if err != nil {
		return err
	}
	if err := setTwoStep(ctx, tx, creds, &ref, &at, &step); err != nil {
		return err
	}
	// An active secret cannot be there (setup is refused while one is); deleted all the same,
	// so no secret is ever orphaned.
	if err := deleteSecrets(ctx, tx, f, state.PendingRef, state.SecretRef); err != nil {
		return err
	}
	return s.securityChanged(ctx, tx, userID, creds)
}

// DisableTOTP turns two-step sign-in off, given a current code (ErrWrongCode otherwise); the
// secrets go with it.
func (s *Service) DisableTOTP(ctx context.Context, c Caller, code string) error {
	f, err := s.factors()
	if err != nil {
		return err
	}
	_, err = withCaller(ctx, s, c, stepUpAccess, func(tx Executor, userID string, creds attemptTable) (struct{}, error) {
		state, err := getTwoStep(ctx, tx, creds)
		if err != nil {
			return struct{}{}, err
		}
		if state.SecretRef == nil {
			return struct{}{}, ErrWrongCode
		}
		secret, err := f.Secrets.Get(ctx, tx, *state.SecretRef)
		if err != nil {
			return struct{}{}, err
		}
		if _, ok := VerifyTOTP(secret, code, s.now(), state.LastUsedStep); !ok {
			return struct{}{}, ErrWrongCode
		}
		if err := setTwoStep(ctx, tx, creds, nil, nil, nil); err != nil {
			return struct{}{}, err
		}
		if err := deleteSecrets(ctx, tx, f, state.SecretRef, state.PendingRef); err != nil {
			return struct{}{}, err
		}
		return struct{}{}, s.securityChanged(ctx, tx, userID, creds)
	})
	return err
}

func deleteSecrets(ctx context.Context, tx Executor, f *SecondFactors, refs ...*string) error {
	for _, ref := range refs {
		if ref != nil {
			if err := f.Secrets.Delete(ctx, tx, *ref); err != nil {
				return err
			}
		}
	}
	return nil
}

// ── Passkeys ────────────────────────────────────────────────────────────────

// Challenged is a ceremony's options and the id of the challenge stored for them.
type Challenged[O any] struct {
	ChallengeID string
	Options     O
}

// PasskeySignInOptions are the options to sign in with a passkey (anonymous, within the budget).
func (s *Service) PasskeySignInOptions(ctx context.Context) (*Challenged[*protocol.PublicKeyCredentialRequestOptions], error) {
	f, err := s.factors()
	if err != nil {
		return nil, err
	}
	options, challenge, err := f.WebAuthn.SignInOptions(nil)
	if err != nil {
		return nil, err
	}
	id := newID()
	_, err = inTx(ctx, s.DB, nil, func(tx Executor) (struct{}, error) {
		return struct{}{}, insertChallenge(ctx, tx, s.now, id, ChallengeSignIn, challenge, nil)
	})
	if err != nil {
		return nil, err
	}
	return &Challenged[*protocol.PublicKeyCredentialRequestOptions]{ChallengeID: id, Options: options}, nil
}

// PasskeySignIn is a sign-in with a passkey: the challenge used, the assertion as the browser
// gave it (JSON), and the device.
type PasskeySignIn struct {
	ChallengeID string
	Response    []byte
	Device      DeviceInfo
	Credential  *DeviceCredential
}

// SignInWithPasskey signs in with a passkey. The challenge is used up first, in its own
// statement, so a failed check cannot be retried with it. A passkey is not counted toward the
// failed-attempt lock and works while it is on; success resets the person's lock. Any failure is
// ErrSignInFailed, saying nothing more.
func (s *Service) SignInWithPasskey(ctx context.Context, in PasskeySignIn) (*SignedIn, error) {
	f, err := s.factors()
	if err != nil {
		return nil, err
	}
	expected, ok, err := consumeChallenge(ctx, s.DB, in.ChallengeID, ChallengeSignIn, nil, s.now())
	if err != nil || !ok {
		return nil, firstErr(err, ErrSignInFailed)
	}
	parsed, err := assertionID(in.Response)
	if err != nil {
		return nil, ErrSignInFailed
	}
	signedIn, err := inTx(ctx, s.DB, nil, func(tx Executor) (*SignedIn, error) {
		return s.passkeySignIn(ctx, tx, f, parsed, expected, in)
	})
	if errors.Is(err, ErrSignInFailed) || errors.Is(err, ErrDeviceUnusable) {
		return nil, ErrSignInFailed
	}
	if err != nil {
		return nil, err
	}
	signedIn.AfterCommit()
	return signedIn, nil
}

func (s *Service) passkeySignIn(ctx context.Context, tx Executor, f *SecondFactors, parsed *protocol.ParsedCredentialAssertionData, expected string, in PasskeySignIn) (*SignedIn, error) {
	passkey, err := findPasskey(ctx, tx, parsed.ID, false)
	if err != nil || passkey == nil {
		return nil, firstErr(err, ErrSignInFailed)
	}
	// Lock order as for a password: the person's credentials, then the passkey.
	creds, err := lockCredentials(ctx, tx, passkey.UserID)
	if err != nil {
		return nil, err
	}
	if err := s.checkPasskey(ctx, tx, f, parsed, expected, passkey, false); err != nil {
		return nil, err
	}
	if err := creds.reset(ctx, tx); err != nil {
		return nil, err
	}
	return s.CompleteSignIn(ctx, tx, SignInInput{UserID: passkey.UserID, Device: in.Device, Credential: in.Credential})
}

// checkPasskey verifies an assertion against a passkey of its person (locked until commit) and
// records its use; allowAll lists the person's passkeys as the ones the ceremony allowed.
func (s *Service) checkPasskey(ctx context.Context, tx Executor, f *SecondFactors, parsed *protocol.ParsedCredentialAssertionData, expected string, passkey *Passkey, allowAll bool) error {
	current, err := findPasskey(ctx, tx, passkey.ID, true)
	if err != nil || current == nil || current.UserID != passkey.UserID {
		return firstErr(err, ErrSignInFailed)
	}
	user, err := userByID(ctx, tx, current.UserID, false)
	if err != nil || user == nil || user.RemovedAt != nil {
		return firstErr(err, ErrSignInFailed)
	}
	all, err := passkeysOf(ctx, tx, current.UserID)
	if err != nil {
		return err
	}
	var allow []Passkey
	if allowAll {
		allow = all
	}
	counter, err := f.WebAuthn.VerifySignIn(parsed, expected, passkeyUser{id: user.ID, email: user.Email, name: user.FullName, passkeys: all}, *current, allow)
	if err != nil {
		return ErrSignInFailed
	}
	return usePasskey(ctx, tx, current.ID, counter, s.now())
}

// UnlockOptions are the options to unlock the caller's idle-locked session with one of their
// passkeys (ErrNoPasskey when they have none).
func (s *Service) UnlockOptions(ctx context.Context, c Caller) (*Challenged[*protocol.PublicKeyCredentialRequestOptions], error) {
	f, err := s.factors()
	if err != nil {
		return nil, err
	}
	return withCaller(ctx, s, c, unlockAccess, func(tx Executor, userID string, _ attemptTable) (*Challenged[*protocol.PublicKeyCredentialRequestOptions], error) {
		passkeys, err := passkeysOf(ctx, tx, userID)
		if err != nil {
			return nil, err
		}
		if len(passkeys) == 0 {
			return nil, ErrNoPasskey
		}
		options, challenge, err := f.WebAuthn.SignInOptions(passkeys)
		if err != nil {
			return nil, err
		}
		id := newID()
		sessionID := c.Session.ID
		if err := insertChallenge(ctx, tx, s.now, id, ChallengeUnlock, challenge, &sessionID); err != nil {
			return nil, err
		}
		return &Challenged[*protocol.PublicKeyCredentialRequestOptions]{ChallengeID: id, Options: options}, nil
	})
}

// Unlock unlocks the caller's session with a passkey of theirs: the same session on the same
// device, active again and re-authenticated. Any failure is ErrSignInFailed (401).
func (s *Service) Unlock(ctx context.Context, c Caller, challengeID string, response []byte) (*Session, error) {
	f, err := s.factors()
	if err != nil {
		return nil, err
	}
	if c.Session == nil {
		return nil, &AccessDenied{Decision: DecisionUnauthorised}
	}
	sessionID := c.Session.ID
	expected, ok, err := consumeChallenge(ctx, s.DB, challengeID, ChallengeUnlock, &sessionID, s.now())
	if err != nil || !ok {
		return nil, firstErr(err, ErrSignInFailed)
	}
	parsed, err := assertionID(response)
	if err != nil {
		return nil, ErrSignInFailed
	}
	return withCaller(ctx, s, c, unlockAccess, func(tx Executor, userID string, _ attemptTable) (*Session, error) {
		passkey, err := findPasskey(ctx, tx, parsed.ID, false)
		if err != nil || passkey == nil || passkey.UserID != userID {
			return nil, firstErr(err, ErrSignInFailed)
		}
		if err := s.checkPasskey(ctx, tx, f, parsed, expected, passkey, true); err != nil {
			return nil, err
		}
		if err := s.Sessions.MarkAuthenticated(ctx, sessionID, tx); err != nil {
			return nil, err
		}
		return findSessionByID(ctx, tx, sessionID, false)
	})
}

// PasskeyRegistrationOptions are the options to add a passkey for the caller; their passkeys
// are excluded.
func (s *Service) PasskeyRegistrationOptions(ctx context.Context, c Caller) (*Challenged[*protocol.PublicKeyCredentialCreationOptions], error) {
	f, err := s.factors()
	if err != nil {
		return nil, err
	}
	return withCaller(ctx, s, c, stepUpAccess, func(tx Executor, userID string, _ attemptTable) (*Challenged[*protocol.PublicKeyCredentialCreationOptions], error) {
		user, err := s.passkeyUser(ctx, tx, userID)
		if err != nil {
			return nil, err
		}
		options, challenge, err := f.WebAuthn.RegistrationOptions(user)
		if err != nil {
			return nil, err
		}
		id := newID()
		sessionID := c.Session.ID
		if err := insertChallenge(ctx, tx, s.now, id, ChallengeRegister, challenge, &sessionID); err != nil {
			return nil, err
		}
		return &Challenged[*protocol.PublicKeyCredentialCreationOptions]{ChallengeID: id, Options: options}, nil
	})
}

func (s *Service) passkeyUser(ctx context.Context, tx Executor, userID string) (passkeyUser, error) {
	user, err := userByID(ctx, tx, userID, false)
	if err != nil || user == nil {
		return passkeyUser{}, firstErr(err, ErrNotFound)
	}
	passkeys, err := passkeysOf(ctx, tx, userID)
	return passkeyUser{id: user.ID, email: user.Email, name: user.FullName, passkeys: passkeys}, err
}

// AddPasskey adds the passkey a registration response proves, named name and bound to the
// caller's device. A used, foreign or expired challenge, a failed check, or a passkey that
// exists already is ErrBadPasskey.
func (s *Service) AddPasskey(ctx context.Context, c Caller, challengeID, name string, response []byte) (*Passkey, error) {
	f, err := s.factors()
	if err != nil {
		return nil, err
	}
	if c.Session == nil {
		return nil, &AccessDenied{Decision: DecisionUnauthorised}
	}
	sessionID := c.Session.ID
	at := s.now()
	expected, ok, err := consumeChallenge(ctx, s.DB, challengeID, ChallengeRegister, &sessionID, at)
	if err != nil || !ok {
		return nil, firstErr(err, ErrBadPasskey)
	}
	return withCaller(ctx, s, c, stepUpAccess, func(tx Executor, userID string, creds attemptTable) (*Passkey, error) {
		user, err := s.passkeyUser(ctx, tx, userID)
		if err != nil {
			return nil, err
		}
		passkey, err := f.WebAuthn.VerifyRegistration(response, expected, user)
		if err != nil {
			return nil, ErrBadPasskey
		}
		deviceID := c.Session.DeviceID
		passkey.UserID, passkey.Name, passkey.DeviceID, passkey.CreatedAt = userID, name, &deviceID, at
		saved, err := insertPasskey(ctx, tx, passkey)
		if err != nil {
			return nil, err
		}
		if !saved {
			return nil, ErrBadPasskey
		}
		return passkey, s.securityChanged(ctx, tx, userID, creds)
	})
}

// firstErr is err when there is one, else fallback.
func firstErr(err, fallback error) error {
	if err != nil {
		return err
	}
	return fallback
}
