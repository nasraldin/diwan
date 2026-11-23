package api

import (
	"context"
	"errors"
	"time"

	"connectrpc.com/connect/v2"

	"node/internal/auth"
	authv1 "node/internal/gen/app/auth/v1"
	devicesv1 "node/internal/gen/app/devices/v1"
	peoplev1 "node/internal/gen/app/people/v1"
)

// timestamp is how the API writes a time: ISO 8601 in UTC with milliseconds, as the TypeScript
// server's `toISOString` does.
func timestamp(t time.Time) string { return t.UTC().Format("2006-01-02T15:04:05.000Z07:00") }

func optionalTimestamp(t *time.Time) string {
	if t == nil {
		return ""
	}
	return timestamp(*t)
}

func deviceInfo(d *authv1.DeviceInfo) auth.DeviceInfo {
	return auth.DeviceInfo{Name: d.GetName(), Platform: d.GetPlatform(), Locale: d.GetLocale()}
}

func credential(c *authv1.DeviceCredential) *auth.DeviceCredential {
	if c == nil {
		return nil
	}
	return &auth.DeviceCredential{DeviceID: c.GetDeviceId(), DeviceKey: c.GetDeviceKey()}
}

func tokens(t auth.TokenPair) *authv1.Tokens {
	return &authv1.Tokens{
		AccessToken: t.AccessToken, AccessExpiresAt: timestamp(t.AccessExpiresAt),
		RefreshToken: t.RefreshToken, RefreshExpiresAt: timestamp(t.RefreshExpiresAt),
	}
}

func signIn(s *auth.SignedIn) *authv1.SignIn {
	if s.AfterCommit != nil {
		s.AfterCommit()
	}
	return &authv1.SignIn{DeviceId: s.Device.ID, DeviceKey: s.DeviceKey, NewDevice: s.IsNew, Tokens: tokens(s.Tokens), RecoveryCodes: s.RecoveryCodes}
}

func caller(ctx context.Context) (Caller, error) {
	c, ok := CallerFrom(ctx)
	if !ok {
		return Caller{}, Problem(connect.CodeUnauthenticated, CodeUnauthorized)
	}
	return c, nil
}

// AuthServer serves app.auth.v1.AuthService over node/internal/auth.
type AuthServer struct {
	Auth  *auth.Service
	Setup *auth.SetupCode
	// LoopbackOnly: the node listens on loopback only, so a request from this machine is local
	// and needs no setup code — unless RequireSetupCode (apps/server/src/routes/owner.ts).
	LoopbackOnly, RequireSetupCode bool
}

func (a *AuthServer) codeNeeded(ctx context.Context) bool {
	if peer, ok := ctx.Value(peerKey{}).(string); ok {
		return a.setupCodeRequired(peer)
	}
	info, ok := connect.CallInfoForServerContext(ctx)
	if !ok || info == nil {
		// No transport peer: this is not a request from this machine.
		return a.RequireSetupCode || !a.LoopbackOnly || !IsLoopback(HostName(""))
	}
	return a.setupCodeRequired(clientAddress(info))
}

