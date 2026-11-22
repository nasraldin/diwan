package auth

import (
	"encoding/base64"
	"errors"
	"slices"
	"time"

	"github.com/go-webauthn/webauthn/protocol"
	"github.com/go-webauthn/webauthn/webauthn"
)

// ChallengeTTL is how long a WebAuthn challenge lasts (docs/14 §3).
const ChallengeTTL = 5 * time.Minute

// The purposes a challenge may have; an unlock or registration challenge belongs to one session.
const (
	ChallengeRegister = "register"
	ChallengeSignIn   = "sign_in"
	ChallengeUnlock   = "unlock"
)

// WebAuthnConfig is the relying party (ADR-0014): the rpID passkeys are bound to, the origins a
// ceremony may come from, and the name authenticators show (the product's, from the brand
// configuration, ADR-0022). With no origins every passkey is refused.
type WebAuthnConfig struct {
	RPID    string
	RPName  string
	Origins []string
}

// Passkey is a stored WebAuthn credential (packages/contracts Passkey).
type Passkey struct {
	ID         string // the credential id, base64url
	UserID     string
	Name       string
	PublicKey  string // the COSE key, base64url
	Counter    int64
	Transports []string
	DeviceID   *string
	DeviceType string // "singleDevice" or "multiDevice"
	BackedUp   bool
	CreatedAt  time.Time
	LastUsedAt *time.Time
}

// The transports a passkey may list (packages/contracts Passkey.transports).
var passkeyTransports = []string{"ble", "cable", "hybrid", "internal", "nfc", "smart-card", "usb"}

// WebAuthn runs the ceremonies with the TypeScript server's settings (apps/server/src/auth/
// webauthn.ts): discoverable credentials, user verification required, no attestation, the
// configured rpID and only the configured origins. Verification never fails loudly: a failed or
// malformed response is false, and nothing about it (challenge, assertion, key) is logged.
type WebAuthn struct {
	cfg WebAuthnConfig
	lib *webauthn.WebAuthn
}

// noOrigin stands in for the origins when none is configured: the library needs one to build
// options, and a node with no origins refuses every response before the library sees it.
const noOrigin = "https://origin.invalid"

// NewWebAuthn builds the ceremonies for cfg.
func NewWebAuthn(cfg WebAuthnConfig) (*WebAuthn, error) {
	origins := cfg.Origins
	if len(origins) == 0 {
		origins = []string{noOrigin}
	}
	lib, err := webauthn.New(&webauthn.Config{
		RPID:          cfg.RPID,
		RPDisplayName: cfg.RPName,
		RPOrigins:     slices.Clone(origins),
		Timeouts: webauthn.TimeoutsConfig{
			Login:        webauthn.TimeoutConfig{Enforce: false, Timeout: ChallengeTTL, TimeoutUVD: ChallengeTTL},
			Registration: webauthn.TimeoutConfig{Enforce: false, Timeout: ChallengeTTL, TimeoutUVD: ChallengeTTL},
		},
	})
	if err != nil {
		return nil, err
	}
	return &WebAuthn{cfg: cfg, lib: lib}, nil
}

// passkeyUser is a person as the library sees them: the user handle is the UTF-8 bytes of their
// id, as the TypeScript server registered passkeys with.
type passkeyUser struct {
	id, email, name string
	passkeys        []Passkey
}

func (u passkeyUser) WebAuthnID() []byte          { return []byte(u.id) }
func (u passkeyUser) WebAuthnName() string        { return u.email }
func (u passkeyUser) WebAuthnDisplayName() string { return u.name }
func (u passkeyUser) WebAuthnCredentials() []webauthn.Credential {
	out := make([]webauthn.Credential, 0, len(u.passkeys))
	for _, p := range u.passkeys {
		if c, err := p.credential(); err == nil {
			out = append(out, c)
		}
	}
	return out
}

func (p Passkey) rawID() ([]byte, error) { return base64.RawURLEncoding.DecodeString(p.ID) }

func (p Passkey) credential() (webauthn.Credential, error) {
	id, err := p.rawID()
	if err != nil {
		return webauthn.Credential{}, err
	}
	key, err := base64.RawURLEncoding.DecodeString(p.PublicKey)
	if err != nil {
		return webauthn.Credential{}, err
	}
	transports := make([]protocol.AuthenticatorTransport, len(p.Transports))
	for i, t := range p.Transports {
		transports[i] = protocol.AuthenticatorTransport(t)
	}
	counter := uint32(0)
	if p.Counter > 0 && p.Counter <= int64(^uint32(0)) {
		counter = uint32(p.Counter)
	}
	return webauthn.Credential{
		ID: id, PublicKey: key, Transport: transports,
		Flags:         webauthn.CredentialFlags{UserPresent: true, UserVerified: true, BackupEligible: p.DeviceType == "multiDevice", BackupState: p.BackedUp},
		Authenticator: webauthn.Authenticator{SignCount: counter},
	}, nil
}

func descriptors(passkeys []Passkey) []protocol.CredentialDescriptor {
	out := make([]protocol.CredentialDescriptor, 0, len(passkeys))
	for _, p := range passkeys {
		if c, err := p.credential(); err == nil {
			out = append(out, c.Descriptor())
		}
	}
	return out
}

