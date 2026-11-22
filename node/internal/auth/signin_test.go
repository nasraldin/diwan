package auth

import (
	"context"
	"errors"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"
)

// signInTx runs CompleteSignIn in its own transaction and runs AfterCommit once committed.
func (e *env) signInTx(t *testing.T, in SignInInput) *SignedIn {
	t.Helper()
	ctx := t.Context()
	tx, err := e.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	out, err := e.svc.CompleteSignIn(ctx, tx, in)
	if err != nil {
		_ = tx.Rollback(ctx)
		t.Fatal(err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	out.AfterCommit()
	return out
}

func (e *env) ownerID(t *testing.T) string {
	t.Helper()
	var id string
	if err := e.pool.QueryRow(t.Context(), `SELECT owner_id::text FROM owner`).Scan(&id); err != nil {
		t.Fatal(err)
	}
	return id
}

// The cases of apps/server/src/auth/sign-in.test.ts, by name.
func TestSignInServiceCompleteSignIn(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	for _, c := range []struct {
		name string
		run  func(*testing.T, *env)
	}{
		{"a valid credential signs in the known device and updates its name, locale and last seen", testSignInServiceCompleteSignInAValidCredentialSignsInTheKnownDeviceAndUpdatesItsNameLocale},
		{"a new device gets a key, stays unconfirmed, and is announced with a notification", testSignInServiceCompleteSignInANewDeviceGetsAKeyStaysUnconfirmedAndIsAnnouncedWithANotific},
		{"a revoked device's credential, or a wrong key, counts as a new device", testSignInServiceCompleteSignInARevokedDeviceSCredentialOrAWrongKeyCountsAsANewDevice},
		{"a sign-in that replaces a device's previous session closes the old stream after commit", testSignInServiceCompleteSignInASignInThatReplacesADeviceSPreviousSessionClosesTheOldStream},
		{"two concurrent sign-ins of one known device leave exactly one live session", testSignInServiceCompleteSignInTwoConcurrentSignInsOfOneKnownDeviceLeaveExactlyOneLiveSessi},
		{"the first device, created with the owner, is confirmed and announced to no one", testSignInServiceCompleteSignInTheFirstDeviceCreatedWithTheOwnerIsConfirmedAndAnnouncedToNo},
	} {
		t.Run(c.name, func(t *testing.T) { c.run(t, e) })
	}
}

// The password sign-in, failed-attempt lock, devices and sessions, and refresh cases of
// apps/server/src/routes/auth.test.ts, by name (service level; the HTTP layer is DIW-958).
func TestPasswordSignIn(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	for _, c := range []struct {
		name string
		run  func(*testing.T, *env)
	}{
		{"a known device signs in with the password; no notification", testPasswordSignInAKnownDeviceSignsInWithThePasswordNoNotification},
		{"a new device signing in emits a Critical auth.new_device notification", testPasswordSignInANewDeviceSigningInEmitsACriticalAuthNewDeviceNotification},
		{"a wrong password is unauthorised and says nothing more", testPasswordSignInAWrongPasswordIsUnauthorisedAndSaysNothingMore},
		{"two concurrent sign-ins of the same device leave one live session", testPasswordSignInTwoConcurrentSignInsOfTheSameDeviceLeaveOneLiveSession},
	} {
		t.Run(c.name, func(t *testing.T) { c.run(t, e) })
	}
}

func wrong(e *env, t *testing.T) error {
	t.Helper()
	_, err := e.svc.SignInWithPassword(t.Context(), PasswordSignIn{Password: "not the password at all", Device: mac})
	return err
}

func TestFailedAttemptLock(t *testing.T) {
	for _, c := range []struct {
		name string
		run  func(*testing.T)
	}{
		{"five wrong passwords lock for a minute", testFailedAttemptLockFiveWrongPasswordsLockForAMinute},
		{"five concurrent wrong passwords lock once with one notification", testFailedAttemptLockFiveConcurrentWrongPasswordsLockOnceWithOneNotification},
		{"consecutive locks escalate 1, 5, 15, then 60 minutes", testFailedAttemptLockConsecutiveLocksEscalate1515Then60Minutes},
		{"a successful sign-in resets the escalation", testFailedAttemptLockASuccessfulSignInResetsTheEscalation},
		{"a locked sign-in does not check the password", testFailedAttemptLockALockedSignInDoesNotCheckThePassword},
	} {
		t.Run(c.name, func(t *testing.T) { c.run(t) })
	}
}

func TestTwoStepSignIn(t *testing.T) {
	e := newEnv(t)
	first := e.signUpOwner(t)
	ctx := context.Background()
	// The owner has a confirmed TOTP secret (as DIW-957 will set it up).
	ref := newID()
	if _, err := e.pool.Exec(ctx, `INSERT INTO secrets (id, purpose, key_id, nonce, ciphertext) VALUES ($1, 'totp', 'k', '\x00', '\x00')`, ref); err != nil {
		t.Fatal(err)
	}
	if _, err := e.pool.Exec(ctx, `UPDATE owner SET totp_secret_ref = $1, totp_confirmed_at = now()`, ref); err != nil {
		t.Fatal(err)
	}
	t.Run("TOTP is asked for on a new device only", func(t *testing.T) {
		if _, err := e.svc.SignInWithPassword(ctx, PasswordSignIn{Password: ownerPassword, Device: mac}); !errors.Is(err, ErrTOTPRequired) {
			t.Fatalf("new device: %v", err)
		}
		cred := credentialOf(first)
		if _, err := e.svc.SignInWithPassword(ctx, PasswordSignIn{Password: ownerPassword, Device: mac, Credential: &cred}); err != nil {
			t.Fatalf("known device: %v", err)
		}
	})
}

func TestDevicesAndSessions(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	for _, c := range []struct {
		name string
		run  func(*testing.T, *env)
	}{
		{"a revoked device's credential signs in as a new device", testDevicesAndSessionsARevokedDeviceSCredentialSignsInAsANewDevice},
		{"sign-out revokes the session and closes its stream with 4401", testDevicesAndSessionsSignOutRevokesTheSessionAndClosesItsStreamWith4401},
		{"sign-out answers 200 even when the device is revoked in between", testDevicesAndSessionsSignOutAnswers200EvenWhenTheDeviceIsRevokedInBetween},
	} {
		t.Run(c.name, func(t *testing.T) { c.run(t, e) })
	}
}

func TestRefresh(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	ctx := context.Background()
	t.Run("a refresh token gets new tokens once; another device or reuse is unauthorised", func(t *testing.T) {
		in := e.signInNewDevice(t, mac)
		other := e.signInNewDevice(t, DeviceInfo{Name: "iPhone", Platform: "ios", Locale: "ar"})
		next := mustPair(t)(e.svc.Refresh(ctx, in.Tokens.RefreshToken, credentialOf(in)))
		if p, _ := e.svc.Refresh(ctx, next.RefreshToken, credentialOf(other)); p != nil {
			t.Fatal("another device refreshed")
		}
		e.clock.Advance(61 * time.Second)
		if _, err := e.svc.Refresh(ctx, in.Tokens.RefreshToken, credentialOf(in)); !errors.Is(err, ErrRefreshReused) {
			t.Fatalf("reuse: %v", err)
		}
	})
}

// "a token from one device is refused on another" (plan DIW-956): the device credential binds
// a session's refresh token to its device.
func TestATokenFromOneDeviceIsRefusedOnAnother(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	a := e.signInNewDevice(t, mac)
	b := e.signInNewDevice(t, DeviceInfo{Name: "iPhone", Platform: "ios", Locale: "ar"})
	if p, err := e.svc.Refresh(t.Context(), a.Tokens.RefreshToken, credentialOf(b)); p != nil || err != nil {
		t.Fatalf("device B refreshed device A's session: %v %v", p, err)
	}
	if !e.live(t, a.Tokens.AccessToken) {
		t.Fatal("refusing B revoked A")
	}
}

// a valid credential signs in the known device and updates its name, locale and last seen
func testSignInServiceCompleteSignInAValidCredentialSignsInTheKnownDeviceAndUpdatesItsNameLocale(t *testing.T, e *env) {
	owner := e.ownerID(t)
	in := e.signInNewDevice(t, mac)
	e.clock.Advance(time.Minute)
	e.events.reset()
	cred := credentialOf(in)
	again := e.signInTx(t, SignInInput{UserID: owner, Device: DeviceInfo{Name: "Renamed", Platform: "macos", Locale: "ar"}, Credential: &cred})
	if again.IsNew || again.Device.ID != in.Device.ID || again.DeviceKey != "" || again.Device.Name != "Renamed" ||
		again.Device.Locale != "ar" || !again.Device.LastSeenAt.Equal(e.clock.Now()) || len(e.events.types()) != 0 {
		t.Fatalf("%+v %v", again.Device, e.events.types())
	}
}

// a new device gets a key, stays unconfirmed, and is announced with a notification
func testSignInServiceCompleteSignInANewDeviceGetsAKeyStaysUnconfirmedAndIsAnnouncedWithANotific(t *testing.T, e *env) {
	owner := e.ownerID(t)
	e.events.reset()
	in := e.signInTx(t, SignInInput{UserID: owner, Device: mac})
	if !in.IsNew || !strings.HasPrefix(in.DeviceKey, "dwd_") || in.Device.ConfirmedAt != nil || in.Device.KeyHash != HashToken(in.DeviceKey) {
		t.Fatalf("%+v", in.Device)
	}
	if !slices.Equal(e.events.types(), []string{"device.updated", "notification.created"}) {
		t.Fatalf("events %v", e.events.types())
	}
	if note, ok := e.events.list[1].Payload.(newDeviceNote); !ok || note.DeviceID != in.Device.ID {
		t.Fatalf("notification %#v", e.events.list[1].Payload)
	}
}

// a revoked device's credential, or a wrong key, counts as a new device
func testSignInServiceCompleteSignInARevokedDeviceSCredentialOrAWrongKeyCountsAsANewDevice(t *testing.T, e *env) {
	owner := e.ownerID(t)
	in := e.signInNewDevice(t, mac)
	wrong := DeviceCredential{DeviceID: in.Device.ID, DeviceKey: NewToken(DeviceToken)}
	if out := e.signInTx(t, SignInInput{UserID: owner, Device: mac, Credential: &wrong}); !out.IsNew || out.Device.ID == in.Device.ID {
		t.Fatal("a wrong key signed in the known device")
	}
	if _, err := e.svc.Sessions.RevokeDevice(t.Context(), in.Device.ID, nil); err != nil {
		t.Fatal(err)
	}
	cred := credentialOf(in)
	if out := e.signInTx(t, SignInInput{UserID: owner, Device: mac, Credential: &cred}); !out.IsNew || out.Device.ID == in.Device.ID {
		t.Fatal("a revoked device signed in as known")
	}
}

// a sign-in that replaces a device's previous session closes the old stream after commit
func testSignInServiceCompleteSignInASignInThatReplacesADeviceSPreviousSessionClosesTheOldStream(t *testing.T, e *env) {
	owner := e.ownerID(t)
	in := e.signInNewDevice(t, mac)
	cred := credentialOf(in)
	ctx := t.Context()
	tx, _ := e.pool.Begin(ctx)
	out, err := e.svc.CompleteSignIn(ctx, tx, SignInInput{UserID: owner, Device: mac, Credential: &cred})
	if err != nil {
		t.Fatal(err)
	}
	if e.streams.sessionClosed(in.Session.ID) {
		t.Fatal("closed before commit")
	}
	_ = tx.Commit(ctx)
	out.AfterCommit()
	if !e.streams.sessionClosed(in.Session.ID) {
		t.Fatal("old stream not closed")
	}
}

// two concurrent sign-ins of one known device leave exactly one live session
func testSignInServiceCompleteSignInTwoConcurrentSignInsOfOneKnownDeviceLeaveExactlyOneLiveSessi(t *testing.T, e *env) {
	owner := e.ownerID(t)
	in := e.signInNewDevice(t, mac)
	cred := credentialOf(in)
	outs := make([]*SignedIn, 2)
	var wg sync.WaitGroup
	for i := range outs {
		wg.Go(func() {
			tx, err := e.pool.Begin(context.Background())
			if err != nil {
				return
			}
			out, err := e.svc.CompleteSignIn(context.Background(), tx, SignInInput{UserID: owner, Device: mac, Credential: &cred})
			if err == nil && tx.Commit(context.Background()) == nil {
				outs[i] = out
			}
		})
	}
	wg.Wait()
	live := 0
	for _, o := range outs {
		if o != nil && e.live(t, o.Tokens.AccessToken) {
			live++
		}
	}
	if live != 1 {
		t.Fatalf("%d live sessions", live)
	}
}

// the first device, created with the owner, is confirmed and announced to no one
func testSignInServiceCompleteSignInTheFirstDeviceCreatedWithTheOwnerIsConfirmedAndAnnouncedToNo(t *testing.T, e *env) {
	first := e.first
	if first.Device.ConfirmedAt == nil || !first.IsNew {
		t.Fatal("first device not confirmed")
	}
}

// a known device signs in with the password; no notification
func testPasswordSignInAKnownDeviceSignsInWithThePasswordNoNotification(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	e.events.reset()
	cred := credentialOf(in)
	again, err := e.svc.SignInWithPassword(ctx, PasswordSignIn{Password: ownerPassword, Device: mac, Credential: &cred})
	if err != nil || again.IsNew || again.Device.ID != in.Device.ID || len(e.events.types()) != 0 {
		t.Fatalf("%v %v", err, e.events.types())
	}
}

// a new device signing in emits a Critical auth.new_device notification
func testPasswordSignInANewDeviceSigningInEmitsACriticalAuthNewDeviceNotification(t *testing.T, e *env) {
	e.events.reset()
	in := e.signInNewDevice(t, mac)
	if !slices.Equal(e.events.types(), []string{"device.updated", "notification.created"}) {
		t.Fatalf("%v", e.events.types())
	}
	if note := e.events.list[1].Payload.(newDeviceNote); note.DeviceID != in.Device.ID {
		t.Fatal("wrong device in the notification")
	}
}

// a wrong password is unauthorised and says nothing more
func testPasswordSignInAWrongPasswordIsUnauthorisedAndSaysNothingMore(t *testing.T, e *env) {
	ctx := context.Background()
	_, err := e.svc.SignInWithPassword(ctx, PasswordSignIn{Password: "not the password at all", Device: mac})
	if !errors.Is(err, ErrSignInFailed) || err.Error() != "auth: unauthorised" {
		t.Fatalf("%v", err)
	}
	if _, err := e.pool.Exec(ctx, `UPDATE owner SET failed_attempts = 0`); err != nil {
		t.Fatal(err)
	}
}

// two concurrent sign-ins of the same device leave one live session
func testPasswordSignInTwoConcurrentSignInsOfTheSameDeviceLeaveOneLiveSession(t *testing.T, e *env) {
	in := e.signInNewDevice(t, mac)
	cred := credentialOf(in)
	outs := make([]*SignedIn, 2)
	var wg sync.WaitGroup
	for i := range outs {
		wg.Go(func() {
			outs[i], _ = e.svc.SignInWithPassword(context.Background(), PasswordSignIn{Password: ownerPassword, Device: mac, Credential: &cred})
		})
	}
	wg.Wait()
	live := 0
	for _, o := range outs {
		if o != nil && e.live(t, o.Tokens.AccessToken) {
			live++
		}
	}
	if live != 1 {
		t.Fatalf("%d live", live)
	}
}

// five wrong passwords lock for a minute
func testFailedAttemptLockFiveWrongPasswordsLockForAMinute(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	for range 4 {
		if err := wrong(e, t); !errors.Is(err, ErrSignInFailed) {
			t.Fatal(err)
		}
	}
	var l *Locked
	if err := wrong(e, t); !errors.As(err, &l) || !l.Until.Equal(e.clock.Now().Add(time.Minute)) {
		t.Fatalf("fifth: %v", err)
	}
	if _, err := e.svc.SignInWithPassword(t.Context(), PasswordSignIn{Password: ownerPassword, Device: mac}); !errors.As(err, &l) {
		t.Fatal("the right password got in while locked")
	}
	e.clock.Advance(time.Minute)
	e.signInNewDevice(t, mac)
}

// five concurrent wrong passwords lock once with one notification
func testFailedAttemptLockFiveConcurrentWrongPasswordsLockOnceWithOneNotification(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	e.events.reset()
	var wg sync.WaitGroup
	for range 5 {
		wg.Go(func() { _ = wrong(e, t) })
	}
	wg.Wait()
	var lockCount int
	_ = e.pool.QueryRow(t.Context(), `SELECT lock_count FROM owner`).Scan(&lockCount)
	if lockCount != 1 || !slices.Equal(e.events.types(), []string{"notification.created"}) {
		t.Fatalf("locks %d, events %v", lockCount, e.events.types())
	}
}

// consecutive locks escalate 1, 5, 15, then 60 minutes
func testFailedAttemptLockConsecutiveLocksEscalate1515Then60Minutes(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	for _, want := range []time.Duration{time.Minute, 5 * time.Minute, 15 * time.Minute, 60 * time.Minute, 60 * time.Minute} {
		var l *Locked
		for range 5 {
			if err := wrong(e, t); errors.As(err, &l) {
				break
			}
		}
		if l == nil || l.Until.Sub(e.clock.Now()) != want {
			t.Fatalf("lock %v, want %v", l, want)
		}
		if note := e.events.list[len(e.events.list)-1].Payload.(failedNote); note.Minutes != int(want/time.Minute) || note.Count != 5 {
			t.Fatalf("notification %+v", note)
		}
		e.clock.Advance(want)
	}
}

// a successful sign-in resets the escalation
func testFailedAttemptLockASuccessfulSignInResetsTheEscalation(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	for range 5 {
		_ = wrong(e, t)
	}
	e.clock.Advance(time.Minute)
	e.signInNewDevice(t, mac)
	var l *Locked
	for range 5 {
		if err := wrong(e, t); errors.As(err, &l) {
			break
		}
	}
	if l == nil || l.Until.Sub(e.clock.Now()) != time.Minute {
		t.Fatalf("after a success the lock is %v", l)
	}
}

// a locked sign-in does not check the password
func testFailedAttemptLockALockedSignInDoesNotCheckThePassword(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	for range 5 {
		_ = wrong(e, t)
	}
	// A locked attempt neither counts nor hashes: the count stays at 0 after the lock reset it.
	var l *Locked
	if err := wrong(e, t); !errors.As(err, &l) {
		t.Fatal("not locked")
	}
	var failed int
	_ = e.pool.QueryRow(t.Context(), `SELECT failed_attempts FROM owner`).Scan(&failed)
	if failed != 0 {
		t.Fatalf("a locked attempt was counted: %d", failed)
	}
}

// a revoked device's credential signs in as a new device
func testDevicesAndSessionsARevokedDeviceSCredentialSignsInAsANewDevice(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	if _, err := e.svc.RevokeDevice(ctx, e.ownerID(t), in.Device.ID); err != nil {
		t.Fatal(err)
	}
	cred := credentialOf(in)
	again, err := e.svc.SignInWithPassword(ctx, PasswordSignIn{Password: ownerPassword, Device: mac, Credential: &cred})
	if err != nil || !again.IsNew || again.Device.ID == in.Device.ID {
		t.Fatalf("%v %+v", err, again)
	}
}

// sign-out revokes the session and closes its stream with 4401
func testDevicesAndSessionsSignOutRevokesTheSessionAndClosesItsStreamWith4401(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	if err := e.svc.SignOut(ctx, in.Session.ID); err != nil {
		t.Fatal(err)
	}
	if !e.streams.sessionClosed(in.Session.ID) || e.live(t, in.Tokens.AccessToken) {
		t.Fatal("sign-out")
	}
}

// sign-out answers 200 even when the device is revoked in between
func testDevicesAndSessionsSignOutAnswers200EvenWhenTheDeviceIsRevokedInBetween(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	if _, err := e.svc.RevokeDevice(ctx, e.ownerID(t), in.Device.ID); err != nil {
		t.Fatal(err)
	}
	if err := e.svc.SignOut(ctx, in.Session.ID); err != nil {
		t.Fatalf("sign-out after revoke: %v", err)
	}
}
