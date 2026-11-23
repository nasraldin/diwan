package auth

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// The roles of ADR-0032.
const (
	RoleOwner  = "owner"
	RoleAdmin  = "admin"
	RoleMember = "member"
	RoleViewer = "viewer"
)

// InvitationTTL is how long an invitation can be accepted (new in the Go node).
const InvitationTTL = 7 * 24 * time.Hour

// Errors of the people operations.
var (
	// ErrAccountExists: the first account exists already (the TypeScript server's owner_exists).
	ErrAccountExists = errors.New("auth: the first account exists already")
	// ErrSetupCodeRequired: the first account needs the setup code from this caller.
	ErrSetupCodeRequired = errors.New("auth: the setup code is required")
	// ErrForbidden: the caller's role may not do this (ADR-0032).
	ErrForbidden = errors.New("auth: the caller's role may not do this")
	// ErrNotFound: no such person or invitation.
	ErrNotFound = errors.New("auth: not found")
	// ErrInvitationUnusable: the invitation is unknown, used, revoked or expired.
	ErrInvitationUnusable = errors.New("auth: the invitation cannot be used")
	// ErrLastOwner: the installation would be left without an Owner (ADR-0032).
	ErrLastOwner = errors.New("auth: an installation keeps at least one Owner")
	// ErrAddressTaken: an account or an open invitation has this address already.
	ErrAddressTaken = errors.New("auth: the address has an account or an open invitation")
)

// PasswordRefused is a password CheckPassword refused; Message is the stable validation key
// the interface maps to English and Arabic (packages/contracts ValidationMessage).
type PasswordRefused struct {
	Check   PasswordCheck
	Message string
}

func (e *PasswordRefused) Error() string { return "auth: password refused: " + string(e.Check) }

var passwordMessage = map[PasswordCheck]string{
	PasswordTooShort: "validation.passwordTooShort",
	PasswordTooLong:  "validation.passwordTooLong",
	PasswordBreached: "validation.passwordBreached",
}

func checkNewPassword(password string) error {
	if c := CheckPassword(password); c != PasswordOK {
		return &PasswordRefused{Check: c, Message: passwordMessage[c]}
	}
	return nil
}

// FirstAccount is the first person: the Owner (docs/14 first run).
type FirstAccount struct {
	FullName, PreferredName, Email, Timezone string
	Password                                 string
	// SetupCode is what the caller typed; CodeRequired says whether this caller must give it
	// (the API decides from where the request comes, as apps/server/src/routes/owner.ts does).
	SetupCode    string
	CodeRequired bool
	Device       DeviceInfo
	Credential   *DeviceCredential
}

