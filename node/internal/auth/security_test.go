package auth

import (
	"context"
	"errors"
	"slices"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
)

// The four findings of the security review of DIW-956, each as refusal tests.

// owners makes the first account (A) and a second Owner (B) invited by A.
func owners(t *testing.T) (e *env, a, b string, bIn *SignedIn) {
	t.Helper()
	e = newEnv(t)
	e.signUpOwner(t)
	a = e.ownerID(t)
	bIn = invite(e, t, a, "b@example.com", RoleOwner)
	return e, a, bIn.Device.UserID, bIn
}

// 1. A removed person cannot sign in, the first account included.
func TestARemovedPersonCannotSignIn(t *testing.T) {
	for _, c := range []struct {
		name string
		run  func(*testing.T)
	}{
		{"a removed first account is refused with no address and with its address", removedFirstAccountRefused},
		{"CompleteSignIn refuses a removed person", completeSignInRefusesRemoved},
		{"Issue refuses a removed person's device", issueRefusesRemovedDevice},
	} {
		t.Run(c.name, c.run)
	}
}

func removedFirstAccountRefused(t *testing.T) {
	e, a, b, _ := owners(t)
	if err := e.svc.RemoveUser(t.Context(), b, a); err != nil {
		t.Fatal(err)
	}
	for _, email := range []string{"", "owner@example.com"} {
		if _, err := e.svc.SignInWithPassword(t.Context(), PasswordSignIn{Email: email, Password: ownerPassword, Device: mac}); !errors.Is(err, ErrSignInFailed) {
			t.Fatalf("email %q: the removed first account signed in: %v", email, err)
		}
	}
	if e.live(t, e.first.Tokens.AccessToken) {
		t.Fatal("the removed first account's session is live")
	}
}

func completeSignInRefusesRemoved(t *testing.T) {
	e, a, b, _ := owners(t)
	if err := e.svc.RemoveUser(t.Context(), b, a); err != nil {
		t.Fatal(err)
	}
	tx, err := e.pool.Begin(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(t.Context()) }()
	if _, err := e.svc.CompleteSignIn(t.Context(), tx, SignInInput{UserID: a, Device: mac}); !errors.Is(err, ErrSignInFailed) {
		t.Fatalf("CompleteSignIn for a removed person: %v", err)
	}
}

func issueRefusesRemovedDevice(t *testing.T) {
	e, a, b, _ := owners(t)
	// Remove the person without revoking the device row (another path could leave it live).
	if _, err := e.pool.Exec(t.Context(), `UPDATE users SET removed_at = now() WHERE id = $1`, a); err != nil {
		t.Fatal(err)
	}
	_ = b
	if _, _, _, err := e.svc.Sessions.Issue(t.Context(), e.first.Device.ID, "macos", nil); !errors.Is(err, ErrDeviceUnusable) {
		t.Fatalf("Issue for a removed person's device: %v", err)
	}
}

// 2. A sign-in and a removal at the same time: whichever runs second sees the other.
func TestSignInAndRemovalAtTheSameTime(t *testing.T) {
	t.Run("a removal waits for a sign-in in progress, then ends what it made", removalWaitsForSignIn)
	t.Run("a sign-in waits for a removal in progress, then is refused", signInWaitsForRemoval)
}

