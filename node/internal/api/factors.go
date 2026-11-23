package api

import (
	"context"
	"encoding/json"

	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/types/known/structpb"

	"node/internal/auth"
	authv1 "node/internal/gen/app/auth/v1"
	domainv1 "node/internal/gen/app/domain/v1"
)

// The methods of DIW-957's passkeys, two-step codes and recovery codes. The access rule in the
// schema lets a caller in; node/internal/auth checks it again under the locks a change commits
// with, so a session that changed while the request waited fails closed (auth.AccessDenied).

func authCaller(ctx context.Context) (auth.Caller, error) {
	c, err := caller(ctx)
	return auth.Caller{Session: c.Session}, err
}

// passkeyChallenge carries a ceremony's options as the JSON the browser takes (WebAuthn Level 3).
func passkeyChallenge[O any](c *auth.Challenged[O]) (*authv1.PasskeyChallenge, error) {
	raw, err := json.Marshal(c.Options)
	if err != nil {
		return nil, err
	}
	options := &structpb.Struct{}
	if err := protojson.Unmarshal(raw, options); err != nil {
		return nil, err
	}
	return &authv1.PasskeyChallenge{ChallengeId: c.ChallengeID, Options: options}, nil
}

// browserJSON is a ceremony's response as the browser wrote it, for go-webauthn to parse.
func browserJSON(s *structpb.Struct) ([]byte, error) { return protojson.Marshal(s) }

func session(s *auth.Session) *domainv1.Session {
	return &domainv1.Session{
		Id: s.ID, DeviceId: s.DeviceID, CreatedAt: timestamp(s.CreatedAt), LastActiveAt: timestamp(s.LastActiveAt),
		AuthenticatedAt: timestamp(s.AuthenticatedAt), ExpiresAt: timestamp(s.ExpiresAt), IdleLockMinutes: float64(s.IdleLockMinutes),
	}
}

func passkey(p *auth.Passkey) *domainv1.Passkey {
	out := &domainv1.Passkey{
		Id: p.ID, Name: p.Name, PublicKey: p.PublicKey, Counter: float64(p.Counter), Transports: p.Transports,
		DeviceId: p.DeviceID, DeviceType: p.DeviceType, BackedUp: p.BackedUp, CreatedAt: timestamp(p.CreatedAt),
	}
	if p.LastUsedAt != nil {
		at := timestamp(*p.LastUsedAt)
		out.LastUsedAt = &at
	}
	return out
}

// SignInWithRecoveryCode signs a device in with a recovery code and says how many are left.
func (a *AuthServer) SignInWithRecoveryCode(ctx context.Context, req *authv1.SignInWithRecoveryCodeRequest) (*authv1.SignInWithRecoveryCodeResponse, error) {
	s, err := a.Auth.SignInWithRecoveryCode(ctx, auth.RecoveryCodeSignIn{
		Email: req.GetEmail(), Code: req.GetRecoveryCode(), Device: deviceInfo(req.GetDevice()), Credential: credential(req.GetCredential()),
	})
	if err != nil {
		return nil, err
	}
	left, err := a.Auth.RecoveryCodesLeft(ctx, s.Device.UserID)
	if err != nil {
		return nil, err
	}
	left = max(0, min(left, 10)) // a person has ten codes at most
	return &authv1.SignInWithRecoveryCodeResponse{SignIn: signIn(s), RecoveryCodesLeft: int32(left)}, nil
}

// GetPasskeySignInOptions starts a passkey sign-in, within the anonymous challenge budget.
func (a *AuthServer) GetPasskeySignInOptions(ctx context.Context, _ *authv1.GetPasskeySignInOptionsRequest) (*authv1.GetPasskeySignInOptionsResponse, error) {
	c, err := a.Auth.PasskeySignInOptions(ctx)
	if err != nil {
		return nil, err
	}
	challenge, err := passkeyChallenge(c)
	if err != nil {
		return nil, err
	}
	return &authv1.GetPasskeySignInOptionsResponse{Challenge: challenge}, nil
}

// SignInWithPasskey signs a device in with a passkey.
func (a *AuthServer) SignInWithPasskey(ctx context.Context, req *authv1.SignInWithPasskeyRequest) (*authv1.SignInWithPasskeyResponse, error) {
	response, err := browserJSON(req.GetResponse())
	if err != nil {
		return nil, auth.ErrSignInFailed
	}
	s, err := a.Auth.SignInWithPasskey(ctx, auth.PasskeySignIn{
		ChallengeID: req.GetChallengeId(), Response: response, Device: deviceInfo(req.GetDevice()), Credential: credential(req.GetCredential()),
	})
	if err != nil {
		return nil, err
	}
	return &authv1.SignInWithPasskeyResponse{SignIn: signIn(s)}, nil
}