// CreateFirstAccount makes the Owner and signs in their first device. In order: the account
// exists already (ErrAccountExists), then the setup code (ErrSetupCodeRequired), then the
// password (*PasswordRefused). Two at once: one wins, the other gets ErrAccountExists. With
// SecondFactors it also makes the account's ten recovery codes (SignedIn.RecoveryCodes).
func (s *Service) CreateFirstAccount(ctx context.Context, setup *SetupCode, in FirstAccount) (*SignedIn, error) {
	var exists bool
	if err := s.DB.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM owner)`).Scan(&exists); err != nil {
		return nil, err
	}
	if exists {
		return nil, ErrAccountExists
	}
	if in.CodeRequired && (setup == nil || !setup.Matches(in.SetupCode, s.now())) {
		return nil, ErrSetupCodeRequired
	}
	if err := checkNewPassword(in.Password); err != nil {
		return nil, err
	}
	hash := HashPassword(in.Password)
	signedIn, err := inTx(ctx, s.DB, nil, func(tx Executor) (*SignedIn, error) {
		id := newID()
		at := s.now()
		// The singleton row: a concurrent second create fails here and rolls back whole.
		if _, err := tx.Exec(ctx, `INSERT INTO owner (owner_id, full_name, preferred_name, email, timezone, working_hours,
			update_preference, password_hash, created_at) VALUES ($1, $2, $3, $4, $5, $6, 'balanced', $7, $8)`,
			id, in.FullName, in.PreferredName, in.Email, in.Timezone, defaultWorkingHours, hash, at); err != nil {
			return nil, err
		}
		if _, err := tx.Exec(ctx, `INSERT INTO users (id, full_name, preferred_name, email, role, created_at)
			VALUES ($1, $2, $3, $4, 'owner', $5)`, id, in.FullName, in.PreferredName, in.Email, at); err != nil {
			return nil, err
		}
		return s.signInNewAccount(ctx, tx, SignInInput{UserID: id, Device: in.Device, Credential: in.Credential, FirstAccount: true})
	})
	if isSingleton(err) {
		return nil, ErrAccountExists
	}
	if err != nil {
		return nil, err
	}
	signedIn.AfterCommit()
	// The account exists now, so no code is asked for again; using it up says so explicitly.
	if in.CodeRequired && setup != nil {
		setup.Consume(in.SetupCode, s.now())
	}
	return signedIn, nil
}

// Sunday to Thursday, 09:00–18:00 (ISO weekdays: 7 is Sunday), as the TypeScript server sets.
const defaultWorkingHours = `{"days":[7,1,2,3,4],"start":"09:00","end":"18:00"}`

// isSingleton is the owner table refusing a second row (its key or its id = 1 check).
func isSingleton(err error) bool {
	var pg *pgconn.PgError
	if !errors.As(err, &pg) {
		return false
	}
	return (pg.Code == "23505" && pg.ConstraintName == "owner_pkey") || (pg.Code == "23514" && pg.ConstraintName == "owner_single_row")
}

// User is a person (docs/platform/collaboration-and-authority.md).
type User struct {
	ID, FullName, PreferredName, Email, Role string
	CreatedAt                                time.Time
	RemovedAt                                *time.Time
}

func userByID(ctx context.Context, x Executor, id string, lock bool) (*User, error) {
	var u User
	err := x.QueryRow(ctx, `SELECT id::text, full_name, preferred_name, email, role, created_at, removed_at FROM users WHERE id = $1`+forUpdate(lock, ""), id).
		Scan(&u.ID, &u.FullName, &u.PreferredName, &u.Email, &u.Role, &u.CreatedAt, &u.RemovedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return &u, err
}

// mayManage is ADR-0032: an Owner manages everyone; an Admin manages people below Owner and
// cannot grant Owner; nobody else manages people. A removed actor manages no one.
func mayManage(actor *User, targetRole, newRole string) bool {
	if actor == nil || actor.RemovedAt != nil {
		return false
	}
	switch actor.Role {
	case RoleOwner:
		return true
	case RoleAdmin:
		return targetRole != RoleOwner && newRole != RoleOwner
	}
	return false
}

// Invitation is what the inviter gets: the token is shown once and only its hash is kept.
type Invitation struct {
	ID, Email, Role string
	Token           string
	ExpiresAt       time.Time
}

// Invite makes an invitation for an address with a role, by an Owner or Admin.
func (s *Service) Invite(ctx context.Context, actorID, email, role string) (*Invitation, error) {
	return inTx(ctx, s.DB, nil, func(tx Executor) (*Invitation, error) {
		actor, err := userByID(ctx, tx, actorID, false)
		if err != nil {
			return nil, err
		}
		if !mayManage(actor, "", role) {
			return nil, ErrForbidden
		}
		var taken bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM users WHERE lower(email) = lower($1))`, email).Scan(&taken); err != nil {
			return nil, err
		}
		if taken {
			return nil, ErrAddressTaken
		}
		inv := &Invitation{ID: newID(), Email: email, Role: role, Token: NewToken(InvitationToken), ExpiresAt: s.now().Add(InvitationTTL)}
		_, err = tx.Exec(ctx, `INSERT INTO invitations (id, email, role, invited_by, token_hash, created_at, expires_at)
			VALUES ($1, $2, $3, $4, $5, $6, $7)`, inv.ID, email, role, actorID, HashToken(inv.Token), s.now(), inv.ExpiresAt)
		if uniqueViolation(err) {
			return nil, ErrAddressTaken
		}
		return inv, wrap("invite", err)
	})
}

