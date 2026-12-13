package auth

import (
	"context"
	"errors"
	"slices"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
)

func firstAccount(password string) FirstAccount {
	return FirstAccount{FullName: "Nasr Aldin", PreferredName: "Nasr", Email: "owner@example.com", Timezone: "Asia/Dubai", Password: password, Device: mac}
}

// The first-run cases of apps/server/src/routes/owner.test.ts, by name (service level: whether
// a caller needs the setup code is the API's decision, DIW-958, passed in as CodeRequired).
func TestFirstRun(t *testing.T) {
	for _, c := range []struct {
		name string
		run  func(*testing.T)
	}{
		{"creates the owner and signs in on the first device", testFirstRunCreatesTheOwnerAndSignsInOnTheFirstDevice},
		{"no sign-up after the owner exists", testFirstRunNoSignUpAfterTheOwnerExists},
		{"two concurrent creates: one 201, one 409", testFirstRunTwoConcurrentCreatesOne201One409},
		{"weak and breached passwords are refused with i18n keys", testFirstRunWeakAndBreachedPasswordsAreRefusedWithI18nKeys},
		{"a proxied first-owner request needs the setup code", testFirstRunAProxiedFirstOwnerRequestNeedsTheSetupCode},
		{"the setup code expires after 60 minutes", testFirstRunTheSetupCodeExpiresAfter60Minutes},
		{"creating the owner emits no new-device notification", testFirstRunCreatingTheOwnerEmitsNoNewDeviceNotification},
	} {
		t.Run(c.name, func(t *testing.T) { c.run(t) })
	}
}

// The device cases of apps/server/src/routes/devices.test.ts, by name (passkeys: DIW-957; the
// recent-sign-in rule is Decide with StepUp, tested above).
func TestDevices(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	for _, c := range []struct {
		name string
		run  func(*testing.T, *env)
	}{
		{"revoking a device closes its open event stream", testDevicesRevokingADeviceClosesItsOpenEventStream},
		{"revoking a device publishes device.updated", testDevicesRevokingADevicePublishesDeviceUpdated},
		{"revoking this device signs it out", testDevicesRevokingThisDeviceSignsItOut},
		{"confirm marks it seen", testDevicesConfirmMarksItSeen},
		{"confirming a revoked device leaves it as it is", testDevicesConfirmingARevokedDeviceLeavesItAsItIs},
		{"listDevices shows revokedAt", testDevicesListDevicesShowsRevokedAt},
		{"an unknown device is 404", testDevicesAnUnknownDeviceIs404},
	} {
		t.Run(c.name, func(t *testing.T) { c.run(t, e) })
	}
}

// People (plan DIW-956): "a second user can be invited and given a role; a removed member's
// sessions end", with the rules of ADR-0032.
func TestPeople(t *testing.T) {
	for _, c := range []struct {
		name string
		run  func(*testing.T)
	}{
		{"a second user can be invited, accepts with a password, and signs in with it", testPeopleASecondUserCanBeInvitedAcceptsWithAPasswordAndSignsInWithIt},
		{"an invitation works once and not after seven days", testPeopleAnInvitationWorksOnceAndNotAfterSevenDays},
		{"an Owner gives a role; an Admin manages people below Owner only; others manage no one", testPeopleAnOwnerGivesARoleAnAdminManagesPeopleBelowOwnerOnlyOthersMan},
		{"a removed member's sessions end and they cannot sign in", testPeopleARemovedMemberSSessionsEndAndTheyCannotSignIn},
		{"the last Owner can be neither removed nor lowered", testPeopleTheLastOwnerCanBeNeitherRemovedNorLowered},
		{"a removed person's device credential does not sign anyone in as that device", testPeopleARemovedPersonSDeviceCredentialDoesNotSignAnyoneInAsThatDevi},
	} {
		t.Run(c.name, func(t *testing.T) { c.run(t) })
	}
}

