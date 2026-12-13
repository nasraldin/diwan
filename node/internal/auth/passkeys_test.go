package auth

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"slices"
	"testing"
	"time"

	"github.com/go-webauthn/webauthn/protocol"
)

var imac = DeviceInfo{Name: "Office iMac", Platform: "macos", Locale: "en"}

// caller is the session an access token authenticates, as the API's auth hook finds it.
func (e *env) caller(t *testing.T, accessToken string) Caller {
	t.Helper()
	s, _, err := e.svc.Sessions.Authenticate(t.Context(), accessToken)
	if err != nil || s == nil {
		t.Fatalf("not authenticated: %v", err)
	}
	return Caller{Session: s}
}

// registerPasskey adds a new software passkey for the person signed in as in.
func (e *env) registerPasskey(t *testing.T, in *SignedIn) (*softwareAuthenticator, *Passkey) {
	t.Helper()
	a := newSoftwareAuthenticator(t, testOrigin, testRPID)
	c := e.caller(t, in.Tokens.AccessToken)
	opts, err := e.svc.PasskeyRegistrationOptions(t.Context(), c)
	if err != nil {
		t.Fatal(err)
	}
	p, err := e.svc.AddPasskey(t.Context(), c, opts.ChallengeID, "MacBook", a.register(t, opts.Options))
	if err != nil {
		t.Fatal(err)
	}
	return a, p
}