// Acceptance is an invited person joining.
type Acceptance struct {
	Token, FullName, PreferredName, Password string
	Device                                   DeviceInfo
}

// AcceptInvitation makes the invited person's account with the invitation's role and password,
// uses the invitation up, and signs their device in.
func (s *Service) AcceptInvitation(ctx context.Context, in Acceptance) (*SignedIn, *User, error) {
	if err := checkNewPassword(in.Password); err != nil {
		return nil, nil, err
	}
	hash := HashPassword(in.Password)
	type joined struct {
		signedIn *SignedIn
		user     *User
	}
	out, err := inTx(ctx, s.DB, nil, func(tx Executor) (joined, error) {
		invitationID, email, role, err := s.openInvitation(ctx, tx, in.Token)
		if err != nil {
			return joined{}, err
		}
		u := &User{ID: newID(), FullName: in.FullName, PreferredName: in.PreferredName, Email: email, Role: role, CreatedAt: s.now()}
		if err := s.join(ctx, tx, u, hash, invitationID); err != nil {
			return joined{}, err
		}
		signedIn, err := s.signInNewAccount(ctx, tx, SignInInput{UserID: u.ID, Device: in.Device})
		return joined{signedIn, u}, err
	})
	if err != nil {
		return nil, nil, err
	}
	out.signedIn.AfterCommit()
	return out.signedIn, out.user, nil
}

// openInvitation locks the invitation a token names; one used, revoked or expired is unusable.
func (s *Service) openInvitation(ctx context.Context, tx Executor, token string) (id, email, role string, err error) {
	var expires time.Time
	var inviterID string
	err = tx.QueryRow(ctx, `SELECT id::text, email, role, expires_at, invited_by::text FROM invitations
		WHERE token_hash = $1 AND accepted_at IS NULL AND revoked_at IS NULL FOR UPDATE`, HashToken(token)).Scan(&id, &email, &role, &expires, &inviterID)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && !s.now().Before(expires)) {
		return "", "", "", ErrInvitationUnusable
	}
	if err != nil {
		return "", "", "", err
	}
	// The inviter's authority is judged as it stands now, not when they invited: removed, or
	// lowered below what the role needs, and the invitation cannot be used.
	inviter, err := userByID(ctx, tx, inviterID, false)
	if err != nil {
		return "", "", "", err
	}
	if !mayManage(inviter, "", role) {
		return "", "", "", ErrInvitationUnusable
	}
	return id, email, role, nil
}

// revokeInvitationsBeyond revokes the open invitations a person made that their role no longer
// allows: all of them for a role that manages no one (or a removed person, newRole ""), the
// Owner ones for an Admin.
func (s *Service) revokeInvitationsBeyond(ctx context.Context, tx Executor, userID, newRole string) error {
	var err error
	switch newRole {
	case RoleOwner:
		return nil
	case RoleAdmin:
		_, err = tx.Exec(ctx, `UPDATE invitations SET revoked_at = $2
			WHERE invited_by = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND role = 'owner'`, userID, s.now())
	default:
		_, err = tx.Exec(ctx, `UPDATE invitations SET revoked_at = $2
			WHERE invited_by = $1 AND accepted_at IS NULL AND revoked_at IS NULL`, userID, s.now())
	}
	return err
}

// join makes the person's account and credentials and uses the invitation up.
func (s *Service) join(ctx context.Context, tx Executor, u *User, passwordHash, invitationID string) error {
	_, err := tx.Exec(ctx, `INSERT INTO users (id, full_name, preferred_name, email, role, created_at) VALUES ($1, $2, $3, $4, $5, $6)`,
		u.ID, u.FullName, u.PreferredName, u.Email, u.Role, u.CreatedAt)
	if uniqueViolation(err) {
		return ErrAddressTaken
	}
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `INSERT INTO user_credentials (user_id, password_hash) VALUES ($1, $2)`, u.ID, passwordHash); err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `UPDATE invitations SET accepted_at = $2, accepted_by = $3 WHERE id = $1`, invitationID, s.now(), u.ID)
	return err
}