func TestInvitationCanBeRetriedAfterAJoinWriteFails(t *testing.T) {
	cases := []struct {
		name, addRefusal, removeRefusal string
	}{
		{"credentials",
			"ALTER TABLE user_credentials ADD CONSTRAINT refuse_join_write CHECK (false) NOT VALID",
			"ALTER TABLE user_credentials DROP CONSTRAINT refuse_join_write"},
		{"invitation",
			"ALTER TABLE invitations ADD CONSTRAINT refuse_join_write CHECK (false) NOT VALID",
			"ALTER TABLE invitations DROP CONSTRAINT refuse_join_write"},
		{"recovery codes",
			"ALTER TABLE recovery_codes ADD CONSTRAINT refuse_join_write CHECK (false) NOT VALID",
			"ALTER TABLE recovery_codes DROP CONSTRAINT refuse_join_write"},
		{"session",
			"ALTER TABLE sessions ADD CONSTRAINT refuse_join_write CHECK (false) NOT VALID",
			"ALTER TABLE sessions DROP CONSTRAINT refuse_join_write"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			ctx := t.Context()
			e := newEnv(t)
			owner := e.signUpOwner(t)
			invitation, err := e.svc.Invite(ctx, owner.Device.UserID, "invitee@example.com", RoleMember)
			if err != nil {
				t.Fatal(err)
			}
			acceptance := Acceptance{
				Token: invitation.Token, FullName: "Layla Haddad", PreferredName: "Layla",
				Password: "a distinct test passphrase", Device: mac,
			}
			checkAcceptanceRollback(t, e, acceptance, c.addRefusal, c.removeRefusal)

			signedIn, user, err := e.svc.AcceptInvitation(ctx, acceptance)
			if err != nil || signedIn == nil || user == nil {
				t.Fatalf("accept after PostgreSQL recovers: %v", err)
			}
			if user.Role != RoleMember || signedIn.Device.UserID != user.ID || !e.live(t, signedIn.Tokens.AccessToken) {
				t.Fatal("the retried invitation did not create the invited member's session")
			}
			if _, _, err := e.svc.AcceptInvitation(ctx, acceptance); !errors.Is(err, ErrInvitationUnusable) {
				t.Fatalf("the successful retry did not consume the invitation: %v", err)
			}
		})
	}
}

func checkAcceptanceRollback(t *testing.T, e *env, acceptance Acceptance, addRefusal, removeRefusal string) {
	t.Helper()
	ctx := t.Context()
	readRows := func() [5]int {
		t.Helper()
		return [5]int{
			e.count(t, "SELECT count(*) FROM users"),
			e.count(t, "SELECT count(*) FROM user_credentials"),
			e.count(t, "SELECT count(*) FROM devices"),
			e.count(t, "SELECT count(*) FROM sessions"),
			e.count(t, "SELECT count(*) FROM recovery_codes"),
		}
	}
	originalRows := readRows()
	if _, err := e.pool.Exec(ctx, addRefusal); err != nil {
		t.Fatal("could not set up the database refusal")
	}

	signedIn, user, err := e.svc.AcceptInvitation(ctx, acceptance)
	var refusal *pgconn.PgError
	if signedIn != nil || user != nil || !errors.As(err, &refusal) || refusal.ConstraintName != "refuse_join_write" {
		t.Fatalf("acceptance did not return the database refusal: %v", err)
	}
	if got := readRows(); got != originalRows {
		t.Errorf("failed acceptance changed users, credentials, devices, sessions or recovery codes: %v, want %v", got, originalRows)
	}
	if e.count(t, "SELECT count(*) FROM invitations WHERE accepted_at IS NULL AND accepted_by IS NULL") != 1 {
		t.Fatal("the failed acceptance consumed the invitation")
	}

	if _, err := e.pool.Exec(ctx, removeRefusal); err != nil {
		t.Fatal("could not remove the database refusal")
	}
}

// invite has an Owner or Admin invite an address with a role, and the invitee accept.
func invite(e *env, t *testing.T, actor, email, role string) *SignedIn {
	t.Helper()
	inv, err := e.svc.Invite(t.Context(), actor, email, role)
	if err != nil {
		t.Fatal(err)
	}
	in, _, err := e.svc.AcceptInvitation(t.Context(), Acceptance{Token: inv.Token, FullName: "Layla Haddad", PreferredName: "Layla", Password: "another long passphrase", Device: mac})
	if err != nil {
		t.Fatal(err)
	}
	return in
}

// userOf is the person a sign-in belongs to.
func userOf(_ *env, _ *testing.T, in *SignedIn) string { return in.Device.UserID }

// creates the owner and signs in on the first device
func testFirstRunCreatesTheOwnerAndSignsInOnTheFirstDevice(t *testing.T) {
	ctx := context.Background()
	e := newEnv(t)
	in := e.signUpOwner(t)
	var role string
	if err := e.pool.QueryRow(ctx, `SELECT u.role FROM users u JOIN owner o ON o.owner_id = u.id`).Scan(&role); err != nil || role != RoleOwner {
		t.Fatalf("the owner is not an Owner in users: %q %v", role, err)
	}
	if !in.IsNew || in.DeviceKey == "" || !e.live(t, in.Tokens.AccessToken) || in.Device.UserID != e.ownerID(t) {
		t.Fatalf("%+v", in.Device)
	}
}

