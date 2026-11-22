package auth

import (
	"crypto/rand"
	"encoding/base64"
	"errors"
	"slices"
	"testing"
)

// insertTestPasskey stores a passkey with no real key, as apps/server/src/routes/devices.test.ts
// does, bound to a device.
func (e *env) insertTestPasskey(t *testing.T, userID, deviceID, deviceType string, transports ...string) string {
	t.Helper()
	id := make([]byte, 16)
	_, _ = rand.Read(id)
	p := &Passkey{ID: base64.RawURLEncoding.EncodeToString(id), UserID: userID, Name: deviceType, PublicKey: "AA", Transports: transports,
		DeviceID: &deviceID, DeviceType: deviceType, BackedUp: deviceType == "multiDevice", CreatedAt: e.clock.Now()}
	if p.Transports == nil {
		p.Transports = []string{"internal"}
	}
	if ok, err := insertPasskey(t.Context(), e.pool, p); err != nil || !ok {
		t.Fatalf("%v", err)
	}
	return p.ID
}

func (e *env) passkeyIDs(t *testing.T) []string {
	t.Helper()
	rows, err := e.pool.Query(t.Context(), `SELECT id FROM passkeys ORDER BY id`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var ids []string
	for rows.Next() {
		var id string
		_ = rows.Scan(&id)
		ids = append(ids, id)
	}
	return ids
}

// apps/server/src/routes/devices.test.ts, by name.
func TestRevokingADeviceDeletesEverySingleDevicePasskeyBoundToItNotSyncedOnes(t *testing.T) {
	e := newEnv(t)
	first := e.signUpOwner(t)
	second := e.signInNewDevice(t, imac)
	owner := first.Device.UserID
	e.insertTestPasskey(t, owner, second.Device.ID, "singleDevice")
	synced := e.insertTestPasskey(t, owner, second.Device.ID, "multiDevice")
	elsewhere := e.insertTestPasskey(t, owner, first.Device.ID, "singleDevice")
	// Transports are client hints: a passkey that claims usb or nfc goes too (fail closed).
	e.insertTestPasskey(t, owner, second.Device.ID, "singleDevice", "usb")
	e.insertTestPasskey(t, owner, second.Device.ID, "singleDevice", "internal", "nfc")
	kept := []string{synced, elsewhere}
	slices.Sort(kept)
	e.events.reset()
	if _, err := e.svc.RevokeDevice(t.Context(), owner, second.Device.ID); err != nil {
		t.Fatal(err)
	}
	if left := e.passkeyIDs(t); !slices.Equal(left, kept) {
		t.Fatalf("%v, want %v", left, kept)
	}
	if !slices.Equal(e.events.types(), []string{"device.updated", "owner.updated"}) {
		t.Fatalf("%v", e.events.types())
	}
	var published []string
	for _, p := range e.events.list[1].Payload.(SecurityChanged).Passkeys {
		published = append(published, p.ID)
	}
	slices.Sort(published)
	if !slices.Equal(published, kept) {
		t.Fatalf("%v", published)
	}
}

// Go only (the TypeScript server has one person): each person's second factors are their own,
// and a removal takes them away.
func TestSecondFactorsArePerPerson(t *testing.T) {
	t.Run("an invited person gets their own ten recovery codes", testAnInvitedPersonGetsTheirOwnTenRecoveryCodes)
	t.Run("a passkey signs its own person in, and unlocks only their sessions", testAPasskeySignsItsOwnPersonInAndUnlocksOnlyTheirSessions)
	t.Run("an invited person's two-step sign-in is theirs", testAnInvitedPersonSTwoStepSignInIsTheirs)
	t.Run("removing a person deletes their passkeys, recovery codes and two-step secrets", testRemovingAPersonDeletesTheirPasskeysRecoveryCodesAndTwoStepSecrets)
	t.Run("a passkey of a person removed in the meantime is refused", testAPasskeyOfAPersonRemovedInTheMeantimeIsRefused)
	t.Run("a node without second factors makes no recovery codes and refuses their methods", testANodeWithoutSecondFactorsMakesNoRecoveryCodesAndRefusesTheirMethods)
}

// an invited person gets their own ten recovery codes
func testAnInvitedPersonGetsTheirOwnTenRecoveryCodes(t *testing.T) {
	e := newEnv(t)
	first := e.signUpOwner(t)
	layla := invite(e, t, e.ownerID(t), "layla@example.com", RoleMember)
	if len(layla.RecoveryCodes) != 10 || len(first.RecoveryCodes) != 10 {
		t.Fatalf("%d and %d codes", len(layla.RecoveryCodes), len(first.RecoveryCodes))
	}
	// One person's code does not sign in as another.
	_, err := e.recoverySignIn("layla@example.com", first.RecoveryCodes[0])
	unauthorised(t, err)
	_, err = e.recoverySignIn("", layla.RecoveryCodes[0])
	unauthorised(t, err)
	in, err := e.recoverySignIn("layla@example.com", layla.RecoveryCodes[0])
	if err != nil || in.Device.UserID != layla.Device.UserID {
		t.Fatalf("%v", err)
	}
	if left, _ := e.svc.RecoveryCodesLeft(t.Context(), e.ownerID(t)); left != 10 {
		t.Fatalf("the owner has %d left", left)
	}
}

// a passkey signs its own person in, and unlocks only their sessions
func testAPasskeySignsItsOwnPersonInAndUnlocksOnlyTheirSessions(t *testing.T) {
	e := newEnv(t)
	first := e.signUpOwner(t)
	layla := invite(e, t, e.ownerID(t), "layla@example.com", RoleMember)
	ownerKey, _ := e.registerPasskey(t, first)
	laylaKey, p := e.registerPasskey(t, layla)
	if p.UserID != layla.Device.UserID {
		t.Fatal("stored for the wrong person")
	}
	in, err := e.passkeySignIn(t, laylaKey, e.signInOptions(t), nil)
	if err != nil || in.Device.UserID != layla.Device.UserID {
		t.Fatalf("%v", err)
	}
	// Layla's unlock lists only her passkey; the owner's passkey cannot unlock her session.
	c := e.caller(t, layla.Tokens.AccessToken)
	o, err := e.svc.UnlockOptions(t.Context(), c)
	if err != nil {
		t.Fatal(err)
	}
	if allow := asJSON(t, o.Options)["allowCredentials"].([]any); len(allow) != 1 || allow[0].(map[string]any)["id"] != laylaKey.id() {
		t.Fatalf("%v", allow)
	}
	_, err = e.svc.Unlock(t.Context(), c, o.ChallengeID, ownerKey.assert(t, o.Options))
	unauthorised(t, err)
	// Only the first account's changes are published (the domain events describe it alone).
	e.events.reset()
	e.registerPasskey(t, layla)
	if slices.Contains(e.events.types(), "owner.updated") {
		t.Fatal("published an invited person's passkey as the owner's")
	}
}

// an invited person's two-step sign-in is theirs
func testAnInvitedPersonSTwoStepSignInIsTheirs(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	layla := invite(e, t, e.ownerID(t), "layla@example.com", RoleMember)
	c := e.caller(t, layla.Tokens.AccessToken)
	_, secret, _ := e.enableTOTP(t, c)
	if e.count(t, `SELECT count(*) FROM user_credentials WHERE totp_secret_ref IS NOT NULL`) != 1 ||
		e.count(t, `SELECT count(*) FROM owner WHERE totp_secret_ref IS NOT NULL`) != 0 {
		t.Fatal("stored in the wrong place")
	}
	laylaSignIn := func(code string) error {
		_, err := e.svc.SignInWithPassword(t.Context(), PasswordSignIn{Email: "layla@example.com", Password: "another long passphrase", TwoStepCode: code, Device: imac})
		return err
	}
	if err := laylaSignIn(""); !errors.Is(err, ErrTOTPRequired) {
		t.Fatalf("%v", err)
	}
	e.clock.Advance(step)
	code := e.codeNow(secret)
	if err := laylaSignIn(code); err != nil {
		t.Fatal(err)
	}
	unauthorised(t, laylaSignIn(code))
	// The owner still signs in on a new device without a code.
	if _, err := e.newDeviceSignIn(t, ""); err != nil {
		t.Fatal(err)
	}
	e.clock.Advance(step)
	if err := e.svc.DisableTOTP(t.Context(), e.caller(t, layla.Tokens.AccessToken), e.codeNow(secret)); err != nil {
		t.Fatal(err)
	}
	if e.count(t, `SELECT count(*) FROM secrets`) != 0 {
		t.Fatal("the secret stayed")
	}
}

// removing a person deletes their passkeys, recovery codes and two-step secrets
func testRemovingAPersonDeletesTheirPasskeysRecoveryCodesAndTwoStepSecrets(t *testing.T) {
	e := newEnv(t)
	first := e.signUpOwner(t)
	layla := invite(e, t, e.ownerID(t), "layla@example.com", RoleMember)
	ownerKey, _ := e.registerPasskey(t, first)
	laylaKey, _ := e.registerPasskey(t, layla)
	c := e.caller(t, layla.Tokens.AccessToken)
	e.enableTOTP(t, c)
	if err := e.svc.RemoveUser(t.Context(), e.ownerID(t), layla.Device.UserID); err != nil {
		t.Fatal(err)
	}
	if ids := e.passkeyIDs(t); !slices.Equal(ids, []string{ownerKey.id()}) {
		t.Fatalf("%v", ids)
	}
	if e.count(t, `SELECT count(*) FROM recovery_codes WHERE user_id = $1`, layla.Device.UserID) != 0 ||
		e.count(t, `SELECT count(*) FROM recovery_codes`) != 10 || e.count(t, `SELECT count(*) FROM secrets`) != 0 ||
		e.count(t, `SELECT count(*) FROM user_credentials WHERE totp_secret_ref IS NOT NULL OR totp_pending_secret_ref IS NOT NULL`) != 0 {
		t.Fatal("something of theirs stayed")
	}
	_, err := e.passkeySignIn(t, laylaKey, e.signInOptions(t), nil)
	unauthorised(t, err)
	_, err = e.recoverySignIn("layla@example.com", layla.RecoveryCodes[1])
	unauthorised(t, err)
}

// a passkey of a person removed in the meantime is refused
func testAPasskeyOfAPersonRemovedInTheMeantimeIsRefused(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	layla := invite(e, t, e.ownerID(t), "layla@example.com", RoleMember)
	key, _ := e.registerPasskey(t, layla)
	// Removed by the database alone, passkeys left behind: the sign-in still checks the person.
	if _, err := e.pool.Exec(t.Context(), `UPDATE users SET removed_at = now() WHERE id = $1`, layla.Device.UserID); err != nil {
		t.Fatal(err)
	}
	_, err := e.passkeySignIn(t, key, e.signInOptions(t), nil)
	unauthorised(t, err)
}

// a node without second factors makes no recovery codes and refuses their methods
func testANodeWithoutSecondFactorsMakesNoRecoveryCodesAndRefusesTheirMethods(t *testing.T) {
	e := newEnv(t)
	e.svc.SecondFactors = nil
	first := e.signUpOwner(t)
	if first.RecoveryCodes != nil || e.count(t, `SELECT count(*) FROM recovery_codes`) != 0 {
		t.Fatal("made recovery codes")
	}
	if _, err := e.svc.PasskeySignInOptions(t.Context()); !errors.Is(err, ErrSecondFactorsOff) {
		t.Fatalf("%v", err)
	}
	if _, err := e.recoverySignIn("", "00000-00000"); !errors.Is(err, ErrSecondFactorsOff) {
		t.Fatalf("%v", err)
	}
}