// ChangeRole gives a person another role, as ADR-0032 allows the actor; the last Owner cannot
// be lowered (the database refuses it too).
func (s *Service) ChangeRole(ctx context.Context, actorID, userID, role string) (*User, error) {
	return inTx(ctx, s.DB, nil, func(tx Executor) (*User, error) {
		actor, target, err := actorAndTarget(ctx, tx, actorID, userID)
		if err != nil {
			return nil, err
		}
		if !mayManage(actor, target.Role, role) {
			return nil, ErrForbidden
		}
		_, err = tx.Exec(ctx, `UPDATE users SET role = $2 WHERE id = $1`, userID, role)
		if lastOwner(err) {
			return nil, ErrLastOwner
		}
		if err != nil {
			return nil, err
		}
		if err := s.revokeInvitationsBeyond(ctx, tx, userID, role); err != nil {
			return nil, err
		}
		target.Role = role
		return target, nil
	})
}

// RemoveUser removes a person: their removed_at is set, and every device of theirs is revoked
// and every session ended, in one transaction; their streams close once it commits. The last
// Owner cannot be removed.
func (s *Service) RemoveUser(ctx context.Context, actorID, userID string) error {
	deviceIDs, err := inTx(ctx, s.DB, nil, func(tx Executor) ([]string, error) {
		// The credentials row before the person, as a sign-in locks them: removal changes both.
		if _, err := lockCredentials(ctx, tx, userID); err != nil {
			return nil, err
		}
		actor, target, err := actorAndTarget(ctx, tx, actorID, userID)
		if err != nil {
			return nil, err
		}
		if !mayManage(actor, target.Role, target.Role) {
			return nil, ErrForbidden
		}
		if target.RemovedAt != nil {
			return nil, nil
		}
		if err := keepsAnOwner(ctx, tx, target); err != nil {
			return nil, err
		}
		return s.removeAndRevoke(ctx, tx, userID)
	})
	if err != nil {
		return err
	}
	for _, id := range deviceIDs {
		s.Sessions.closer(nil, id)()
	}
	return nil
}