// no sign-up after the owner exists
func testFirstRunNoSignUpAfterTheOwnerExists(t *testing.T) {
	ctx := context.Background()
	e := newEnv(t)
	e.signUpOwner(t)
	if _, err := e.svc.CreateFirstAccount(ctx, nil, firstAccount(ownerPassword)); !errors.Is(err, ErrAccountExists) {
		t.Fatalf("%v", err)
	}
}

// two concurrent creates: one 201, one 409
func testFirstRunTwoConcurrentCreatesOne201One409(t *testing.T) {
	e := newEnv(t)
	errs := make([]error, 2)
	var wg sync.WaitGroup
	for i := range errs {
		wg.Go(func() { _, errs[i] = e.svc.CreateFirstAccount(context.Background(), nil, firstAccount(ownerPassword)) })
	}
	wg.Wait()
	ok, exists := 0, 0
	for _, err := range errs {
		switch {
		case err == nil:
			ok++
		case errors.Is(err, ErrAccountExists):
			exists++
		default:
			t.Fatalf("unexpected: %v", err)
		}
	}
	if ok != 1 || exists != 1 {
		t.Fatalf("%v", errs)
	}
}

// weak and breached passwords are refused with i18n keys
func testFirstRunWeakAndBreachedPasswordsAreRefusedWithI18nKeys(t *testing.T) {
	ctx := context.Background()
	e := newEnv(t)
	for password, key := range map[string]string{"short": "validation.passwordTooShort", "q1w2e3r4t5y6": "validation.passwordBreached"} {
		var refused *PasswordRefused
		if _, err := e.svc.CreateFirstAccount(ctx, nil, firstAccount(password)); !errors.As(err, &refused) || refused.Message != key {
			t.Fatalf("%q: %v", password, err)
		}
	}
}

// a proxied first-owner request needs the setup code
func testFirstRunAProxiedFirstOwnerRequestNeedsTheSetupCode(t *testing.T) {
	ctx := context.Background()
	e := newEnv(t)
	var code string
	setup := NewSetupCode(e.clock.Now(), func(c string, _ time.Time) { code = c })
	in := firstAccount(ownerPassword)
	in.CodeRequired = true
	if _, err := e.svc.CreateFirstAccount(ctx, setup, in); !errors.Is(err, ErrSetupCodeRequired) {
		t.Fatalf("no code: %v", err)
	}
	in.SetupCode = "0000-0000-0000"
	if _, err := e.svc.CreateFirstAccount(ctx, setup, in); !errors.Is(err, ErrSetupCodeRequired) {
		t.Fatalf("wrong code: %v", err)
	}
	in.SetupCode = code
	if _, err := e.svc.CreateFirstAccount(ctx, setup, in); err != nil {
		t.Fatalf("right code: %v", err)
	}
	if setup.Active(e.clock.Now()) {
		t.Fatal("the code was not used up")
	}
}

// the setup code expires after 60 minutes
func testFirstRunTheSetupCodeExpiresAfter60Minutes(t *testing.T) {
	ctx := context.Background()
	e := newEnv(t)
	var code string
	setup := NewSetupCode(e.clock.Now(), func(c string, _ time.Time) { code = c })
	e.clock.Advance(SetupCodeTTL)
	in := firstAccount(ownerPassword)
	in.CodeRequired, in.SetupCode = true, code
	if _, err := e.svc.CreateFirstAccount(ctx, setup, in); !errors.Is(err, ErrSetupCodeRequired) {
		t.Fatalf("%v", err)
	}
}

// creating the owner emits no new-device notification
func testFirstRunCreatingTheOwnerEmitsNoNewDeviceNotification(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	if len(e.events.types()) != 0 {
		t.Fatalf("%v", e.events.types())
	}
}

// revoking a device closes its open event stream
func testDevicesRevokingADeviceClosesItsOpenEventStream(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	if _, err := e.svc.RevokeDevice(ctx, e.ownerID(t), in.Device.ID); err != nil || !e.streams.deviceClosed(in.Device.ID) {
		t.Fatalf("%v", err)
	}
}

