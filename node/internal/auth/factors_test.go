package auth

import (
	"context"
	"encoding/base32"
	"encoding/hex"
	"errors"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
)

const step = 30 * time.Second

func decodeBase32(t *testing.T, s string) []byte {
	t.Helper()
	b, err := base32.StdEncoding.WithPadding(base32.NoPadding).DecodeString(s)
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func (e *env) codeNow(secret []byte) string { return TOTPCode(secret, totpStep(e.clock.Now())) }

// otherCode is a well-formed code that is not this one.
func otherCode(code string) string {
	if code == "000000" {
		return "111111"
	}
	return "000000"
}

// enrol starts two-step setup for the caller and returns the enrolment and its secret.
func (e *env) enrol(t *testing.T, c Caller) (*Enrolment, []byte) {
	t.Helper()
	en, err := e.svc.StartTOTPEnrolment(t.Context(), c)
	if err != nil {
		t.Fatal(err)
	}
	return en, decodeBase32(t, en.Secret)
}

// enableTOTP turns two-step sign-in on for the caller and returns the secret and the code that
// confirmed it.
func (e *env) enableTOTP(t *testing.T, c Caller) (*Enrolment, []byte, string) {
	t.Helper()
	en, secret := e.enrol(t, c)
	code := e.codeNow(secret)
	if err := e.svc.ConfirmTOTP(t.Context(), c, code); err != nil {
		t.Fatal(err)
	}
	return en, secret, code
}

func (e *env) newDeviceSignIn(t *testing.T, code string) (*SignedIn, error) {
	t.Helper()
	return e.svc.SignInWithPassword(t.Context(), PasswordSignIn{Password: ownerPassword, TwoStepCode: code, Device: mac})
}

func wrongCode(t *testing.T, err error) {
	t.Helper()
	if !errors.Is(err, ErrWrongCode) {
		t.Fatalf("want ErrWrongCode, got %v", err)
	}
}

func lockedErr(t *testing.T, err error) {
	t.Helper()
	var l *Locked
	if !errors.As(err, &l) {
		t.Fatalf("want Locked, got %v", err)
	}
}

func reauth(t *testing.T, err error) {
	t.Helper()
	var d *AccessDenied
	if !errors.As(err, &d) || d.Decision != DecisionReauthRequired {
		t.Fatalf("want reauth required, got %v", err)
	}
}

// findEverywhere is every text, JSON and bytea column of the database that holds one of these
// strings (any case) or byte strings (apps/server/test findEverywhere).
func (e *env) findEverywhere(t *testing.T, texts []string, raw [][]byte) []string {
	t.Helper()
	var found []string
	for _, c := range e.searchableColumns(t) {
		if e.columnHolds(t, c, texts, raw) {
			found = append(found, c.table+"."+c.name)
		}
	}
	return found
}

type column struct{ table, name, kind string }

func (e *env) searchableColumns(t *testing.T) []column {
	t.Helper()
	rows, err := e.pool.Query(t.Context(), `SELECT table_name, column_name, data_type FROM information_schema.columns
		WHERE table_schema = 'public' AND data_type IN ('text', 'character varying', 'jsonb', 'bytea') ORDER BY 1, 2`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var columns []column
	for rows.Next() {
		var c column
		if err := rows.Scan(&c.table, &c.name, &c.kind); err != nil {
			t.Fatal(err)
		}
		columns = append(columns, c)
	}
	return columns
}

// columnHolds says whether any row of a column holds one of the texts (text columns) or byte
// strings (bytea columns). Table and column names come from the catalogue, not from input.
func (e *env) columnHolds(t *testing.T, c column, texts []string, raw [][]byte) bool {
	t.Helper()
	from := `SELECT count(*) FROM "` + c.table + `" WHERE `
	q := `"` + c.table + `"."` + c.name + `"`
	if c.kind == "bytea" {
		return slices.ContainsFunc(raw, func(b []byte) bool { return e.count(t, from+`position($1::bytea IN `+q+`) > 0`, b) > 0 })
	}
	return slices.ContainsFunc(texts, func(s string) bool { return e.count(t, from+`strpos(lower(`+q+`::text), lower($1)) > 0`, s) > 0 })
}

// The cases of apps/server/src/routes/totp.test.ts and the two-step cases of
// apps/server/src/routes/auth.test.ts and auth-races.test.ts, by name.
func TestTwoStepSignIn(t *testing.T) {
	for _, c := range []struct {
		name string
		run  func(*testing.T, *env, Caller)
	}{
		// auth.test.ts "two-step sign-in"
		{"TOTP is asked for on a new device only", testTOTPIsAskedForOnANewDeviceOnly},
		{"a wrong or reused TOTP code counts toward the lock", testAWrongOrReusedTOTPCodeCountsTowardTheLock},
		// auth-races.test.ts
		{"TOTP confirmation checks the code at use time after waiting for the owner lock", testTOTPConfirmationChecksTheCodeAtUseTimeAfterWaitingForTheOwnerLock},
		// totp.test.ts "two-step sign-in setup"
		{"TOTP secret is encrypted at rest; only secretRef is stored", testTOTPSecretIsEncryptedAtRestOnlySecretRefIsStored},
		{"the pending secret is encrypted at rest too", testThePendingSecretIsEncryptedAtRestToo},
		{"the enrolment secret is never returned again", testTheEnrolmentSecretIsNeverReturnedAgain},
		{"a TOTP code cannot be reused", testATOTPCodeCannotBeReused},
		{"disable needs a valid code", testDisableNeedsAValidCode},
		{"confirm needs a code from the newest pending secret", testConfirmNeedsACodeFromTheNewestPendingSecret},
		{"a new secret needs two-step sign-in turned off first", testANewSecretNeedsTwoStepSignInTurnedOffFirst},
		{"two-step changes need a recent sign-in", testTwoStepChangesNeedARecentSignIn},
	} {
		t.Run(c.name, func(t *testing.T) {
			e := newEnv(t)
			first := e.signUpOwner(t)
			c.run(t, e, e.caller(t, first.Tokens.AccessToken))
		})
	}
}

type failedSecurityEvent struct{ cause error }

func (e failedSecurityEvent) Append(context.Context, Executor, ...Event) error {
	return e.cause
}

func TestTwoStepConfirmationRollsBackWhenPublishingFails(t *testing.T) {
	e := newEnv(t)
	ctx := t.Context()
	first := e.signUpOwner(t)
	caller := e.caller(t, first.Tokens.AccessToken)
	_, secret := e.enrol(t, caller)
	code := e.codeNow(secret)
	cause := errors.New("event log unavailable")
	e.svc.Events = failedSecurityEvent{cause: cause}

	if err := e.svc.ConfirmTOTP(ctx, caller, code); !errors.Is(err, cause) {
		t.Fatalf("confirmation error = %v, want event log failure", err)
	}
	if e.count(t, `SELECT count(*) FROM owner WHERE totp_secret_ref IS NULL AND totp_pending_secret_ref IS NOT NULL`) != 1 ||
		e.count(t, `SELECT count(*) FROM secrets WHERE purpose = 'totp_pending'`) != 1 ||
		e.count(t, `SELECT count(*) FROM secrets WHERE purpose = 'totp'`) != 0 {
		t.Fatal("failed confirmation changed the pending setup")
	}

	e.events.reset()
	e.svc.Events = e.events
	if err := e.svc.ConfirmTOTP(ctx, caller, code); err != nil {
		t.Fatalf("retry confirmation: %v", err)
	}
	if e.count(t, `SELECT count(*) FROM owner WHERE totp_secret_ref IS NOT NULL AND totp_pending_secret_ref IS NULL`) != 1 ||
		e.count(t, `SELECT count(*) FROM secrets WHERE purpose = 'totp'`) != 1 ||
		e.count(t, `SELECT count(*) FROM secrets WHERE purpose = 'totp_pending'`) != 0 {
		t.Fatal("successful confirmation did not promote the pending setup")
	}
	if got := e.events.types(); !slices.Equal(got, []string{"owner.updated"}) {
		t.Fatalf("events after successful retry = %v", got)
	}
}

func TestTwoStepRemainsEnabledWhenTheDatabaseRefusesSecretRemoval(t *testing.T) {
	e := newEnv(t)
	ctx := t.Context()
	first := e.signUpOwner(t)
	caller := e.caller(t, first.Tokens.AccessToken)
	_, secret, _ := e.enableTOTP(t, caller)
	e.clock.Advance(step)
	code := e.codeNow(secret)
	e.events.reset()
	if _, err := e.pool.Exec(ctx, `
		CREATE TABLE held_totp (secret_id uuid CONSTRAINT held_totp_secret REFERENCES secrets(id));
		INSERT INTO held_totp SELECT totp_secret_ref FROM owner
	`); err != nil {
		t.Fatal("could not set up the database refusal")
	}

	var refusal *pgconn.PgError
	err := e.svc.DisableTOTP(ctx, caller, code)
	if !errors.As(err, &refusal) || refusal.ConstraintName != "held_totp_secret" {
		t.Fatalf("disable returned %v, want a foreign key refusal", err)
	}
	if len(e.events.types()) != 0 || e.count(t, `SELECT count(*) FROM owner JOIN secrets ON secrets.id = owner.totp_secret_ref WHERE secrets.purpose = 'totp'`) != 1 {
		t.Fatal("failed removal changed the enrolled factor or published a security event")
	}
	if _, err := e.newDeviceSignIn(t, ""); !errors.Is(err, ErrTOTPRequired) {
		t.Fatalf("new sign-in after the rollback returned %v, want a two-step challenge", err)
	}

	if _, err := e.pool.Exec(ctx, `DROP TABLE held_totp`); err != nil {
		t.Fatal("could not remove the database refusal")
	}
	if err := e.svc.DisableTOTP(ctx, caller, code); err != nil {
		t.Fatalf("retry after database recovery: %v", err)
	}
	if e.count(t, `SELECT count(*) FROM secrets WHERE purpose = 'totp'`) != 0 {
		t.Fatal("successful disable left a two-step secret behind")
	}
	if _, err := e.newDeviceSignIn(t, ""); err != nil {
		t.Fatalf("new sign-in after disabling two-step sign-in: %v", err)
	}
}

func TestTwoStepSetupKeepsTheOriginalEnrolmentWhenReplacementFails(t *testing.T) {
	e := newEnv(t)
	ctx := t.Context()
	first := e.signUpOwner(t)
	caller := e.caller(t, first.Tokens.AccessToken)
	_, original := e.enrol(t, caller)
	if _, err := e.pool.Exec(ctx, `ALTER TABLE owner ADD CONSTRAINT refuse_pending_factor CHECK (totp_pending_secret_ref IS NULL) NOT VALID`); err != nil {
		t.Fatal(err)
	}

	replacement, err := e.svc.StartTOTPEnrolment(ctx, caller)
	var refusal *pgconn.PgError
	if replacement != nil || !errors.As(err, &refusal) || refusal.ConstraintName != "refuse_pending_factor" {
		t.Fatal("two-step setup did not report the database refusal")
	}
	if pending := e.count(t, `SELECT count(*) FROM secrets WHERE purpose = 'totp_pending'`); pending != 1 {
		t.Fatalf("the failed replacement left %d pending secrets, want one", pending)
	}
	if err := e.svc.ConfirmTOTP(ctx, caller, e.codeNow(original)); err != nil {
		t.Fatalf("the original enrolment could not be confirmed: %v", err)
	}
	if active := e.count(t, `SELECT count(*) FROM secrets WHERE purpose = 'totp'`); active != 1 {
		t.Fatalf("confirmed setup left %d active secrets, want one", active)
	}
}

func TestTwoStepCodesSurviveAnUnsuccessfulSessionWrite(t *testing.T) {
	e := newEnv(t)
	ctx := t.Context()
	first := e.signUpOwner(t)
	_, secret, _ := e.enableTOTP(t, e.caller(t, first.Tokens.AccessToken))
	e.clock.Advance(step)
	code := e.codeNow(secret)
	if _, err := e.pool.Exec(ctx, `ALTER TABLE sessions ADD CONSTRAINT refuse_two_step_session CHECK (false) NOT VALID`); err != nil {
		t.Fatal(err)
	}

	signedIn, err := e.newDeviceSignIn(t, code)
	var refusal *pgconn.PgError
	if signedIn != nil || !errors.As(err, &refusal) || refusal.ConstraintName != "refuse_two_step_session" {
		t.Fatal("two-step sign-in did not report the session creation refusal")
	}
	if devices := e.count(t, `SELECT count(*) FROM devices`); devices != 1 {
		t.Fatalf("the unsuccessful sign-in left %d devices, want one", devices)
	}
	if _, err := e.pool.Exec(ctx, `ALTER TABLE sessions DROP CONSTRAINT refuse_two_step_session`); err != nil {
		t.Fatal(err)
	}
	if signedIn, err := e.newDeviceSignIn(t, code); err != nil || signedIn == nil || signedIn.Session == nil {
		t.Fatal("the same two-step code did not create a session once the database recovered")
	}
	_, err = e.newDeviceSignIn(t, code)
	unauthorised(t, err)
}

func TestTwoStepConfirmationRequiresCurrentSessionToken(t *testing.T) {
	e := newEnv(t)
	ctx := t.Context()
	e.signUpOwner(t)
	signedIn := e.signInNewDevice(t, mac)
	staleCaller := e.caller(t, signedIn.Tokens.AccessToken)
	_, secret := e.enrol(t, staleCaller)
	code := e.codeNow(secret)
	rotated := mustPair(t)(e.svc.Refresh(ctx, signedIn.Tokens.RefreshToken, credentialOf(signedIn)))
	e.events.reset()

	var denied *AccessDenied
	err := e.svc.ConfirmTOTP(ctx, staleCaller, code)
	if !errors.As(err, &denied) || denied.Decision != DecisionUnauthorised {
		t.Fatalf("stale caller confirmation = %v, want unauthorised", err)
	}
	if e.count(t, `SELECT count(*) FROM owner WHERE totp_secret_ref IS NULL AND totp_pending_secret_ref IS NOT NULL`) != 1 {
		t.Fatal("stale caller changed the pending setup")
	}
	if len(e.events.types()) != 0 {
		t.Fatal("stale caller published a security change")
	}

	currentCaller := e.caller(t, rotated.AccessToken)
	if err := e.svc.ConfirmTOTP(ctx, currentCaller, code); err != nil {
		t.Fatalf("confirm with the rotated access token: %v", err)
	}
	if e.count(t, `SELECT count(*) FROM owner WHERE totp_secret_ref IS NOT NULL AND totp_pending_secret_ref IS NULL`) != 1 {
		t.Fatal("current caller did not activate the pending setup")
	}
}

// waitForLockWaiters waits until n statements of this database wait for a lock.
func (e *env) waitForLockWaiters(t *testing.T, n int) {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for e.count(t, `SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`) < n {
		if time.Now().After(deadline) {
			t.Fatalf("no %d lock waiters", n)
		}
		time.Sleep(10 * time.Millisecond)
	}
}

func (e *env) recoverySignIn(email, code string) (*SignedIn, error) {
	return e.svc.SignInWithRecoveryCode(context.Background(), RecoveryCodeSignIn{Email: email, Code: code, Device: mac})
}

// The recovery-code cases of apps/server/src/routes/auth.test.ts and totp.test.ts, by name.
func TestRecoveryCodeSignIn(t *testing.T) {
	for _, c := range []struct {
		name string
		run  func(*testing.T, *env, *SignedIn)
	}{
		{"a recovery code works once, ignores case and hyphens, and reports codes left", testARecoveryCodeWorksOnceIgnoresCaseAndHyphensAndReportsCodesLeft},
		{"concurrent uses of one recovery code: one succeeds", testConcurrentUsesOfOneRecoveryCodeOneSucceeds},
		{"a wrong recovery code counts toward the lock", testAWrongRecoveryCodeCountsTowardTheLock},
		{"regenerating recovery codes invalidates the old ones", testRegeneratingRecoveryCodesInvalidatesTheOldOnes},
		// Go only: a recovery code is a two-step check, being one; and an address with no
		// account locks as one with an account does.
		{"a recovery code signs in where two-step sign-in is on", testARecoveryCodeSignsInWhereTwoStepSignInIsOn},
		{"recovery codes for an unknown address lock like a known one", testRecoveryCodesForAnUnknownAddressLockLikeAKnownOne},
	} {
		t.Run(c.name, func(t *testing.T) {
			e := newEnv(t)
			c.run(t, e, e.signUpOwner(t))
		})
	}
}

func TestRecoveryCodeRegenerationKeepsOldCodesWhenReplacementFails(t *testing.T) {
	e := newEnv(t)
	ctx := t.Context()
	first := e.signUpOwner(t)
	caller := e.caller(t, first.Tokens.AccessToken)
	// Let existing codes be marked used while refusing inserts of fresh unused codes.
	if _, err := e.pool.Exec(ctx, `ALTER TABLE recovery_codes ADD CONSTRAINT refuse_replacement CHECK (used_at IS NOT NULL) NOT VALID`); err != nil {
		t.Fatal("could not set up the database refusal")
	}

	codes, err := e.svc.RegenerateRecoveryCodes(ctx, caller)
	var refusal *pgconn.PgError
	if len(codes) != 0 || !errors.As(err, &refusal) || refusal.ConstraintName != "refuse_replacement" {
		t.Fatal("regeneration did not report the database refusal")
	}
	left, err := e.svc.RecoveryCodesLeft(ctx, first.Device.UserID)
	if err != nil || left != len(first.RecoveryCodes) {
		t.Fatalf("remaining codes after refusal = %d, want %d", left, len(first.RecoveryCodes))
	}
	if _, err := e.recoverySignIn("", first.RecoveryCodes[0]); err != nil {
		t.Fatal("an old recovery code did not work after the rollback")
	}

	if _, err := e.pool.Exec(ctx, `ALTER TABLE recovery_codes DROP CONSTRAINT refuse_replacement`); err != nil {
		t.Fatal("could not remove the database refusal")
	}
	codes, err = e.svc.RegenerateRecoveryCodes(ctx, caller)
	if err != nil || len(codes) != len(first.RecoveryCodes) {
		t.Fatal("regeneration did not replace the full set after the database recovered")
	}
	_, err = e.recoverySignIn("", first.RecoveryCodes[1])
	unauthorised(t, err)
	if _, err := e.recoverySignIn("", codes[0]); err != nil {
		t.Fatal("a recovery code from the new set did not work")
	}
}

func TestRecoveryCodeRemainsUsableWhenTheDatabaseRefusesSessionCreation(t *testing.T) {
	e := newEnv(t)
	ctx := t.Context()
	first := e.signUpOwner(t)
	if _, err := e.pool.Exec(ctx, `ALTER TABLE sessions ADD CONSTRAINT refuse_recovery_session CHECK (false) NOT VALID`); err != nil {
		t.Fatal(err)
	}

	signedIn, err := e.recoverySignIn("", first.RecoveryCodes[0])
	var refusal *pgconn.PgError
	if signedIn != nil || !errors.As(err, &refusal) || refusal.ConstraintName != "refuse_recovery_session" {
		t.Fatal("recovery did not report the session creation refusal")
	}
	if devices := e.count(t, `SELECT count(*) FROM devices`); devices != 1 {
		t.Fatalf("the failed sign-in left %d devices, want one", devices)
	}
	if left, err := e.svc.RecoveryCodesLeft(ctx, first.Device.UserID); err != nil || left != len(first.RecoveryCodes) {
		t.Fatalf("codes remaining after the failed sign-in = %d (%v)", left, err)
	}

	if _, err := e.pool.Exec(ctx, `ALTER TABLE sessions DROP CONSTRAINT refuse_recovery_session`); err != nil {
		t.Fatal(err)
	}
	if signedIn, err := e.recoverySignIn("", first.RecoveryCodes[0]); err != nil || signedIn == nil || signedIn.Session == nil {
		t.Fatal("the original code did not create a session once the database recovered")
	}
	if _, err := e.recoverySignIn("", first.RecoveryCodes[0]); !errors.Is(err, ErrSignInFailed) {
		t.Fatal("the code worked again after a successful sign-in")
	}
}

// The cases of apps/server/src/routes/challenge-limit.test.ts, by name.
func limited(t *testing.T, err error, seconds int) {
	t.Helper()
	var l *ChallengeLimited
	if !errors.As(err, &l) || l.RetryAfterSeconds != seconds {
		t.Fatalf("want limited for %d s, got %v", seconds, err)
	}
}

const signInChallenges = `SELECT count(*) FROM webauthn_challenges WHERE purpose = 'sign_in'`

func TestAnonymousPasskeyChallengeBudget(t *testing.T) {
	t.Run("bounds writes and reports a rolling retry time without blocking authenticated unlock or an issued assertion", testBoundsWritesAndReportsARollingRetryTimeWithoutBlockingAuthenticatedUnl)
	t.Run("shares the atomic budget across server instances and retains it after restart", testSharesTheAtomicBudgetAcrossServerInstancesAndRetainsItAfterRestart)
}

// TOTP is asked for on a new device only
func testTOTPIsAskedForOnANewDeviceOnly(t *testing.T, e *env, c Caller) {
	_, secret, _ := e.enableTOTP(t, c)
	e.clock.Advance(step)
	// Asking for the code does not count as a failure.
	for range 6 {
		if _, err := e.newDeviceSignIn(t, ""); !errors.Is(err, ErrTOTPRequired) {
			t.Fatalf("%v", err)
		}
	}
	in, err := e.newDeviceSignIn(t, e.codeNow(secret))
	if err != nil || in.DeviceKey == "" {
		t.Fatalf("%v", err)
	}
	cred := credentialOf(e.first)
	if _, err := e.svc.SignInWithPassword(t.Context(), PasswordSignIn{Password: ownerPassword, Device: mac, Credential: &cred}); err != nil {
		t.Fatalf("known device: %v", err)
	}
}

// a wrong or reused TOTP code counts toward the lock
func testAWrongOrReusedTOTPCodeCountsTowardTheLock(t *testing.T, e *env, c Caller) {
	_, secret, _ := e.enableTOTP(t, c)
	e.clock.Advance(step)
	code := e.codeNow(secret)
	if _, err := e.newDeviceSignIn(t, code); err != nil {
		t.Fatal(err)
	}
	// The same code again: its step is used up.
	unauthorised(t, func() error { _, err := e.newDeviceSignIn(t, code); return err }())
	for range 3 {
		unauthorised(t, func() error { _, err := e.newDeviceSignIn(t, otherCode(code)); return err }())
	}
	_, err := e.newDeviceSignIn(t, otherCode(code))
	lockedErr(t, err)
}

// TOTP confirmation checks the code at use time after waiting for the owner lock
func testTOTPConfirmationChecksTheCodeAtUseTimeAfterWaitingForTheOwnerLock(t *testing.T, e *env, c Caller) {
	_, secret := e.enrol(t, c)
	code := e.codeNow(secret)
	ctx := context.Background()
	gate, err := e.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = gate.Rollback(ctx) }()
	if _, err := gate.Exec(ctx, `SELECT id FROM owner FOR UPDATE`); err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() { done <- e.svc.ConfirmTOTP(ctx, c, code) }()
	e.waitForLockWaiters(t, 1)
	e.clock.Advance(90 * time.Second)
	if err := gate.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	wrongCode(t, <-done)
	if e.count(t, `SELECT count(*) FROM owner WHERE totp_secret_ref IS NOT NULL`) != 0 {
		t.Fatal("turned on with a stale code")
	}
}

// TOTP secret is encrypted at rest; only secretRef is stored
func testTOTPSecretIsEncryptedAtRestOnlySecretRefIsStored(t *testing.T, e *env, c Caller) {
	en, secret, _ := e.enableTOTP(t, c)
	var ref string
	if err := e.pool.QueryRow(t.Context(), `SELECT totp_secret_ref::text FROM owner WHERE totp_pending_secret_ref IS NULL`).Scan(&ref); err != nil || !uuidForm.MatchString(ref) {
		t.Fatalf("%q %v", ref, err)
	}
	if e.count(t, `SELECT count(*) FROM secrets`) != 1 || e.count(t, `SELECT count(*) FROM secrets WHERE id = $1 AND purpose = 'totp'`, ref) != 1 {
		t.Fatal("not the one totp secret")
	}
	if found := e.findEverywhere(t, []string{en.Secret, hex.EncodeToString(secret)}, [][]byte{secret}); len(found) != 0 {
		t.Fatalf("found in %v", found)
	}
	// The scan does find what is there, in text and bytea columns alike.
	var sealed []byte
	_ = e.pool.QueryRow(t.Context(), `SELECT ciphertext FROM secrets`).Scan(&sealed)
	found := e.findEverywhere(t, []string{"totp"}, [][]byte{sealed})
	if !slices.Contains(found, "secrets.purpose") || !slices.Contains(found, "secrets.ciphertext") {
		t.Fatalf("%v", found)
	}
}

// the pending secret is encrypted at rest too
func testThePendingSecretIsEncryptedAtRestToo(t *testing.T, e *env, c Caller) {
	en, secret := e.enrol(t, c)
	if e.count(t, `SELECT count(*) FROM secrets WHERE purpose = 'totp_pending'`) != 1 || e.count(t, `SELECT count(*) FROM secrets`) != 1 {
		t.Fatal("not one pending secret")
	}
	if found := e.findEverywhere(t, []string{en.Secret}, [][]byte{secret}); len(found) != 0 {
		t.Fatalf("found in %v", found)
	}
}

// the enrolment secret is never returned again
func testTheEnrolmentSecretIsNeverReturnedAgain(t *testing.T, e *env, c Caller) {
	e.events.reset()
	en, secret := e.enrol(t, c)
	if !strings.Contains(en.OTPAuthURI, "secret="+en.Secret) {
		t.Fatal(en.OTPAuthURI)
	}
	// Starting does not turn it on, and tells no one.
	if len(e.events.types()) != 0 || e.count(t, `SELECT count(*) FROM owner WHERE totp_secret_ref IS NOT NULL`) != 0 {
		t.Fatal("started is on")
	}
	if err := e.svc.ConfirmTOTP(t.Context(), c, e.codeNow(secret)); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(e.events.types(), []string{"owner.updated"}) || !e.events.list[0].Payload.(SecurityChanged).TwoStepEnabled {
		t.Fatalf("%v", e.events.types())
	}
	if strings.Contains(string(mustJSON(t, e.events.list)), en.Secret) {
		t.Fatal("the event carries the secret")
	}
}

// a TOTP code cannot be reused
func testATOTPCodeCannotBeReused(t *testing.T, e *env, c Caller) {
	_, secret, code := e.enableTOTP(t, c)
	// The step that confirmed is used up: for sign-in, for disabling and for confirming again.
	unauthorised(t, func() error { _, err := e.newDeviceSignIn(t, code); return err }())
	wrongCode(t, e.svc.DisableTOTP(t.Context(), c, code))
	wrongCode(t, e.svc.ConfirmTOTP(t.Context(), c, code))
	e.clock.Advance(step)
	next := e.codeNow(secret)
	if _, err := e.newDeviceSignIn(t, next); err != nil {
		t.Fatal(err)
	}
	wrongCode(t, e.svc.DisableTOTP(t.Context(), c, next))
	e.clock.Advance(step)
	if err := e.svc.DisableTOTP(t.Context(), c, e.codeNow(secret)); err != nil {
		t.Fatal(err)
	}
}

// disable needs a valid code
func testDisableNeedsAValidCode(t *testing.T, e *env, c Caller) {
	_, secret, _ := e.enableTOTP(t, c)
	e.clock.Advance(step)
	current := e.codeNow(secret)
	wrongCode(t, e.svc.DisableTOTP(t.Context(), c, otherCode(current)))
	// A malformed code (the API's schema refuses it first) is wrong here too.
	wrongCode(t, e.svc.DisableTOTP(t.Context(), c, "12ab"))
	// Wrong codes here do not feed the sign-in lock (the session is signed in already).
	if e.count(t, `SELECT failed_attempts FROM owner`) != 0 || e.count(t, `SELECT count(*) FROM secrets`) != 1 {
		t.Fatal("counted, or the secret went")
	}
	e.events.reset()
	if err := e.svc.DisableTOTP(t.Context(), c, current); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(e.events.types(), []string{"owner.updated"}) || e.events.list[0].Payload.(SecurityChanged).TwoStepEnabled {
		t.Fatalf("%v", e.events.types())
	}
	if e.count(t, `SELECT count(*) FROM secrets`) != 0 || e.count(t, `SELECT count(*) FROM owner WHERE totp_secret_ref IS NULL
		AND totp_pending_secret_ref IS NULL AND totp_confirmed_at IS NULL AND totp_last_used_step IS NULL`) != 1 {
		t.Fatal("not all off")
	}
	// A new device signs in without a code again.
	if _, err := e.newDeviceSignIn(t, "000000"); err != nil {
		t.Fatal(err)
	}
	// Nothing left to turn off.
	e.clock.Advance(step)
	wrongCode(t, e.svc.DisableTOTP(t.Context(), c, e.codeNow(secret)))
}

// confirm needs a code from the newest pending secret
func testConfirmNeedsACodeFromTheNewestPendingSecret(t *testing.T, e *env, c Caller) {
	// No enrolment started.
	wrongCode(t, e.svc.ConfirmTOTP(t.Context(), c, "123456"))
	first, firstSecret := e.enrol(t, c)
	second, secondSecret := e.enrol(t, c)
	if first.Secret == second.Secret {
		t.Fatal("same secret twice")
	}
	// Starting again replaces the pending secret.
	if e.count(t, `SELECT count(*) FROM secrets`) != 1 || e.count(t, `SELECT count(*) FROM secrets WHERE purpose = 'totp_pending'`) != 1 {
		t.Fatal("the old pending secret stayed")
	}
	firstCode, secondCode := e.codeNow(firstSecret), e.codeNow(secondSecret)
	if firstCode != secondCode {
		wrongCode(t, e.svc.ConfirmTOTP(t.Context(), c, firstCode))
	}
	wrongCode(t, e.svc.ConfirmTOTP(t.Context(), c, otherCode(secondCode)))
	if err := e.svc.ConfirmTOTP(t.Context(), c, secondCode); err != nil {
		t.Fatal(err)
	}
}

// a new secret needs two-step sign-in turned off first
func testANewSecretNeedsTwoStepSignInTurnedOffFirst(t *testing.T, e *env, c Caller) {
	_, old, _ := e.enableTOTP(t, c)
	var oldRef string
	_ = e.pool.QueryRow(t.Context(), `SELECT totp_secret_ref::text FROM owner`).Scan(&oldRef)
	// While it is on, a fresh session cannot swap the secret without a current code.
	if _, err := e.svc.StartTOTPEnrolment(t.Context(), c); !errors.Is(err, ErrTwoStepEnabled) {
		t.Fatalf("%v", err)
	}
	if e.count(t, `SELECT count(*) FROM secrets`) != 1 || e.count(t, `SELECT count(*) FROM secrets WHERE id = $1`, oldRef) != 1 {
		t.Fatal("the secrets changed")
	}
	e.clock.Advance(step)
	if err := e.svc.DisableTOTP(t.Context(), c, e.codeNow(old)); err != nil {
		t.Fatal(err)
	}
	_, fresh := e.enrol(t, c)
	if err := e.svc.ConfirmTOTP(t.Context(), c, e.codeNow(fresh)); err != nil {
		t.Fatal(err)
	}
	var ref string
	_ = e.pool.QueryRow(t.Context(), `SELECT totp_secret_ref::text FROM owner`).Scan(&ref)
	if ref == oldRef || e.count(t, `SELECT count(*) FROM secrets`) != 1 || e.count(t, `SELECT count(*) FROM secrets WHERE id = $1 AND purpose = 'totp'`, ref) != 1 {
		t.Fatal("not just the new secret")
	}
	e.clock.Advance(step)
	if oldCode := e.codeNow(old); oldCode != e.codeNow(fresh) {
		unauthorised(t, func() error { _, err := e.newDeviceSignIn(t, oldCode); return err }())
	}
	if _, err := e.newDeviceSignIn(t, e.codeNow(fresh)); err != nil {
		t.Fatal(err)
	}
}

// two-step changes need a recent sign-in
func testTwoStepChangesNeedARecentSignIn(t *testing.T, e *env, c Caller) {
	e.clock.Advance(11 * time.Minute)
	_, err := e.svc.StartTOTPEnrolment(t.Context(), c)
	reauth(t, err)
	_, err = e.svc.RegenerateRecoveryCodes(t.Context(), c)
	reauth(t, err)
	reauth(t, e.svc.ConfirmTOTP(t.Context(), c, "123456"))
	reauth(t, e.svc.DisableTOTP(t.Context(), c, "123456"))
}

// a recovery code works once, ignores case and hyphens, and reports codes left
func testARecoveryCodeWorksOnceIgnoresCaseAndHyphensAndReportsCodesLeft(t *testing.T, e *env, first *SignedIn) {
	code := first.RecoveryCodes[0]
	in, err := e.recoverySignIn("", strings.ToLower(strings.Replace(code, "-", "", 1)))
	if err != nil || in.DeviceKey == "" {
		t.Fatalf("%v", err)
	}
	if left, _ := e.svc.RecoveryCodesLeft(t.Context(), in.Device.UserID); left != 9 {
		t.Fatalf("%d left", left)
	}
	_, err = e.recoverySignIn("", code)
	unauthorised(t, err)
	in, err = e.recoverySignIn("owner@example.com", first.RecoveryCodes[1])
	if err != nil {
		t.Fatal(err)
	}
	if left, _ := e.svc.RecoveryCodesLeft(t.Context(), in.Device.UserID); left != 8 {
		t.Fatalf("%d left", left)
	}
}

// concurrent uses of one recovery code: one succeeds
func testConcurrentUsesOfOneRecoveryCodeOneSucceeds(t *testing.T, e *env, first *SignedIn) {
	var wg sync.WaitGroup
	errs := make([]error, 2)
	for i := range errs {
		wg.Go(func() { _, errs[i] = e.recoverySignIn("", first.RecoveryCodes[2]) })
	}
	wg.Wait()
	ok := 0
	for _, err := range errs {
		if err == nil {
			ok++
		} else {
			unauthorised(t, err)
		}
	}
	if ok != 1 {
		t.Fatalf("%d succeeded", ok)
	}
}

// a wrong recovery code counts toward the lock
func testAWrongRecoveryCodeCountsTowardTheLock(t *testing.T, e *env, first *SignedIn) {
	for range 4 {
		_, err := e.recoverySignIn("", "00000-00000")
		unauthorised(t, err)
	}
	_, err := e.recoverySignIn("", "00000-00000")
	lockedErr(t, err)
	// Locked for every sign-in that counts, the right code included.
	_, err = e.recoverySignIn("", first.RecoveryCodes[0])
	lockedErr(t, err)
}

// regenerating recovery codes invalidates the old ones
func testRegeneratingRecoveryCodesInvalidatesTheOldOnes(t *testing.T, e *env, first *SignedIn) {
	codes, err := e.svc.RegenerateRecoveryCodes(t.Context(), e.caller(t, first.Tokens.AccessToken))
	if err != nil {
		t.Fatal(err)
	}
	distinct := map[string]bool{}
	for _, c := range codes {
		distinct[c] = true
		if slices.Contains(first.RecoveryCodes, c) {
			t.Fatal("an old code again")
		}
	}
	if len(codes) != 10 || len(distinct) != 10 {
		t.Fatalf("%d codes", len(codes))
	}
	_, err = e.recoverySignIn("", first.RecoveryCodes[0])
	unauthorised(t, err)
	in, err := e.recoverySignIn("", codes[0])
	if err != nil {
		t.Fatal(err)
	}
	if left, _ := e.svc.RecoveryCodesLeft(t.Context(), in.Device.UserID); left != 9 {
		t.Fatalf("%d left", left)
	}
	// Only hashes are stored, ten of them.
	if e.count(t, `SELECT count(*) FROM recovery_codes`) != 10 {
		t.Fatal("not ten rows")
	}
	if found := e.findEverywhere(t, codes, nil); len(found) != 0 {
		t.Fatalf("found in %v", found)
	}
	var hash string
	_ = e.pool.QueryRow(t.Context(), `SELECT hash FROM recovery_codes LIMIT 1`).Scan(&hash)
	if found := e.findEverywhere(t, []string{hash}, nil); !slices.Equal(found, []string{"recovery_codes.hash"}) {
		t.Fatalf("%v", found)
	}
}

// a recovery code signs in where two-step sign-in is on
func testARecoveryCodeSignsInWhereTwoStepSignInIsOn(t *testing.T, e *env, first *SignedIn) {
	e.enableTOTP(t, e.caller(t, first.Tokens.AccessToken))
	if _, err := e.recoverySignIn("", first.RecoveryCodes[3]); err != nil {
		t.Fatal(err)
	}
}

// recovery codes for an unknown address lock like a known one
func testRecoveryCodesForAnUnknownAddressLockLikeAKnownOne(t *testing.T, e *env, _ *SignedIn) {
	for range 4 {
		_, err := e.recoverySignIn("nobody@example.com", "00000-00000")
		unauthorised(t, err)
	}
	_, err := e.recoverySignIn("nobody@example.com", "00000-00000")
	lockedErr(t, err)
}

// bounds writes and reports a rolling retry time without blocking authenticated unlock or an issued assertion
func testBoundsWritesAndReportsARollingRetryTimeWithoutBlockingAuthenticatedUnl(t *testing.T) {
	e := newEnv(t)
	first := e.signUpOwner(t)
	a, _ := e.registerPasskey(t, first)
	issued := e.signInOptions(t)
	var wg sync.WaitGroup
	errs := make([]error, 59)
	for i := range errs {
		wg.Go(func() { _, errs[i] = e.svc.PasskeySignInOptions(context.Background()) })
	}
	wg.Wait()
	for _, err := range errs {
		if err != nil {
			t.Fatal(err)
		}
	}
	_, err := e.svc.PasskeySignInOptions(t.Context())
	limited(t, err, 60)
	if n := e.count(t, signInChallenges); n != 60 {
		t.Fatalf("%d", n)
	}
	if _, err := e.svc.UnlockOptions(t.Context(), e.caller(t, first.Tokens.AccessToken)); err != nil {
		t.Fatal(err)
	}
	// Reaching the issuance budget does not invalidate a challenge that was already issued.
	if _, err := e.passkeySignIn(t, a, issued, nil); err != nil {
		t.Fatal(err)
	}
	_, err = e.svc.PasskeySignInOptions(t.Context())
	limited(t, err, 60)
	e.clock.Advance(15 * time.Second)
	_, err = e.svc.PasskeySignInOptions(t.Context())
	limited(t, err, 45)
	e.clock.Advance(45 * time.Second)
	if _, err := e.svc.PasskeySignInOptions(t.Context()); err != nil {
		t.Fatal(err)
	}
	// Old unused/used rows remain until their 5-minute TTL, but no longer consume this minute.
	if n := e.count(t, signInChallenges); n != 61 {
		t.Fatalf("%d", n)
	}
	e.clock.Advance(4 * time.Minute)
	if _, err := e.svc.PasskeySignInOptions(t.Context()); err != nil {
		t.Fatal(err)
	}
	if n := e.count(t, signInChallenges); n != 2 {
		t.Fatalf("%d", n)
	}
}

// shares the atomic budget across server instances and retains it after restart
func testSharesTheAtomicBudgetAcrossServerInstancesAndRetainsItAfterRestart(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	// Another node on the same database, with its own connections.
	other := func() *Service {
		s := *e.svc
		s.SecondFactors = newTestFactors(t, testWebAuthn)
		return &s
	}
	second := other()
	var wg sync.WaitGroup
	errs := make([]error, 80)
	for i := range errs {
		svc := e.svc
		if i%2 == 1 {
			svc = second
		}
		wg.Go(func() { _, errs[i] = svc.PasskeySignInOptions(context.Background()) })
	}
	wg.Wait()
	ok, refusedCount := 0, 0
	for _, err := range errs {
		var l *ChallengeLimited
		switch {
		case err == nil:
			ok++
		case errors.As(err, &l):
			refusedCount++
		default:
			t.Fatal(err)
		}
	}
	if ok != 60 || refusedCount != 20 || e.count(t, signInChallenges) != 60 {
		t.Fatalf("%d issued, %d limited", ok, refusedCount)
	}
	restarted := other()
	_, err := restarted.PasskeySignInOptions(t.Context())
	limited(t, err, 60)
	e.clock.Advance(time.Minute)
	if _, err := restarted.PasskeySignInOptions(t.Context()); err != nil {
		t.Fatal(err)
	}
}