// GetUnlockOptions starts unlocking the caller's session with one of their passkeys.
func (a *AuthServer) GetUnlockOptions(ctx context.Context, _ *authv1.GetUnlockOptionsRequest) (*authv1.GetUnlockOptionsResponse, error) {
	c, err := authCaller(ctx)
	if err != nil {
		return nil, err
	}
	options, err := a.Auth.UnlockOptions(ctx, c)
	if err != nil {
		return nil, err
	}
	challenge, err := passkeyChallenge(options)
	if err != nil {
		return nil, err
	}
	return &authv1.GetUnlockOptionsResponse{Challenge: challenge}, nil
}

// Unlock unlocks the caller's idle-locked session with a passkey.
func (a *AuthServer) Unlock(ctx context.Context, req *authv1.UnlockRequest) (*authv1.UnlockResponse, error) {
	c, err := authCaller(ctx)
	if err != nil {
		return nil, err
	}
	response, err := browserJSON(req.GetResponse())
	if err != nil {
		return nil, auth.ErrSignInFailed
	}
	s, err := a.Auth.Unlock(ctx, c, req.GetChallengeId(), response)
	if err != nil {
		return nil, err
	}
	return &authv1.UnlockResponse{Session: session(s)}, nil
}

// GetPasskeyRegistrationOptions starts adding a passkey for the caller.
func (a *AuthServer) GetPasskeyRegistrationOptions(ctx context.Context, _ *authv1.GetPasskeyRegistrationOptionsRequest) (*authv1.GetPasskeyRegistrationOptionsResponse, error) {
	c, err := authCaller(ctx)
	if err != nil {
		return nil, err
	}
	options, err := a.Auth.PasskeyRegistrationOptions(ctx, c)
	if err != nil {
		return nil, err
	}
	challenge, err := passkeyChallenge(options)
	if err != nil {
		return nil, err
	}
	return &authv1.GetPasskeyRegistrationOptionsResponse{Challenge: challenge}, nil
}

// AddPasskey adds the passkey a registration response proves.
func (a *AuthServer) AddPasskey(ctx context.Context, req *authv1.AddPasskeyRequest) (*authv1.AddPasskeyResponse, error) {
	c, err := authCaller(ctx)
	if err != nil {
		return nil, err
	}
	response, err := browserJSON(req.GetResponse())
	if err != nil {
		return nil, auth.ErrBadPasskey
	}
	p, err := a.Auth.AddPasskey(ctx, c, req.GetChallengeId(), req.GetName(), response)
	if err != nil {
		return nil, err
	}
	return &authv1.AddPasskeyResponse{Passkey: passkey(p)}, nil
}

// StartTotpEnrolment makes a new two-step secret for the caller, shown once.
func (a *AuthServer) StartTotpEnrolment(ctx context.Context, _ *authv1.StartTotpEnrolmentRequest) (*authv1.StartTotpEnrolmentResponse, error) {
	c, err := authCaller(ctx)
	if err != nil {
		return nil, err
	}
	e, err := a.Auth.StartTOTPEnrolment(ctx, c)
	if err != nil {
		return nil, err
	}
	return &authv1.StartTotpEnrolmentResponse{OtpauthUri: e.OTPAuthURI, Secret: e.Secret}, nil
}

// ConfirmTotp turns two-step sign-in on.
func (a *AuthServer) ConfirmTotp(ctx context.Context, req *authv1.ConfirmTotpRequest) (*authv1.ConfirmTotpResponse, error) {
	c, err := authCaller(ctx)
	if err != nil {
		return nil, err
	}
	if err := a.Auth.ConfirmTOTP(ctx, c, req.GetCode()); err != nil {
		return nil, err
	}
	return &authv1.ConfirmTotpResponse{TwoStepEnabled: true}, nil
}

// DisableTotp turns two-step sign-in off.
func (a *AuthServer) DisableTotp(ctx context.Context, req *authv1.DisableTotpRequest) (*authv1.DisableTotpResponse, error) {
	c, err := authCaller(ctx)
	if err != nil {
		return nil, err
	}
	if err := a.Auth.DisableTOTP(ctx, c, req.GetCode()); err != nil {
		return nil, err
	}
	return &authv1.DisableTotpResponse{TwoStepEnabled: false}, nil
}

// RegenerateRecoveryCodes replaces the caller's recovery codes.
func (a *AuthServer) RegenerateRecoveryCodes(ctx context.Context, _ *authv1.RegenerateRecoveryCodesRequest) (*authv1.RegenerateRecoveryCodesResponse, error) {
	c, err := authCaller(ctx)
	if err != nil {
		return nil, err
	}
	codes, err := a.Auth.RegenerateRecoveryCodes(ctx, c)
	if err != nil {
		return nil, err
	}
	return &authv1.RegenerateRecoveryCodesResponse{Codes: codes}, nil
}