// revoking a device publishes device.updated
func testDevicesRevokingADevicePublishesDeviceUpdated(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	e.events.reset()
	d, err := e.svc.RevokeDevice(ctx, e.ownerID(t), in.Device.ID)
	if err != nil || d.RevokedAt == nil || !slices.Equal(e.events.types(), []string{"device.updated"}) {
		t.Fatalf("%v %v", err, e.events.types())
	}
}

// revoking this device signs it out
func testDevicesRevokingThisDeviceSignsItOut(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	if _, err := e.svc.RevokeDevice(ctx, e.ownerID(t), in.Device.ID); err != nil || e.live(t, in.Tokens.AccessToken) {
		t.Fatalf("%v", err)
	}
}

// confirm marks it seen
func testDevicesConfirmMarksItSeen(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	e.events.reset()
	d, err := e.svc.ConfirmDevice(ctx, e.ownerID(t), in.Device.ID)
	if err != nil || d.ConfirmedAt == nil || !slices.Equal(e.events.types(), []string{"device.updated"}) {
		t.Fatalf("%v", err)
	}
}

// confirming a revoked device leaves it as it is
func testDevicesConfirmingARevokedDeviceLeavesItAsItIs(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	_, _ = e.svc.RevokeDevice(ctx, e.ownerID(t), in.Device.ID)
	d, err := e.svc.ConfirmDevice(ctx, e.ownerID(t), in.Device.ID)
	if err != nil || d.ConfirmedAt != nil {
		t.Fatalf("%v %+v", err, d)
	}
}

// listDevices shows revokedAt
func testDevicesListDevicesShowsRevokedAt(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	_, _ = e.svc.RevokeDevice(ctx, e.ownerID(t), in.Device.ID)
	list, err := e.svc.ListDevices(ctx, e.ownerID(t))
	if err != nil {
		t.Fatal(err)
	}
	i := slices.IndexFunc(list, func(d Device) bool { return d.ID == in.Device.ID })
	if i < 0 || list[i].RevokedAt == nil {
		t.Fatal("revokedAt missing")
	}
}

// an unknown device is 404
func testDevicesAnUnknownDeviceIs404(t *testing.T, e *env) {
	ctx := context.Background()
	if _, err := e.svc.RevokeDevice(ctx, e.ownerID(t), newID()); !errors.Is(err, ErrNotFound) {
		t.Fatalf("%v", err)
	}
	if _, err := e.svc.ConfirmDevice(ctx, e.ownerID(t), newID()); !errors.Is(err, ErrNotFound) {
		t.Fatalf("%v", err)
	}
}

// a second user can be invited, accepts with a password, and signs in with it
func testPeopleASecondUserCanBeInvitedAcceptsWithAPasswordAndSignsInWithIt(t *testing.T) {
	ctx := context.Background()
	e := newEnv(t)
	e.signUpOwner(t)
	layla := invite(e, t, e.ownerID(t), "layla@example.com", RoleMember)
	if !e.live(t, layla.Tokens.AccessToken) {
		t.Fatal("not signed in on accepting")
	}
	again, err := e.svc.SignInWithPassword(ctx, PasswordSignIn{Email: "LAYLA@example.com", Password: "another long passphrase", Device: mac})
	if err != nil || again.Device.UserID != userOf(e, t, layla) {
		t.Fatalf("%v", err)
	}
	if _, err := e.svc.SignInWithPassword(ctx, PasswordSignIn{Email: "layla@example.com", Password: ownerPassword, Device: mac}); !errors.Is(err, ErrSignInFailed) {
		t.Fatalf("the owner's password signed Layla in: %v", err)
	}
}

// an invitation works once and not after seven days
func testPeopleAnInvitationWorksOnceAndNotAfterSevenDays(t *testing.T) {
	ctx := context.Background()
	e := newEnv(t)
	e.signUpOwner(t)
	inv, _ := e.svc.Invite(ctx, e.ownerID(t), "a@example.com", RoleViewer)
	acc := Acceptance{Token: inv.Token, FullName: "A", PreferredName: "A", Password: "another long passphrase", Device: mac}
	if _, _, err := e.svc.AcceptInvitation(ctx, acc); err != nil {
		t.Fatal(err)
	}
	if _, _, err := e.svc.AcceptInvitation(ctx, acc); !errors.Is(err, ErrInvitationUnusable) {
		t.Fatalf("second use: %v", err)
	}
	late, _ := e.svc.Invite(ctx, e.ownerID(t), "b@example.com", RoleViewer)
	e.clock.Advance(InvitationTTL)
	if _, _, err := e.svc.AcceptInvitation(ctx, Acceptance{Token: late.Token, FullName: "B", PreferredName: "B", Password: "another long passphrase", Device: mac}); !errors.Is(err, ErrInvitationUnusable) {
		t.Fatalf("expired: %v", err)
	}
}