// RegistrationOptions are the options to add a passkey for a person, their existing passkeys
// excluded, and the challenge to store with them.
func (w *WebAuthn) RegistrationOptions(user passkeyUser) (*protocol.PublicKeyCredentialCreationOptions, string, error) {
	creation, session, err := w.lib.BeginRegistration(user,
		webauthn.WithExclusions(descriptors(user.passkeys)),
		webauthn.WithConveyancePreference(protocol.PreferNoAttestation),
		webauthn.WithAuthenticatorSelection(protocol.AuthenticatorSelection{
			ResidentKey: protocol.ResidentKeyRequirementRequired, RequireResidentKey: protocol.ResidentKeyRequired(),
			UserVerification: protocol.VerificationRequired,
		}))
	if err != nil {
		return nil, "", err
	}
	return &creation.Response, session.Challenge, nil
}

// SignInOptions are the options to sign in (no credentials listed: the passkey is discoverable)
// or, with allow, to unlock with one of the person's passkeys.
func (w *WebAuthn) SignInOptions(allow []Passkey) (*protocol.PublicKeyCredentialRequestOptions, string, error) {
	opts := []webauthn.LoginOption{webauthn.WithUserVerification(protocol.VerificationRequired)}
	var assertion *protocol.CredentialAssertion
	var session *webauthn.SessionData
	var err error
	if len(allow) == 0 {
		assertion, session, err = w.lib.BeginDiscoverableLogin(opts...)
	} else {
		assertion, session, err = w.lib.BeginLogin(passkeyUser{passkeys: allow, id: "unlock"}, append(opts, webauthn.WithAllowedCredentials(descriptors(allow)))...)
	}
	if err != nil {
		return nil, "", err
	}
	return &assertion.Response, session.Challenge, nil
}

// errPasskeyRefused is any failed WebAuthn check; it says nothing more.
var errPasskeyRefused = errors.New("auth: passkey refused")

// VerifyRegistration is the new passkey a registration response proves (its id, key, counter,
// transports and backup state), or errPasskeyRefused when the response fails any check.
func (w *WebAuthn) VerifyRegistration(response []byte, challenge string, user passkeyUser) (*Passkey, error) {
	if len(w.cfg.Origins) == 0 {
		return nil, errPasskeyRefused
	}
	parsed, err := protocol.ParseCredentialCreationResponseBytes(response)
	if err != nil {
		return nil, errPasskeyRefused
	}
	credential, err := w.lib.CreateCredential(user, webauthn.SessionData{
		Challenge: challenge, UserID: user.WebAuthnID(), UserVerification: protocol.VerificationRequired,
		CredParams: webauthn.CredentialParametersDefault(),
	}, parsed)
	if err != nil {
		return nil, errPasskeyRefused
	}
	deviceType := "singleDevice"
	if credential.Flags.BackupEligible {
		deviceType = "multiDevice"
	}
	transports := []string{}
	for _, t := range credential.Transport {
		if slices.Contains(passkeyTransports, string(t)) {
			transports = append(transports, string(t))
		}
	}
	return &Passkey{
		ID:         base64.RawURLEncoding.EncodeToString(credential.ID),
		PublicKey:  base64.RawURLEncoding.EncodeToString(credential.PublicKey),
		Counter:    int64(credential.Authenticator.SignCount),
		Transports: transports,
		DeviceType: deviceType,
		BackedUp:   credential.Flags.BackupState,
	}, nil
}

// assertionID is the credential id an assertion names, before anything is verified.
func assertionID(response []byte) (*protocol.ParsedCredentialAssertionData, error) {
	parsed, err := protocol.ParseCredentialRequestResponseBytes(response)
	if err != nil {
		return nil, errPasskeyRefused
	}
	return parsed, nil
}

// VerifySignIn checks an assertion against the challenge and the passkey it names, for the
// person the passkey belongs to: their user handle, when the authenticator sends one, must be
// theirs. It returns the passkey's new signature counter. A counter that did not move up, when
// the authenticator keeps one, is a failure (as @simplewebauthn/server treats it).
func (w *WebAuthn) VerifySignIn(parsed *protocol.ParsedCredentialAssertionData, challenge string, user passkeyUser, passkey Passkey, allow []Passkey) (int64, error) {
	if len(w.cfg.Origins) == 0 || parsed.ID != passkey.ID {
		return 0, errPasskeyRefused
	}
	session := webauthn.SessionData{Challenge: challenge, UserID: user.WebAuthnID(), UserVerification: protocol.VerificationRequired}
	for _, p := range allow {
		if id, err := p.rawID(); err == nil {
			session.AllowedCredentialIDs = append(session.AllowedCredentialIDs, id)
		}
	}
	if _, err := w.lib.ValidateLogin(user, session, parsed); err != nil {
		return 0, errPasskeyRefused
	}
	next := int64(parsed.Response.AuthenticatorData.Counter)
	if (next > 0 || passkey.Counter > 0) && next <= passkey.Counter {
		return 0, errPasskeyRefused
	}
	return next, nil
}