// keepsAnOwner refuses to remove the last Owner. The database requires an Owner while anyone
// remains; ADR-0032 also forbids it when the Owner is the only person left.
func keepsAnOwner(ctx context.Context, tx Executor, target *User) error {
	if target.Role != RoleOwner {
		return nil
	}
	var others int
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM users WHERE role = 'owner' AND removed_at IS NULL AND id <> $1`, target.ID).Scan(&others); err != nil {
		return err
	}
	if others == 0 {
		return ErrLastOwner
	}
	return nil
}

// removeAndRevoke marks the person removed, then revokes every device and session of theirs;
// it returns the devices revoked, whose streams close once the transaction commits.
func (s *Service) removeAndRevoke(ctx context.Context, tx Executor, userID string) ([]string, error) {
	now := s.now()
	_, err := tx.Exec(ctx, `UPDATE users SET removed_at = $2 WHERE id = $1`, userID, now)
	if lastOwner(err) {
		return nil, ErrLastOwner
	}
	if err != nil {
		return nil, err
	}
	if err := s.revokeInvitationsBeyond(ctx, tx, userID, ""); err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx, `UPDATE devices SET revoked_at = $2 WHERE user_id = $1 AND revoked_at IS NULL RETURNING id::text`, userID, now)
	if err != nil {
		return nil, err
	}
	deviceIDs, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return nil, err
	}
	_, err = tx.Exec(ctx, `UPDATE sessions SET revoked_at = $2 WHERE device_id IN (SELECT id FROM devices WHERE user_id = $1) AND revoked_at IS NULL`, userID, now)
	if err != nil {
		return nil, err
	}
	return deviceIDs, s.removeSecondFactors(ctx, tx, userID)
}

// signInNewAccount signs a new account's first device in and makes its recovery codes (none on
// a node without SecondFactors).
func (s *Service) signInNewAccount(ctx context.Context, tx Executor, in SignInInput) (*SignedIn, error) {
	var codes []string
	if s.SecondFactors != nil {
		var err error
		if codes, err = s.makeRecoveryCodes(ctx, tx, in.UserID); err != nil {
			return nil, err
		}
	}
	signedIn, err := s.CompleteSignIn(ctx, tx, in)
	if err != nil {
		return nil, err
	}
	signedIn.RecoveryCodes = codes
	return signedIn, nil
}

// removeSecondFactors takes away everything a removed person could sign in with besides their
// password (whose account is removed): their passkeys, recovery codes and two-step secrets.
func (s *Service) removeSecondFactors(ctx context.Context, tx Executor, userID string) error {
	if _, err := tx.Exec(ctx, `DELETE FROM passkeys WHERE user_id = $1`, userID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM recovery_codes WHERE user_id = $1`, userID); err != nil {
		return err
	}
	creds, err := credentialsOf(ctx, tx, userID)
	if err != nil {
		return err
	}
	state, err := getTwoStep(ctx, tx, creds)
	if err != nil || (state.SecretRef == nil && state.PendingRef == nil) {
		return err
	}
	if err := setTwoStep(ctx, tx, creds, nil, nil, nil); err != nil {
		return err
	}
	for _, ref := range []*string{state.SecretRef, state.PendingRef} {
		if ref == nil {
			continue
		}
		if _, err := tx.Exec(ctx, `DELETE FROM secrets WHERE id = $1`, *ref); err != nil {
			return err
		}
	}
	return nil
}

func actorAndTarget(ctx context.Context, tx Executor, actorID, userID string) (*User, *User, error) {
	actor, err := userByID(ctx, tx, actorID, false)
	if err != nil {
		return nil, nil, err
	}
	target, err := userByID(ctx, tx, userID, true)
	if err != nil {
		return nil, nil, err
	}
	if target == nil {
		return nil, nil, ErrNotFound
	}
	return actor, target, nil
}

func uniqueViolation(err error) bool {
	var pg *pgconn.PgError
	return errors.As(err, &pg) && pg.Code == "23505"
}

// lastOwner is the users trigger refusing to leave the installation without an Owner.
func lastOwner(err error) bool {
	var pg *pgconn.PgError
	return errors.As(err, &pg) && pg.Code == "23000"
}

// mayUseDevice is whether the actor may act on a device: it is their own, or they may manage
// its person's role (ADR-0032).
func mayUseDevice(ctx context.Context, tx Executor, actor *User, d *Device) (bool, error) {
	if actor == nil || actor.RemovedAt != nil {
		return false, nil
	}
	if d.UserID == actor.ID {
		return true, nil
	}
	person, err := userByID(ctx, tx, d.UserID, false)
	if err != nil || person == nil {
		return false, err
	}
	return mayManage(actor, person.Role, person.Role), nil
}

// ListDevices is the actor's own devices, oldest first; an Owner or Admin, who manages people
// and machines (ADR-0032), sees every device.
func (s *Service) ListDevices(ctx context.Context, actorID string) ([]Device, error) {
	actor, err := userByID(ctx, s.DB, actorID, false)
	if err != nil {
		return nil, err
	}
	if actor == nil || actor.RemovedAt != nil {
		return nil, ErrForbidden
	}
	all, err := listDevices(ctx, s.DB)
	if err != nil || actor.Role == RoleOwner || actor.Role == RoleAdmin {
		return all, err
	}
	mine := all[:0]
	for _, d := range all {
		if d.UserID == actorID {
			mine = append(mine, d)
		}
	}
	return mine, nil
}