// GetAuthStatus: whether the first account exists, and whether making it needs the code.
func (a *AuthServer) GetAuthStatus(ctx context.Context, _ *authv1.GetAuthStatusRequest) (*authv1.GetAuthStatusResponse, error) {
	var exists bool
	if err := a.Auth.DB.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM owner)`).Scan(&exists); err != nil {
		return nil, err
	}
	return &authv1.GetAuthStatusResponse{HasOwner: exists, SetupCodeRequired: !exists && a.codeNeeded(ctx)}, nil
}

// CreateFirstAccount makes the Owner and signs in their first device.
func (a *AuthServer) CreateFirstAccount(ctx context.Context, req *authv1.CreateFirstAccountRequest) (*authv1.CreateFirstAccountResponse, error) {
	s, err := a.Auth.CreateFirstAccount(ctx, a.Setup, auth.FirstAccount{
		FullName: req.GetFullName(), PreferredName: req.GetPreferredName(), Email: req.GetEmail(),
		Timezone: req.GetTimezone(), Password: req.GetPassword(), SetupCode: req.GetSetupCode(),
		CodeRequired: a.codeNeeded(ctx), Device: deviceInfo(req.GetDevice()),
	})
	if err != nil {
		return nil, err
	}
	return &authv1.CreateFirstAccountResponse{SignIn: signIn(s)}, nil
}

// SignInWithPassword signs a device in with a password.
func (a *AuthServer) SignInWithPassword(ctx context.Context, req *authv1.SignInWithPasswordRequest) (*authv1.SignInWithPasswordResponse, error) {
	s, err := a.Auth.SignInWithPassword(ctx, auth.PasswordSignIn{
		Email: req.GetEmail(), Password: req.GetPassword(), TwoStepCode: req.GetTwoStepCode(),
		Device: deviceInfo(req.GetDevice()), Credential: credential(req.GetCredential()),
	})
	if err != nil {
		return nil, err
	}
	return &authv1.SignInWithPasswordResponse{SignIn: signIn(s)}, nil
}

// Refresh rotates the token pair.
func (a *AuthServer) Refresh(ctx context.Context, req *authv1.RefreshRequest) (*authv1.RefreshResponse, error) {
	cred := credential(req.GetCredential())
	if cred == nil {
		return nil, Problem(connect.CodeInvalidArgument, CodeBadRequest)
	}
	pair, err := a.Auth.Refresh(ctx, req.GetRefreshToken(), *cred)
	if err != nil {
		return nil, err
	}
	if pair == nil {
		return nil, auth.ErrSignInFailed
	}
	return &authv1.RefreshResponse{Tokens: tokens(*pair)}, nil
}

// SignOut ends the caller's session.
func (a *AuthServer) SignOut(ctx context.Context, _ *authv1.SignOutRequest) (*authv1.SignOutResponse, error) {
	c, err := caller(ctx)
	if err != nil {
		return nil, err
	}
	return &authv1.SignOutResponse{}, a.Auth.SignOut(ctx, c.Session.ID)
}

// DeviceServer serves app.devices.v1.DeviceService.
type DeviceServer struct{ Auth *auth.Service }

func device(d *auth.Device) *devicesv1.Device {
	return &devicesv1.Device{
		Id: d.ID, UserId: d.UserID, Name: d.Name, Platform: d.Platform, Locale: d.Locale,
		CreatedAt: timestamp(d.CreatedAt), LastSeenAt: timestamp(d.LastSeenAt),
		ConfirmedAt: optionalTimestamp(d.ConfirmedAt), RevokedAt: optionalTimestamp(d.RevokedAt),
	}
}

// ListDevices lists the devices the caller may see.
func (d *DeviceServer) ListDevices(ctx context.Context, _ *devicesv1.ListDevicesRequest) (*devicesv1.ListDevicesResponse, error) {
	c, err := caller(ctx)
	if err != nil {
		return nil, err
	}
	list, err := d.Auth.ListDevices(ctx, c.UserID)
	if err != nil {
		return nil, err
	}
	out := &devicesv1.ListDevicesResponse{}
	for i := range list {
		out.Devices = append(out.Devices, device(&list[i]))
	}
	return out, nil
}

// ConfirmDevice confirms a new device ("It was me").
func (d *DeviceServer) ConfirmDevice(ctx context.Context, req *devicesv1.ConfirmDeviceRequest) (*devicesv1.ConfirmDeviceResponse, error) {
	c, err := caller(ctx)
	if err != nil {
		return nil, err
	}
	dev, err := d.Auth.ConfirmDevice(ctx, c.UserID, req.GetDeviceId())
	if err != nil {
		return nil, err
	}
	return &devicesv1.ConfirmDeviceResponse{Device: device(dev)}, nil
}

// RevokeDevice revokes a device and ends its sessions.
func (d *DeviceServer) RevokeDevice(ctx context.Context, req *devicesv1.RevokeDeviceRequest) (*devicesv1.RevokeDeviceResponse, error) {
	c, err := caller(ctx)
	if err != nil {
		return nil, err
	}
	dev, err := d.Auth.RevokeDevice(ctx, c.UserID, req.GetDeviceId())
	if err != nil {
		return nil, err
	}
	return &devicesv1.RevokeDeviceResponse{Device: device(dev)}, nil
}

// PeopleServer serves app.people.v1.PeopleService.
type PeopleServer struct{ Auth *auth.Service }

func person(u *auth.User) *peoplev1.Person {
	return &peoplev1.Person{Id: u.ID, FullName: u.FullName, PreferredName: u.PreferredName, Email: u.Email, Role: u.Role}
}

// Invite invites an address with a role.
func (p *PeopleServer) Invite(ctx context.Context, req *peoplev1.InviteRequest) (*peoplev1.InviteResponse, error) {
	c, err := caller(ctx)
	if err != nil {
		return nil, err
	}
	inv, err := p.Auth.Invite(ctx, c.UserID, req.GetEmail(), req.GetRole())
	if err != nil {
		return nil, err
	}
	return &peoplev1.InviteResponse{InvitationId: inv.ID, Token: inv.Token, ExpiresAt: timestamp(inv.ExpiresAt)}, nil
}

// AcceptInvitation makes the invited person's account and signs their device in.
func (p *PeopleServer) AcceptInvitation(ctx context.Context, req *peoplev1.AcceptInvitationRequest) (*peoplev1.AcceptInvitationResponse, error) {
	s, u, err := p.Auth.AcceptInvitation(ctx, auth.Acceptance{
		Token: req.GetToken(), FullName: req.GetFullName(), PreferredName: req.GetPreferredName(),
		Password: req.GetPassword(), Device: deviceInfo(req.GetDevice()),
	})
	if err != nil {
		return nil, err
	}
	return &peoplev1.AcceptInvitationResponse{Person: person(u), SignIn: signIn(s)}, nil
}

// ChangeRole gives a person another role.
func (p *PeopleServer) ChangeRole(ctx context.Context, req *peoplev1.ChangeRoleRequest) (*peoplev1.ChangeRoleResponse, error) {
	c, err := caller(ctx)
	if err != nil {
		return nil, err
	}
	u, err := p.Auth.ChangeRole(ctx, c.UserID, req.GetPersonId(), req.GetRole())
	if err != nil {
		return nil, err
	}
	return &peoplev1.ChangeRoleResponse{Person: person(u)}, nil
}

// RemovePerson removes a person; their devices are revoked and their sessions end.
func (p *PeopleServer) RemovePerson(ctx context.Context, req *peoplev1.RemovePersonRequest) (*peoplev1.RemovePersonResponse, error) {
	c, err := caller(ctx)
	if err != nil {
		return nil, err
	}
	return &peoplev1.RemovePersonResponse{}, p.Auth.RemoveUser(ctx, c.UserID, req.GetPersonId())
}

// sessionAuthenticator is the Authenticator over node/internal/auth.
type sessionAuthenticator struct{ auth *auth.Service }

// Authenticate finds the session of an access token and its device's person.
func (s sessionAuthenticator) Authenticate(ctx context.Context, token string) (*auth.Session, string, error) {
	session, _, err := s.auth.Sessions.Authenticate(ctx, token)
	if err != nil || session == nil {
		return nil, "", err
	}
	var userID string
	err = s.auth.DB.QueryRow(ctx, `SELECT user_id::text FROM devices WHERE id = $1`, session.DeviceID).Scan(&userID)
	if err != nil {
		return nil, "", errors.Join(errors.New("api: the session's device"), err)
	}
	return session, userID, nil
}

// Now is the sessions' clock.
func (s sessionAuthenticator) Now() time.Time { return s.auth.Sessions.Now() }