func (e *env) signInOptions(t *testing.T) *Challenged[*protocol.PublicKeyCredentialRequestOptions] {
	t.Helper()
	o, err := e.svc.PasskeySignInOptions(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	return o
}

func (e *env) passkeySignIn(t *testing.T, a *softwareAuthenticator, o *Challenged[*protocol.PublicKeyCredentialRequestOptions], cred *DeviceCredential) (*SignedIn, error) {
	t.Helper()
	return e.svc.SignInWithPasskey(t.Context(), PasskeySignIn{ChallengeID: o.ChallengeID, Response: a.assert(t, o.Options), Device: imac, Credential: cred})
}

func unauthorised(t *testing.T, err error) {
	t.Helper()
	if !errors.Is(err, ErrSignInFailed) {
		t.Fatalf("want ErrSignInFailed, got %v", err)
	}
}

func (e *env) count(t *testing.T, query string, args ...any) int {
	t.Helper()
	var n int
	if err := e.pool.QueryRow(t.Context(), query, args...).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

// asJSON is a value as the API would send it.
func asJSON(t *testing.T, v any) map[string]any {
	t.Helper()
	var out map[string]any
	if err := json.Unmarshal(mustJSON(t, v), &out); err != nil {
		t.Fatal(err)
	}
	return out
}

// The cases of apps/server/src/routes/passkeys.test.ts "passkey registration and sign-in" and
// "unlock", by name (service level; the HTTP layer is DIW-958).
func TestPasskeys(t *testing.T) {
	for _, c := range []struct {
		name string
		run  func(*testing.T, *env, *SignedIn)
	}{
		{"register a passkey, then sign in with it on a new device", testPasskeyRegisterThenSignInOnANewDevice},
		{"a known device signs in with its passkey; no notification", testPasskeyAKnownDeviceSignsIn},
		{"passkey sign-in works while password sign-in is locked", testPasskeyWorksWhilePasswordIsLocked},
		{"an unknown passkey is refused", testPasskeyAnUnknownPasskeyIsRefused},
		{"an assertion for another user handle is refused", testPasskeyAnAssertionForAnotherUserHandleIsRefused},
		{"an assertion without user verification is refused", testPasskeyAnAssertionWithoutUserVerificationIsRefused},
		{"a signature counter that goes back is refused", testPasskeyASignatureCounterThatGoesBackIsRefused},
		{"a challenge cannot be used twice", testPasskeyAChallengeCannotBeUsedTwice},
		{"a failed check uses up its challenge", testPasskeyAFailedCheckUsesUpItsChallenge},
		{"a challenge expires after 5 minutes", testPasskeyAChallengeExpiresAfter5Minutes},
		{"creating a challenge deletes the expired ones", testPasskeyCreatingAChallengeDeletesTheExpiredOnes},
		{"an assertion for another origin is refused", testPasskeyAnAssertionForAnotherOriginIsRefused},
		{"an assertion for another rpID is refused", testPasskeyAnAssertionForAnotherRpIDIsRefused},
		{"a server with no WebAuthn origins refuses every passkey", testPasskeyAServerWithNoWebAuthnOriginsRefusesEveryPasskey},
		{"a registration challenge belongs to the session that asked for it", testPasskeyARegistrationChallengeBelongsToTheSessionThatAskedForIt},
		{"adding the same passkey twice is refused", testPasskeyAddingTheSamePasskeyTwiceIsRefused},
		{"adding a passkey needs a recent sign-in", testPasskeyAddingAPasskeyNeedsARecentSignIn},
		{"unlock with the passkey after the idle lock", testUnlockAfterTheIdleLock},
		{"a challenge works only for its purpose", testPasskeyAChallengeWorksOnlyForItsPurpose},
		{"one session cannot use another session's unlock challenge", testPasskeyOneSessionCannotUseAnotherSessionSUnlockChallenge},
		{"unlock refuses a session revoked while the passkey is checked", testPasskeyUnlockRefusesASessionRevokedWhileThePasskeyIsChecked},
		{"unlock refuses an assertion for another user handle", testPasskeyUnlockRefusesAnAssertionForAnotherUserHandle},
		{"unlock needs a passkey", testPasskeyUnlockNeedsAPasskey},
		// "unlock does not accept a password" is the request schema's (DIW-958): Unlock takes
		// only a challenge and an assertion.
	} {
		t.Run(c.name, func(t *testing.T) {
			e := newEnv(t)
			c.run(t, e, e.signUpOwner(t))
		})
	}
}

func TestPasskeySignInRollsBackWhenPostgresRefusesTheSession(t *testing.T) {
	e := newEnv(t)
	ctx := t.Context()
	first := e.signUpOwner(t)
	a, passkey := e.registerPasskey(t, first)
	devices := e.count(t, `SELECT count(*) FROM devices`)
	sessions := e.count(t, `SELECT count(*) FROM sessions`)
	if _, err := e.pool.Exec(ctx, `ALTER TABLE sessions ADD CONSTRAINT refuse_new_session CHECK (false) NOT VALID`); err != nil {
		t.Fatal(err)
	}
	options := e.signInOptions(t)
	e.events.reset()
	if signedIn, err := e.passkeySignIn(t, a, options, nil); err == nil || signedIn != nil {
		t.Fatal("passkey sign-in succeeded without a session")
	}
	stored, err := findPasskey(ctx, e.pool, passkey.ID, false)
	if err != nil || stored == nil || stored.Counter != passkey.Counter || stored.LastUsedAt != nil {
		t.Fatal("a failed sign-in changed the saved passkey")
	}
	if e.count(t, `SELECT count(*) FROM devices`) != devices || e.count(t, `SELECT count(*) FROM sessions`) != sessions || len(e.events.types()) != 0 {
		t.Fatal("a failed sign-in left a device, session or event")
	}
	if _, err := e.pool.Exec(ctx, `ALTER TABLE sessions DROP CONSTRAINT refuse_new_session`); err != nil {
		t.Fatal(err)
	}
	_, err = e.passkeySignIn(t, a, options, nil)
	unauthorised(t, err)
	signedIn, err := e.passkeySignIn(t, a, e.signInOptions(t), nil)
	if err != nil || signedIn == nil || signedIn.Device.ID == first.Device.ID || !e.live(t, signedIn.Tokens.AccessToken) {
		t.Fatalf("a fresh challenge did not sign in after database recovery: %v", err)
	}
}

// register a passkey, then sign in with it on a new device
func testPasskeyRegisterThenSignInOnANewDevice(t *testing.T, e *env, first *SignedIn) {
	e.events.reset()
	a, p := e.registerPasskey(t, first)
	if p.ID != a.id() || p.Name != "MacBook" || p.DeviceID == nil || *p.DeviceID != first.Device.ID || p.DeviceType != "singleDevice" ||
		p.BackedUp || p.Counter != 0 || !slices.Equal(p.Transports, []string{"hybrid", "internal"}) || p.LastUsedAt != nil || p.UserID != first.Device.UserID {
		t.Fatalf("%+v", p)
	}
	// Saving it publishes the owner, with the passkey and no secret material.
	if !slices.Equal(e.events.types(), []string{"owner.updated"}) {
		t.Fatalf("%v", e.events.types())
	}
	published := e.events.list[0].Payload.(SecurityChanged)
	if len(published.Passkeys) != 1 || published.Passkeys[0].ID != a.id() {
		t.Fatalf("%+v", published)
	}

	e.checkRegistrationOptions(t, first, a)
	e.checkNewDeviceSignIn(t, first, a)
}

// checkRegistrationOptions: the options exclude the passkeys the person already has, and ask
// for a discoverable, user-verified passkey with no attestation from this relying party.
func (e *env) checkRegistrationOptions(t *testing.T, first *SignedIn, a *softwareAuthenticator) {
	t.Helper()
	again, err := e.svc.PasskeyRegistrationOptions(t.Context(), e.caller(t, first.Tokens.AccessToken))
	if err != nil {
		t.Fatal(err)
	}
	o := asJSON(t, again.Options)
	exclude := o["excludeCredentials"].([]any)
	selection := o["authenticatorSelection"].(map[string]any)
	if len(exclude) != 1 || exclude[0].(map[string]any)["id"] != a.id() || o["rp"].(map[string]any)["id"] != testRPID ||
		selection["residentKey"] != "required" || selection["userVerification"] != "required" || o["attestation"] != "none" {
		t.Fatalf("%v", o)
	}
}

// checkNewDeviceSignIn signs in with the passkey on a new device and checks what it records.
func (e *env) checkNewDeviceSignIn(t *testing.T, first *SignedIn, a *softwareAuthenticator) {
	t.Helper()
	e.events.reset()
	options := e.signInOptions(t)
	so := asJSON(t, options.Options)
	if so["rpId"] != testRPID || so["userVerification"] != "required" || so["allowCredentials"] != nil {
		t.Fatalf("%v", so)
	}
	in, err := e.passkeySignIn(t, a, options, nil)
	if err != nil {
		t.Fatal(err)
	}
	if in.DeviceKey == "" || in.Device.Name != "Office iMac" || in.Device.UserID != first.Device.UserID {
		t.Fatalf("%+v", in.Device)
	}
	if !slices.Equal(e.events.types(), []string{"device.updated", "notification.created"}) ||
		e.events.list[1].Payload.(newDeviceNote).DeviceID != in.Device.ID {
		t.Fatalf("%v", e.events.types())
	}
	// The counter and last use are stored.
	stored, err := findPasskey(t.Context(), e.pool, a.id(), false)
	if err != nil || stored.Counter != 1 || stored.LastUsedAt == nil || !stored.LastUsedAt.Equal(e.clock.Now()) {
		t.Fatalf("%+v %v", stored, err)
	}
	// The new session works.
	if !e.live(t, in.Tokens.AccessToken) {
		t.Fatal("the new session does not authenticate")
	}
}

// a known device signs in with its passkey; no notification
func testPasskeyAKnownDeviceSignsIn(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	e.events.reset()
	cred := credentialOf(first)
	in, err := e.passkeySignIn(t, a, e.signInOptions(t), &cred)
	if err != nil || in.Device.ID != first.Device.ID || in.DeviceKey != "" {
		t.Fatalf("%+v %v", in, err)
	}
	if slices.Contains(e.events.types(), "notification.created") {
		t.Fatalf("%v", e.events.types())
	}
}

// passkey sign-in works while password sign-in is locked
func testPasskeyWorksWhilePasswordIsLocked(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	password := func(p string) error {
		_, err := e.svc.SignInWithPassword(t.Context(), PasswordSignIn{Password: p, Device: mac})
		return err
	}
	for range 4 {
		unauthorised(t, password("not the password at all"))
	}
	var locked *Locked
	if err := password("not the password at all"); !errors.As(err, &locked) {
		t.Fatalf("%v", err)
	}
	if err := password(ownerPassword); !errors.As(err, &locked) {
		t.Fatalf("%v", err)
	}
	// A failed passkey check is refused and not counted.
	o := e.signInOptions(t)
	var bad map[string]any
	_ = json.Unmarshal(a.assert(t, o.Options), &bad)
	bad["response"].(map[string]any)["signature"] = base64.RawURLEncoding.EncodeToString([]byte("not a signature"))
	_, err := e.svc.SignInWithPasskey(t.Context(), PasskeySignIn{ChallengeID: o.ChallengeID, Response: mustJSON(t, bad), Device: mac})
	unauthorised(t, err)
	if n := e.count(t, `SELECT failed_attempts FROM owner`); n != 0 {
		t.Fatalf("counted: %d", n)
	}
	if _, err := e.passkeySignIn(t, a, e.signInOptions(t), nil); err != nil {
		t.Fatal(err)
	}
	// The passkey reset the count and the escalation.
	if n := e.count(t, `SELECT failed_attempts + lock_count FROM owner`); n != 0 {
		t.Fatalf("not reset: %d", n)
	}
}

// unlock with the passkey after the idle lock
func testUnlockAfterTheIdleLock(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	e.clock.Advance(31 * time.Minute)
	// Refreshing the tokens (they last 15 minutes) does not count as activity.
	tokens, err := e.svc.Refresh(t.Context(), first.Tokens.RefreshToken, credentialOf(first))
	if err != nil || tokens == nil {
		t.Fatalf("%v", err)
	}
	s, locked, err := e.svc.Sessions.Authenticate(t.Context(), tokens.AccessToken)
	if err != nil || !locked || Decide(s, e.clock.Now(), Access{Kind: "owner"}) != DecisionSessionLocked {
		t.Fatalf("not locked: %v", err)
	}
	c := Caller{Session: s}
	o, err := e.svc.UnlockOptions(t.Context(), c)
	if err != nil {
		t.Fatal(err)
	}
	allow := asJSON(t, o.Options)["allowCredentials"].([]any)
	if len(allow) != 1 || allow[0].(map[string]any)["id"] != a.id() {
		t.Fatalf("%v", allow)
	}
	e.checkUnlockWriteRefusal(t, c, tokens.AccessToken, o, a)
	o, err = e.svc.UnlockOptions(t.Context(), c)
	if err != nil {
		t.Fatal(err)
	}
	session, err := e.svc.Unlock(t.Context(), c, o.ChallengeID, a.assert(t, o.Options))
	if err != nil {
		t.Fatal(err)
	}
	now := e.clock.Now()
	if session.ID != first.Session.ID || session.DeviceID != first.Device.ID || !session.LastActiveAt.Equal(now) || !session.AuthenticatedAt.Equal(now) {
		t.Fatalf("%+v", session)
	}
	after, locked, _ := e.svc.Sessions.Authenticate(t.Context(), tokens.AccessToken)
	if locked || Decide(after, now, Access{Kind: "owner"}) != DecisionOK {
		t.Fatal("still locked")
	}
}

func (e *env) checkUnlockWriteRefusal(t *testing.T, c Caller, accessToken string, o *Challenged[*protocol.PublicKeyCredentialRequestOptions], a *softwareAuthenticator) {
	t.Helper()
	ctx := t.Context()
	if _, err := e.pool.Exec(ctx, `ALTER TABLE sessions ADD CONSTRAINT refuse_unlock CHECK (false) NOT VALID`); err != nil {
		t.Fatal(err)
	}
	if session, err := e.svc.Unlock(ctx, c, o.ChallengeID, a.assert(t, o.Options)); err == nil || session != nil {
		t.Fatal("unlock succeeded when PostgreSQL refused to update the session")
	}
	if _, err := e.pool.Exec(ctx, `ALTER TABLE sessions DROP CONSTRAINT refuse_unlock`); err != nil {
		t.Fatal(err)
	}
	afterRefusal, locked, err := e.svc.Sessions.Authenticate(ctx, accessToken)
	if err != nil || !locked || afterRefusal == nil || !afterRefusal.AuthenticatedAt.Equal(c.Session.AuthenticatedAt) {
		t.Fatal("the failed unlock changed the locked session")
	}
	key, err := findPasskey(ctx, e.pool, a.id(), false)
	if err != nil || key == nil || key.Counter != 0 || key.LastUsedAt != nil {
		t.Fatal("the failed unlock changed the passkey")
	}
}

// an unknown passkey is refused
func testPasskeyAnUnknownPasskeyIsRefused(t *testing.T, e *env, _ *SignedIn) {
	_, err := e.passkeySignIn(t, newSoftwareAuthenticator(t, testOrigin, testRPID), e.signInOptions(t), nil)
	unauthorised(t, err)
}

// an assertion for another user handle is refused
func testPasskeyAnAssertionForAnotherUserHandleIsRefused(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	a.userHandle = base64.RawURLEncoding.EncodeToString([]byte(newID()))
	_, err := e.passkeySignIn(t, a, e.signInOptions(t), nil)
	unauthorised(t, err)
	// Without a user handle the credential id alone identifies the passkey.
	a.userHandle = ""
	if _, err := e.passkeySignIn(t, a, e.signInOptions(t), nil); err != nil {
		t.Fatal(err)
	}
}

// an assertion without user verification is refused
func testPasskeyAnAssertionWithoutUserVerificationIsRefused(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	a.assertionFlags = flagUP
	_, err := e.passkeySignIn(t, a, e.signInOptions(t), nil)
	unauthorised(t, err)
}

// a signature counter that goes back is refused
func testPasskeyASignatureCounterThatGoesBackIsRefused(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	if _, err := e.passkeySignIn(t, a, e.signInOptions(t), nil); err != nil {
		t.Fatal(err)
	}
	// The stored counter is 1 now; a cloned authenticator replays 1 again.
	a.counter = 0
	_, err := e.passkeySignIn(t, a, e.signInOptions(t), nil)
	unauthorised(t, err)
	if n := e.count(t, `SELECT counter FROM passkeys`); n != 1 {
		t.Fatalf("counter %d", n)
	}
}

// a challenge cannot be used twice
func testPasskeyAChallengeCannotBeUsedTwice(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	o := e.signInOptions(t)
	if _, err := e.passkeySignIn(t, a, o, nil); err != nil {
		t.Fatal(err)
	}
	_, err := e.passkeySignIn(t, a, o, nil)
	unauthorised(t, err)
}

// a failed check uses up its challenge
func testPasskeyAFailedCheckUsesUpItsChallenge(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	o := e.signInOptions(t)
	a.origin = "https://evil.example"
	_, err := e.passkeySignIn(t, a, o, nil)
	unauthorised(t, err)
	a.origin = testOrigin
	_, err = e.passkeySignIn(t, a, o, nil)
	unauthorised(t, err)
}

// a challenge expires after 5 minutes
func testPasskeyAChallengeExpiresAfter5Minutes(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	o := e.signInOptions(t)
	e.clock.Advance(5 * time.Minute)
	_, err := e.passkeySignIn(t, a, o, nil)
	unauthorised(t, err)
}

// creating a challenge deletes the expired ones
func testPasskeyCreatingAChallengeDeletesTheExpiredOnes(t *testing.T, e *env, _ *SignedIn) {
	e.signInOptions(t)
	e.clock.Advance(6 * time.Minute)
	o := e.signInOptions(t)
	if n := e.count(t, `SELECT count(*) FROM webauthn_challenges`); n != 1 || e.count(t, `SELECT count(*) FROM webauthn_challenges WHERE id = $1`, o.ChallengeID) != 1 {
		t.Fatalf("%d challenges", n)
	}
}

// an assertion for another origin is refused
func testPasskeyAnAssertionForAnotherOriginIsRefused(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	a.origin = "https://diwan.example.evil"
	_, err := e.passkeySignIn(t, a, e.signInOptions(t), nil)
	unauthorised(t, err)
}

// an assertion for another rpID is refused
func testPasskeyAnAssertionForAnotherRpIDIsRefused(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	a.rpID = "example.test"
	_, err := e.passkeySignIn(t, a, e.signInOptions(t), nil)
	unauthorised(t, err)
}

// a server with no WebAuthn origins refuses every passkey
func testPasskeyAServerWithNoWebAuthnOriginsRefusesEveryPasskey(t *testing.T, e *env, first *SignedIn) {
	e.svc.SecondFactors = newTestFactors(t, WebAuthnConfig{RPID: testRPID, RPName: "Diwan"})
	c := e.caller(t, first.Tokens.AccessToken)
	o, err := e.svc.PasskeyRegistrationOptions(t.Context(), c)
	if err != nil {
		t.Fatal(err)
	}
	a := newSoftwareAuthenticator(t, testOrigin, testRPID)
	if _, err := e.svc.AddPasskey(t.Context(), c, o.ChallengeID, "MacBook", a.register(t, o.Options)); !errors.Is(err, ErrBadPasskey) {
		t.Fatalf("%v", err)
	}
}

// a registration challenge belongs to the session that asked for it
func testPasskeyARegistrationChallengeBelongsToTheSessionThatAskedForIt(t *testing.T, e *env, first *SignedIn) {
	o, err := e.svc.PasskeyRegistrationOptions(t.Context(), e.caller(t, first.Tokens.AccessToken))
	if err != nil {
		t.Fatal(err)
	}
	other := e.signInNewDevice(t, mac)
	a := newSoftwareAuthenticator(t, testOrigin, testRPID)
	if _, err := e.svc.AddPasskey(t.Context(), e.caller(t, other.Tokens.AccessToken), o.ChallengeID, "MacBook", a.register(t, o.Options)); !errors.Is(err, ErrBadPasskey) {
		t.Fatalf("%v", err)
	}
}

// adding the same passkey twice is refused
func testPasskeyAddingTheSamePasskeyTwiceIsRefused(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	c := e.caller(t, first.Tokens.AccessToken)
	o, err := e.svc.PasskeyRegistrationOptions(t.Context(), c)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := e.svc.AddPasskey(t.Context(), c, o.ChallengeID, "Again", a.register(t, o.Options)); !errors.Is(err, ErrBadPasskey) {
		t.Fatalf("%v", err)
	}
}

// adding a passkey needs a recent sign-in
func testPasskeyAddingAPasskeyNeedsARecentSignIn(t *testing.T, e *env, first *SignedIn) {
	c := e.caller(t, first.Tokens.AccessToken)
	e.clock.Advance(11 * time.Minute)
	var denied *AccessDenied
	if _, err := e.svc.PasskeyRegistrationOptions(t.Context(), c); !errors.As(err, &denied) || denied.Decision != DecisionReauthRequired {
		t.Fatalf("%v", err)
	}
}

// a challenge works only for its purpose
func testPasskeyAChallengeWorksOnlyForItsPurpose(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	c := e.caller(t, first.Tokens.AccessToken)
	unlock, err := e.svc.UnlockOptions(t.Context(), c)
	if err != nil {
		t.Fatal(err)
	}
	// A sign-in challenge cannot unlock, and an unlock challenge cannot sign in.
	signIn := e.signInOptions(t)
	_, err = e.svc.Unlock(t.Context(), c, signIn.ChallengeID, a.assert(t, signIn.Options))
	unauthorised(t, err)
	cred := credentialOf(first)
	_, err = e.passkeySignIn(t, a, unlock, &cred)
	unauthorised(t, err)
}

// one session cannot use another session's unlock challenge
func testPasskeyOneSessionCannotUseAnotherSessionSUnlockChallenge(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	other := e.caller(t, e.signInNewDevice(t, imac).Tokens.AccessToken)
	mine := e.caller(t, first.Tokens.AccessToken)
	o, err := e.svc.UnlockOptions(t.Context(), mine)
	if err != nil {
		t.Fatal(err)
	}
	response := a.assert(t, o.Options)
	_, err = e.svc.Unlock(t.Context(), other, o.ChallengeID, response)
	unauthorised(t, err)
	// Tried by the other session, it is still unused for its own.
	if _, err := e.svc.Unlock(t.Context(), mine, o.ChallengeID, response); err != nil {
		t.Fatal(err)
	}
}

// unlock refuses a session revoked while the passkey is checked
func testPasskeyUnlockRefusesASessionRevokedWhileThePasskeyIsChecked(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	c := e.caller(t, first.Tokens.AccessToken)
	o, err := e.svc.UnlockOptions(t.Context(), c)
	if err != nil {
		t.Fatal(err)
	}
	// Sign-out lands after the auth hook let the request in (c is that check).
	if _, err := e.svc.Sessions.Revoke(t.Context(), first.Session.ID, nil); err != nil {
		t.Fatal(err)
	}
	var denied *AccessDenied
	if _, err := e.svc.Unlock(t.Context(), c, o.ChallengeID, a.assert(t, o.Options)); !errors.As(err, &denied) || denied.Decision != DecisionUnauthorised {
		t.Fatalf("%v", err)
	}
	var at time.Time
	if err := e.pool.QueryRow(t.Context(), `SELECT authenticated_at FROM sessions WHERE id = $1`, first.Session.ID).Scan(&at); err != nil || !at.Equal(first.Session.AuthenticatedAt) {
		t.Fatalf("authenticated_at moved: %v %v", at, err)
	}
}

// unlock refuses an assertion for another user handle
func testPasskeyUnlockRefusesAnAssertionForAnotherUserHandle(t *testing.T, e *env, first *SignedIn) {
	a, _ := e.registerPasskey(t, first)
	c := e.caller(t, first.Tokens.AccessToken)
	unlock := func() error {
		o, err := e.svc.UnlockOptions(t.Context(), c)
		if err != nil {
			t.Fatal(err)
		}
		_, err = e.svc.Unlock(t.Context(), c, o.ChallengeID, a.assert(t, o.Options))
		return err
	}
	a.userHandle = base64.RawURLEncoding.EncodeToString([]byte(newID()))
	unauthorised(t, unlock())
	// Without a user handle the credential id alone identifies the passkey.
	a.userHandle = ""
	if err := unlock(); err != nil {
		t.Fatal(err)
	}
}

// unlock needs a passkey
func testPasskeyUnlockNeedsAPasskey(t *testing.T, e *env, first *SignedIn) {
	if _, err := e.svc.UnlockOptions(t.Context(), e.caller(t, first.Tokens.AccessToken)); !errors.Is(err, ErrNoPasskey) {
		t.Fatalf("%v", err)
	}
}