func removalWaitsForSignIn(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	owner := e.ownerID(t)
	layla := invite(e, t, owner, "layla@example.com", RoleMember).Device.UserID
	ctx := context.Background()
	tx, err := e.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	in, err := e.svc.CompleteSignIn(ctx, tx, SignInInput{UserID: layla, Device: mac})
	if err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() { done <- e.svc.RemoveUser(context.Background(), owner, layla) }()
	select {
	case err := <-done:
		t.Fatalf("the removal did not wait for the sign-in: %v", err)
	case <-time.After(300 * time.Millisecond):
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	if e.live(t, in.Tokens.AccessToken) {
		t.Fatal("the session made during the removal survived it")
	}
}

func signInWaitsForRemoval(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	layla := invite(e, t, e.ownerID(t), "layla@example.com", RoleMember).Device.UserID
	ctx := context.Background()
	removal, err := e.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := removal.Exec(ctx, `UPDATE users SET removed_at = now() WHERE id = $1`, layla); err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() {
		tx, err := e.pool.Begin(context.Background())
		if err != nil {
			done <- err
			return
		}
		defer func() { _ = tx.Rollback(context.Background()) }()
		_, err = e.svc.CompleteSignIn(context.Background(), tx, SignInInput{UserID: layla, Device: mac})
		done <- err
	}()
	select {
	case err := <-done:
		t.Fatalf("the sign-in did not wait for the removal: %v", err)
	case <-time.After(300 * time.Millisecond):
	}
	if err := removal.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	if err := <-done; !errors.Is(err, ErrSignInFailed) {
		t.Fatalf("a sign-in during a removal: %v", err)
	}
}

// 3. Devices are acted on by their person, or by someone who manages them (ADR-0032).

// people is an installation with an Owner (the first account), an Admin and a Member.
type people struct {
	e                    *env
	owner, admin, member string
	adminIn, memberIn    *SignedIn
}

func newPeople(t *testing.T) *people {
	t.Helper()
	e := newEnv(t)
	e.signUpOwner(t)
	p := &people{e: e, owner: e.ownerID(t)}
	p.adminIn = invite(e, t, p.owner, "admin@example.com", RoleAdmin)
	p.memberIn = invite(e, t, p.owner, "member@example.com", RoleMember)
	p.admin, p.member = p.adminIn.Device.UserID, p.memberIn.Device.UserID
	return p
}

func TestDeviceAuthorisation(t *testing.T) {
	for _, c := range []struct {
		name string
		run  func(*testing.T, *people)
	}{
		{"a Member revokes the Owner's device is refused", memberRevokesOwnersDevice},
		{"a Member confirms the Owner's device is refused", memberConfirmsOwnersDevice},
		{"an Admin revokes the Owner's device is refused", adminRevokesOwnersDevice},
		{"an Admin confirms a Member's device is refused", adminConfirmsMembersDevice},
		{"a Member revokes another Member's device is refused", memberRevokesOthersDevice},
		{"a Member lists only their own devices; an Owner and an Admin list all", listsByRole},
		{"an Admin revokes a Member's device; a person revokes and confirms their own", allowedDeviceActions},
		{"a removed person acts on no device", removedPersonActsOnNoDevice},
	} {
		t.Run(c.name, func(t *testing.T) { c.run(t, newPeople(t)) })
	}
}

func refused(t *testing.T, err error) {
	t.Helper()
	if !errors.Is(err, ErrForbidden) {
		t.Fatalf("not refused: %v", err)
	}
}

func memberRevokesOwnersDevice(t *testing.T, p *people) {
	_, err := p.e.svc.RevokeDevice(t.Context(), p.member, p.e.first.Device.ID)
	refused(t, err)
}

func memberConfirmsOwnersDevice(t *testing.T, p *people) {
	_, err := p.e.svc.ConfirmDevice(t.Context(), p.member, p.e.first.Device.ID)
	refused(t, err)
}

func adminRevokesOwnersDevice(t *testing.T, p *people) {
	_, err := p.e.svc.RevokeDevice(t.Context(), p.admin, p.e.first.Device.ID)
	refused(t, err)
}

func adminConfirmsMembersDevice(t *testing.T, p *people) {
	_, err := p.e.svc.ConfirmDevice(t.Context(), p.admin, p.memberIn.Device.ID)
	refused(t, err)
}

func memberRevokesOthersDevice(t *testing.T, p *people) {
	other := invite(p.e, t, p.owner, "other@example.com", RoleMember)
	_, err := p.e.svc.RevokeDevice(t.Context(), p.member, other.Device.ID)
	refused(t, err)
}

func has(list []Device, id string) bool {
	return slices.ContainsFunc(list, func(d Device) bool { return d.ID == id })
}

func listsByRole(t *testing.T, p *people) {
	mine, err := p.e.svc.ListDevices(t.Context(), p.member)
	if err != nil || len(mine) != 1 || mine[0].ID != p.memberIn.Device.ID {
		t.Fatalf("member sees %v (%v)", mine, err)
	}
	for _, who := range []string{p.owner, p.admin} {
		all, err := p.e.svc.ListDevices(t.Context(), who)
		if err != nil || !has(all, p.memberIn.Device.ID) || !has(all, p.e.first.Device.ID) {
			t.Fatalf("%s sees %d devices (%v)", who, len(all), err)
		}
	}
}

func allowedDeviceActions(t *testing.T, p *people) {
	ctx := t.Context()
	if _, err := p.e.svc.ConfirmDevice(ctx, p.member, p.memberIn.Device.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := p.e.svc.RevokeDevice(ctx, p.admin, p.memberIn.Device.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := p.e.svc.RevokeDevice(ctx, p.admin, p.adminIn.Device.ID); err != nil {
		t.Fatal(err)
	}
}

func removedPersonActsOnNoDevice(t *testing.T, p *people) {
	ctx := t.Context()
	if err := p.e.svc.RemoveUser(ctx, p.owner, p.member); err != nil {
		t.Fatal(err)
	}
	_, err := p.e.svc.ListDevices(ctx, p.member)
	refused(t, err)
	_, err = p.e.svc.RevokeDevice(ctx, p.member, p.memberIn.Device.ID)
	refused(t, err)
}

// 4. An invitation carries its inviter's authority as it stands when it is accepted.
func TestInvitationAuthorityIsCurrent(t *testing.T) {
	for _, c := range []struct {
		name string
		run  func(*testing.T)
	}{
		{"an Admin's open invitations are revoked when they are lowered to Member", loweredAdminsInvitationsRevoked},
		{"an Owner's invitation to Owner is revoked when they are lowered to Admin; one to Member stays", loweredOwnersOwnerInvitationRevoked},
		{"a removed person's open invitations are revoked", removedPersonsInvitationsRevoked},
		{"an inviter whose authority changed another way is checked again on accept", inviterCheckedOnAccept},
	} {
		t.Run(c.name, c.run)
	}
}

func accept(t *testing.T, e *env, token string) error {
	t.Helper()
	_, _, err := e.svc.AcceptInvitation(t.Context(), Acceptance{Token: token, FullName: "N", PreferredName: "N", Password: "another long passphrase", Device: mac})
	return err
}

func unusable(t *testing.T, err error) {
	t.Helper()
	if !errors.Is(err, ErrInvitationUnusable) {
		t.Fatalf("the invitation was usable: %v", err)
	}
}

func loweredAdminsInvitationsRevoked(t *testing.T) {
	p := newPeople(t)
	inv, err := p.e.svc.Invite(t.Context(), p.admin, "new@example.com", RoleMember)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := p.e.svc.ChangeRole(t.Context(), p.owner, p.admin, RoleMember); err != nil {
		t.Fatal(err)
	}
	unusable(t, accept(t, p.e, inv.Token))
}

func loweredOwnersOwnerInvitationRevoked(t *testing.T) {
	e, a, b, _ := owners(t)
	toOwner, _ := e.svc.Invite(t.Context(), b, "o@example.com", RoleOwner)
	toMember, _ := e.svc.Invite(t.Context(), b, "m@example.com", RoleMember)
	if _, err := e.svc.ChangeRole(t.Context(), a, b, RoleAdmin); err != nil {
		t.Fatal(err)
	}
	unusable(t, accept(t, e, toOwner.Token))
	if err := accept(t, e, toMember.Token); err != nil {
		t.Fatalf("to Member: %v", err)
	}
}

func removedPersonsInvitationsRevoked(t *testing.T) {
	p := newPeople(t)
	inv, _ := p.e.svc.Invite(t.Context(), p.admin, "new@example.com", RoleViewer)
	if err := p.e.svc.RemoveUser(t.Context(), p.owner, p.admin); err != nil {
		t.Fatal(err)
	}
	unusable(t, accept(t, p.e, inv.Token))
}

func inviterCheckedOnAccept(t *testing.T) {
	p := newPeople(t)
	inv, _ := p.e.svc.Invite(t.Context(), p.admin, "new@example.com", RoleMember)
	// Lowered without ChangeRole (another path): the invitation is still open, and refused.
	if _, err := p.e.pool.Exec(t.Context(), `UPDATE users SET role = 'viewer' WHERE id = $1`, p.admin); err != nil {
		t.Fatal(err)
	}
	unusable(t, accept(t, p.e, inv.Token))
}

func TestDemotionRollsBackWhenInvitationRevocationFails(t *testing.T) {
	p := newPeople(t)
	ctx := t.Context()
	inv, err := p.e.svc.Invite(ctx, p.admin, "new@example.com", RoleMember)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := p.e.pool.Exec(ctx, `ALTER TABLE invitations ADD CONSTRAINT refuse_revocation CHECK (revoked_at IS NULL) NOT VALID`); err != nil {
		t.Fatal(err)
	}
	_, err = p.e.svc.ChangeRole(ctx, p.owner, p.admin, RoleMember)
	var refusal *pgconn.PgError
	if !errors.As(err, &refusal) || refusal.ConstraintName != "refuse_revocation" {
		t.Fatalf("the database did not refuse revocation: %v", err)
	}
	if err := accept(t, p.e, inv.Token); err != nil {
		t.Fatalf("the failed change deprived the Admin's existing invitation of authority: %v", err)
	}
}

func TestRemovalRollsBackWhenSessionRevocationFails(t *testing.T) {
	p := newPeople(t)
	ctx := t.Context()
	inv, err := p.e.svc.Invite(ctx, p.admin, "new@example.com", RoleMember)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := p.e.pool.Exec(ctx, `ALTER TABLE sessions ADD CONSTRAINT refuse_session_revocation CHECK (revoked_at IS NULL) NOT VALID`); err != nil {
		t.Fatal(err)
	}
	var refusal *pgconn.PgError
	if err := p.e.svc.RemoveUser(ctx, p.owner, p.admin); !errors.As(err, &refusal) || refusal.ConstraintName != "refuse_session_revocation" {
		t.Fatalf("the database did not refuse session revocation: %v", err)
	}
	if !p.e.live(t, p.adminIn.Tokens.AccessToken) || p.e.streams.deviceClosed(p.adminIn.Device.ID) {
		t.Fatal("the rolled-back removal ended the Admin's session or stream")
	}
	devices, err := p.e.svc.ListDevices(ctx, p.admin)
	if err != nil || !slices.ContainsFunc(devices, func(d Device) bool {
		return d.ID == p.adminIn.Device.ID && d.RevokedAt == nil
	}) {
		t.Fatalf("the rolled-back removal did not retain the Admin's device: %v", err)
	}
	if _, err := p.e.pool.Exec(ctx, `ALTER TABLE sessions DROP CONSTRAINT refuse_session_revocation`); err != nil {
		t.Fatal(err)
	}
	if err := p.e.svc.RemoveUser(ctx, p.owner, p.admin); err != nil {
		t.Fatal(err)
	}
	if p.e.live(t, p.adminIn.Tokens.AccessToken) || !p.e.streams.deviceClosed(p.adminIn.Device.ID) {
		t.Fatal("the committed removal did not end the Admin's session and stream")
	}
	unusable(t, accept(t, p.e, inv.Token))
}