// deviceForActor locks the device and checks the actor may act on it; own says the device must
// be the actor's own (confirming a sign-in is something only its person can say).
func deviceForActor(ctx context.Context, tx Executor, actorID, deviceID string, own bool) (*Device, error) {
	current, err := findDevice(ctx, tx, deviceID, true)
	if err != nil {
		return nil, err
	}
	if current == nil {
		return nil, ErrNotFound
	}
	actor, err := userByID(ctx, tx, actorID, false)
	if err != nil {
		return nil, err
	}
	ok, err := mayUseDevice(ctx, tx, actor, current)
	if err != nil {
		return nil, err
	}
	if own && ok {
		ok = current.UserID == actorID
	}
	if !ok {
		return nil, ErrForbidden
	}
	return current, nil
}

// ConfirmDevice marks a new sign-in as the person's own ("It was me"): only that person may. A
// revoked or confirmed device is answered as it is; an unknown one is ErrNotFound.
func (s *Service) ConfirmDevice(ctx context.Context, actorID, deviceID string) (*Device, error) {
	return inTx(ctx, s.DB, nil, func(tx Executor) (*Device, error) {
		current, err := deviceForActor(ctx, tx, actorID, deviceID, true)
		if err != nil {
			return nil, err
		}
		if current.RevokedAt != nil || current.ConfirmedAt != nil {
			return current, nil
		}
		confirmed, err := setDeviceConfirmed(ctx, tx, deviceID, s.now())
		if err != nil {
			return nil, err
		}
		if s.Events != nil {
			err = s.Events.Append(ctx, tx, Event{Type: "device.updated", Payload: confirmed})
		}
		return confirmed, err
	})
}

// RevokeDevice revokes a device, by its person or someone who manages them: its sessions end,
// its streams close with 4401 once committed, and device.updated is published. A revoked device
// is answered as it is. Its single-device passkeys are deleted with it.
func (s *Service) RevokeDevice(ctx context.Context, actorID, deviceID string) (*Device, error) {
	var after AfterCommit
	device, err := inTx(ctx, s.DB, nil, func(tx Executor) (*Device, error) {
		// The person's credentials row before the device and its passkeys, as a passkey sign-in
		// locks them (a device never changes hands, so its person can be read unlocked).
		peek, err := findDevice(ctx, tx, deviceID, false)
		if err != nil || peek == nil {
			return nil, firstErr(err, ErrNotFound)
		}
		creds, err := lockCredentials(ctx, tx, peek.UserID)
		if err != nil {
			return nil, err
		}
		current, err := deviceForActor(ctx, tx, actorID, deviceID, false)
		if err != nil || current.RevokedAt != nil {
			return current, err
		}
		if after, err = s.Sessions.RevokeDevice(ctx, deviceID, tx); err != nil {
			return nil, err
		}
		return s.revoked(ctx, tx, current.UserID, deviceID, creds)
	})
	if err == nil && after != nil {
		after()
	}
	return device, err
}

// revoked finishes a revoke: the device's single-device passkeys go, and device.updated (and,
// when passkeys went, the person's security change) is published.
func (s *Service) revoked(ctx context.Context, tx Executor, userID, deviceID string, creds attemptTable) (*Device, error) {
	// A synced (multiDevice) passkey lives on the person's other devices too, so it stays;
	// every singleDevice one bound here goes (apps/server/src/routes/devices.ts).
	deleted, err := deleteSingleDevicePasskeys(ctx, tx, deviceID)
	if err != nil {
		return nil, err
	}
	revoked, err := findDevice(ctx, tx, deviceID, false)
	if err != nil {
		return nil, err
	}
	if s.Events != nil {
		if err := s.Events.Append(ctx, tx, Event{Type: "device.updated", Payload: revoked}); err != nil {
			return nil, err
		}
	}
	if deleted > 0 {
		err = s.securityChanged(ctx, tx, userID, creds)
	}
	return revoked, err
}