// an Owner gives a role; an Admin manages people below Owner only; others manage no one
func testPeopleAnOwnerGivesARoleAnAdminManagesPeopleBelowOwnerOnlyOthersMan(t *testing.T) {
	ctx := context.Background()
	e := newEnv(t)
	e.signUpOwner(t)
	owner := e.ownerID(t)
	admin := userOf(e, t, invite(e, t, owner, "admin@example.com", RoleAdmin))
	member := userOf(e, t, invite(e, t, owner, "member@example.com", RoleMember))
	if u, err := e.svc.ChangeRole(ctx, owner, member, RoleViewer); err != nil || u.Role != RoleViewer {
		t.Fatalf("owner changes a role: %v", err)
	}
	if _, err := e.svc.ChangeRole(ctx, admin, member, RoleMember); err != nil {
		t.Fatalf("admin changes a member: %v", err)
	}
	for name, try := range map[string]func() error{
		"an Admin makes an Owner":  func() error { _, err := e.svc.ChangeRole(ctx, admin, member, RoleOwner); return err },
		"an Admin lowers an Owner": func() error { _, err := e.svc.ChangeRole(ctx, admin, owner, RoleMember); return err },
		"an Admin invites an Owner": func() error {
			_, err := e.svc.Invite(ctx, admin, "o@example.com", RoleOwner)
			return err
		},
		"a Member invites": func() error { _, err := e.svc.Invite(ctx, member, "x@example.com", RoleViewer); return err },
	} {
		if err := try(); !errors.Is(err, ErrForbidden) {
			t.Fatalf("%s: %v", name, err)
		}
	}
}

// a removed member's sessions end and they cannot sign in
func testPeopleARemovedMemberSSessionsEndAndTheyCannotSignIn(t *testing.T) {
	ctx := context.Background()
	e := newEnv(t)
	e.signUpOwner(t)
	layla := invite(e, t, e.ownerID(t), "layla@example.com", RoleMember)
	if err := e.svc.RemoveUser(ctx, e.ownerID(t), userOf(e, t, layla)); err != nil {
		t.Fatal(err)
	}
	if e.live(t, layla.Tokens.AccessToken) || !e.streams.deviceClosed(layla.Device.ID) {
		t.Fatal("the removed member's session is live or its stream open")
	}
	if p, _ := e.svc.Refresh(ctx, layla.Tokens.RefreshToken, credentialOf(layla)); p != nil {
		t.Fatal("the removed member refreshed")
	}
	if _, err := e.svc.SignInWithPassword(ctx, PasswordSignIn{Email: "layla@example.com", Password: "another long passphrase", Device: mac}); !errors.Is(err, ErrSignInFailed) {
		t.Fatalf("the removed member signed in: %v", err)
	}
}

// the last Owner can be neither removed nor lowered
func testPeopleTheLastOwnerCanBeNeitherRemovedNorLowered(t *testing.T) {
	ctx := context.Background()
	e := newEnv(t)
	e.signUpOwner(t)
	owner := e.ownerID(t)
	if err := e.svc.RemoveUser(ctx, owner, owner); !errors.Is(err, ErrLastOwner) {
		t.Fatalf("remove: %v", err)
	}
	if _, err := e.svc.ChangeRole(ctx, owner, owner, RoleAdmin); !errors.Is(err, ErrLastOwner) {
		t.Fatalf("lower: %v", err)
	}
}

// a removed person's device credential does not sign anyone in as that device
func testPeopleARemovedPersonSDeviceCredentialDoesNotSignAnyoneInAsThatDevi(t *testing.T) {
	ctx := context.Background()
	e := newEnv(t)
	e.signUpOwner(t)
	layla := invite(e, t, e.ownerID(t), "layla@example.com", RoleMember)
	cred := credentialOf(layla)
	in, err := e.svc.SignInWithPassword(ctx, PasswordSignIn{Password: ownerPassword, Device: mac, Credential: &cred})
	if err != nil || !in.IsNew || in.Device.ID == layla.Device.ID {
		t.Fatalf("the owner signed in as Layla's device: %v", err)
	}
}
