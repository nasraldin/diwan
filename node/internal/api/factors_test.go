package api

import (
	"encoding/base32"
	"errors"
	"io"
	"net/http"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"connectrpc.com/connect/v2"

	"node/internal/auth"
	authv1 "node/internal/gen/app/auth/v1"
	devicesv1 "node/internal/gen/app/devices/v1"
	optionsv1 "node/internal/gen/app/options/v1"
)

// The HTTP-level cases of apps/server/src/routes/{passkeys,totp,challenge-limit}.test.ts and the
// two-step and recovery-code cases of auth.test.ts, carried by name: what DIW-957 left to the API
// (status codes, bodies, retry times, the request schema). Their service-level cases are
// node/internal/auth's.

var imac = &authv1.DeviceInfo{Name: "Office iMac", Platform: "macos", Locale: "en"}

// refusal checks err is a Problem with this Connect code (the HTTP status) and ApiError code.
func refusal(t *testing.T, err error, code connect.Code, apiCode string) {
	t.Helper()
	var cerr *connect.Error
	if !errors.As(err, &cerr) || cerr.Code() != code || codeOf(err) != apiCode {
		t.Fatalf("want %v %s, got %v", code, apiCode, err)
	}
}

// wrongCode checks the answer a wrong, used or unmatched two-step code gets (expectWrongCode).
func wrongCode(t *testing.T, err error) {
	t.Helper()
	refusal(t, err, connect.CodeInvalidArgument, CodeBadRequest)
	issues := ApiErrorOf(err).GetIssues()
	if len(issues) != 1 || !slices.Equal(issues[0].GetPath(), []string{"body", "code"}) || issues[0].GetMessage() != "validation.twoStepCodeWrong" {
		t.Fatalf("issues: %v", issues)
	}
}

// postJSON sends body to a method as a client of the Connect protocol would, and returns the
// status and the body.
func postJSON(t *testing.T, n *node, method, token, body string) (int, string) {
	t.Helper()
	req, _ := http.NewRequestWithContext(t.Context(), http.MethodPost, n.url+"/app.auth.v1.AuthService/"+method, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := n.http.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	out, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	return resp.StatusCode, string(out)
}

// addPasskey registers a new passkey for the session of token.
func (n *node) addPasskey(t *testing.T, token string) *passkeyDevice {
	t.Helper()
	p := newPasskeyDevice(t)
	opts, err := n.auth.GetPasskeyRegistrationOptions(as(t.Context(), token), nil)
	if err != nil {
		t.Fatal(err)
	}
	c := opts.GetChallenge()
	if _, err := n.auth.AddPasskey(as(t.Context(), token), &authv1.AddPasskeyRequest{
		ChallengeId: c.GetChallengeId(), Name: "MacBook", Response: p.register(t, c.GetOptions()),
	}); err != nil {
		t.Fatal(err)
	}
	return p
}

func (n *node) passkeyOptions(t *testing.T) *authv1.PasskeyChallenge {
	t.Helper()
	o, err := n.auth.GetPasskeySignInOptions(t.Context(), nil)
	if err != nil {
		t.Fatal(err)
	}
	return o.GetChallenge()
}

func (n *node) signInWithPasskey(t *testing.T, p *passkeyDevice, c *authv1.PasskeyChallenge, cred *authv1.DeviceCredential) (*authv1.SignInWithPasskeyResponse, error) {
	t.Helper()
	return n.auth.SignInWithPasskey(t.Context(), &authv1.SignInWithPasskeyRequest{
		ChallengeId: c.GetChallengeId(), Response: p.assert(t, c.GetOptions()), Device: imac, Credential: cred,
	})
}

func TestPasskeysOverTheAPI(t *testing.T) {
	t.Run("register a passkey, then sign in with it on a new device", testRegisterThenSignIn)
	t.Run("passkey sign-in works while password sign-in is locked", testPasskeyWhileLocked)
	t.Run("an unknown passkey is refused", caseAnUnknownPasskeyIsRefused)
	t.Run("a challenge cannot be used twice", caseAChallengeCannotBeUsedTwice)
	t.Run("adding the same passkey twice is refused", caseAddingTheSamePasskeyTwiceIsRefused)
	t.Run("adding a passkey needs a recent sign-in", caseAddingAPasskeyNeedsARecentSignIn)
}

func testRegisterThenSignIn(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	p := newPasskeyDevice(t)
	opts, err := n.auth.GetPasskeyRegistrationOptions(as(t.Context(), token), nil)
	if err != nil {
		t.Fatal(err)
	}
	c := opts.GetChallenge()
	if rp := c.GetOptions().GetFields()["rp"].GetStructValue().GetFields(); rp["id"].GetStringValue() != testRPID || rp["name"].GetStringValue() != "Diwan" {
		t.Fatalf("relying party: %v", rp)
	}
	added, err := n.auth.AddPasskey(as(t.Context(), token), &authv1.AddPasskeyRequest{
		ChallengeId: c.GetChallengeId(), Name: "MacBook", Response: p.register(t, c.GetOptions()),
	})
	if err != nil {
		t.Fatal(err)
	}
	if k := added.GetPasskey(); k.GetId() != p.credentialID() || k.GetName() != "MacBook" || k.GetDeviceId() == "" || k.LastUsedAt != nil {
		t.Fatalf("the new passkey: %v", k)
	}
	in, err := n.signInWithPasskey(t, p, n.passkeyOptions(t), nil)
	if err != nil {
		t.Fatal(err)
	}
	if !in.GetSignIn().GetNewDevice() || in.GetSignIn().GetDeviceKey() == "" || len(in.GetSignIn().GetRecoveryCodes()) != 0 {
		t.Fatalf("a new device: %v", in)
	}
}

func testPasskeyWhileLocked(t *testing.T) {
	n := newNode(t)
	p := n.addPasskey(t, n.signUpOwner(t).GetTokens().GetAccessToken())
	var err error
	for range 5 {
		_, err = n.auth.SignInWithPassword(t.Context(), &authv1.SignInWithPasswordRequest{Password: "wrong", Device: imac})
	}
	refusal(t, err, connect.CodeResourceExhausted, CodeTooManyAttempts)
	if _, err := n.signInWithPasskey(t, p, n.passkeyOptions(t), nil); err != nil {
		t.Fatalf("a passkey works during the lock: %v", err)
	}
}

func TestUnlockOverTheAPI(t *testing.T) {
	t.Run("unlock with the passkey after the idle lock", caseUnlockWithThePasskeyAfterTheIdleLock)
	t.Run("a failed unlock is refused", caseAFailedUnlockIsRefused)
	t.Run("unlock needs a passkey", caseUnlockNeedsAPasskey)
	t.Run("unlock does not accept a password", caseUnlockDoesNotAcceptAPassword)
}

// phoneNode is a node whose owner also signed in on a phone (a 5-minute idle lock, shorter than
// the access token's life); it returns the phone's access token.
func phoneNode(t *testing.T) (*node, string) {
	t.Helper()
	n := newNode(t)
	n.signUpOwner(t)
	phone, err := n.auth.SignInWithPassword(t.Context(), &authv1.SignInWithPasswordRequest{
		Password: ownerPassword, Device: &authv1.DeviceInfo{Name: "A test phone", Platform: "ios", Locale: "en"},
	})
	if err != nil {
		t.Fatal(err)
	}
	return n, phone.GetSignIn().GetTokens().GetAccessToken()
}

// The two-step code of a secret now (base32, as StartTotpEnrolment shows it).
func (n *node) codeNow(t *testing.T, secret string) string {
	t.Helper()
	raw, err := base32.StdEncoding.WithPadding(base32.NoPadding).DecodeString(secret)
	if err != nil {
		t.Fatal(err)
	}
	return auth.TOTPCode(raw, n.clock.Now().Unix()/30)
}

func otherCode(code string) string {
	if code == "000000" {
		return "111111"
	}
	return "000000"
}

// enableTOTP enrols and confirms with the current code; it returns the secret and the code used.
func (n *node) enableTOTP(t *testing.T, token string) (string, string) {
	t.Helper()
	e, err := n.auth.StartTotpEnrolment(as(t.Context(), token), nil)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(e.GetOtpauthUri(), "secret="+e.GetSecret()) {
		t.Fatalf("the URI: %s", e.GetOtpauthUri())
	}
	code := n.codeNow(t, e.GetSecret())
	on, err := n.auth.ConfirmTotp(as(t.Context(), token), &authv1.ConfirmTotpRequest{Code: code})
	if err != nil || !on.GetTwoStepEnabled() {
		t.Fatalf("confirm: %v %v", on, err)
	}
	return e.GetSecret(), code
}

func (n *node) newDeviceSignIn(t *testing.T, code string) (*authv1.SignInWithPasswordResponse, error) {
	t.Helper()
	return n.auth.SignInWithPassword(t.Context(), &authv1.SignInWithPasswordRequest{Password: ownerPassword, TwoStepCode: code, Device: imac})
}

func TestTwoStepOverTheAPI(t *testing.T) {
	t.Run("a TOTP code cannot be reused", caseATOTPCodeCannotBeReused)
	t.Run("disable needs a valid code", testDisableNeedsAValidCode)
	t.Run("a new secret needs two-step sign-in turned off first", caseANewSecretNeedsTwoStepSignInTurnedOffFirst)
	t.Run("two-step changes need a recent sign-in", caseTwoStepChangesNeedARecentSignIn)
	t.Run("TOTP is asked for on a new device only", caseTOTPIsAskedForOnANewDeviceOnly)
	t.Run("a wrong or reused TOTP code counts toward the lock", caseAWrongOrReusedTOTPCodeCountsTowardTheLock)
}

func testDisableNeedsAValidCode(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	secret, _ := n.enableTOTP(t, token)
	n.clock.Advance(30 * time.Second)
	current := n.codeNow(t, secret)
	_, err := n.auth.DisableTotp(as(t.Context(), token), &authv1.DisableTotpRequest{Code: otherCode(current)})
	wrongCode(t, err)
	// The format is the request schema's: refused before node/internal/auth sees it.
	_, err = n.auth.DisableTotp(as(t.Context(), token), &authv1.DisableTotpRequest{Code: "12ab"})
	refusal(t, err, connect.CodeInvalidArgument, CodeBadRequest)
	if issues := ApiErrorOf(err).GetIssues(); len(issues) != 1 || !slices.Equal(issues[0].GetPath(), []string{"body", "code"}) ||
		issues[0].GetMessage() != "validation.twoStepCode" {
		t.Fatalf("issues: %v", issues)
	}
	off, err := n.auth.DisableTotp(as(t.Context(), token), &authv1.DisableTotpRequest{Code: current})
	if err != nil || off.GetTwoStepEnabled() {
		t.Fatalf("off: %v %v", off, err)
	}
	if _, err := n.newDeviceSignIn(t, ""); err != nil {
		t.Fatalf("a new device signs in without a code again: %v", err)
	}
	n.clock.Advance(30 * time.Second)
	_, err = n.auth.DisableTotp(as(t.Context(), token), &authv1.DisableTotpRequest{Code: n.codeNow(t, secret)})
	wrongCode(t, err)
}

func (n *node) recover(t *testing.T, code string) (*authv1.SignInWithRecoveryCodeResponse, error) {
	t.Helper()
	return n.auth.SignInWithRecoveryCode(t.Context(), &authv1.SignInWithRecoveryCodeRequest{RecoveryCode: code, Device: imac})
}

func TestRecoveryCodesOverTheAPI(t *testing.T) {
	t.Run("regenerating recovery codes invalidates the old ones", caseRegeneratingRecoveryCodesInvalidatesTheOldOnes)
	t.Run("a recovery code works once, ignores case and hyphens, and reports codes left", caseARecoveryCodeWorksOnceIgnoresCaseAndHyphensAndReportsCodesLeft)
	t.Run("concurrent uses of one recovery code: one succeeds", caseConcurrentUsesOfOneRecoveryCodeOneSucceeds)
	t.Run("a wrong recovery code counts toward the lock", caseAWrongRecoveryCodeCountsTowardTheLock)
	t.Run("a malformed recovery code is the request schema's", caseAMalformedRecoveryCodeIsTheRequestSchemaS)
}

// challengeLimited checks a refusal for the spent anonymous budget, with its retry time.
func challengeLimited(t *testing.T, err error, seconds float64) {
	t.Helper()
	refusal(t, err, connect.CodeResourceExhausted, CodeChallengeRateLimited)
	if got := ApiErrorOf(err).GetRetryAfterSeconds(); got != seconds {
		t.Fatalf("retry after %v s, want %v", got, seconds)
	}
}

func (n *node) challenges(t *testing.T) int {
	t.Helper()
	var count int
	if err := n.pool.QueryRow(t.Context(), `SELECT count(*) FROM webauthn_challenges WHERE purpose = 'sign_in'`).Scan(&count); err != nil {
		t.Fatal(err)
	}
	return count
}

// The per-address limit is off in these: the shared budget is what they check.
func noAddressLimit(o *Options) { o.Limits = nil }

func TestAnonymousPasskeyChallengeBudgetOverTheAPI(t *testing.T) {
	t.Run("bounds writes and reports a rolling retry time without blocking authenticated unlock or an issued assertion", caseBoundsWritesAndReportsARollingRetryTimeWithoutBlockingAuthenticatedUnlockOrAnIssuedAssertion)
	t.Run("shares the atomic budget across server instances and retains it after restart", caseSharesTheAtomicBudgetAcrossServerInstancesAndRetainsItAfterRestart)
}

// Every anonymous method that does sign-in work is under the per-address limit; only the
// read-only status and health answer without it.
func TestEveryAnonymousSignInMethodIsLimitedPerAddress(t *testing.T) {
	unlimited := []string{"app.auth.v1.AuthService.GetAuthStatus", "app.system.v1.SystemService.GetHealth"}
	for _, m := range schemaMethods() {
		a := AccessOf(m)
		if a.GetKind() != optionsv1.AccessKind_ACCESS_KIND_PUBLIC {
			continue
		}
		if want := !slices.Contains(unlimited, string(m.FullName())); a.GetRateLimited() != want {
			t.Errorf("%s: rate_limited %v", m.FullName(), a.GetRateLimited())
		}
	}
	n := newNode(t)
	var err error
	for range 11 {
		_, err = n.auth.GetPasskeySignInOptions(t.Context(), nil)
	}
	refusal(t, err, connect.CodeResourceExhausted, CodeRateLimited)
}

// The methods that change sign-in credentials, and revoking a device, need a sign-in or unlock
// in the last 10 minutes (packages/contracts STEP_UP_OPERATIONS; including machine enrolment and revocation).
func TestTheStepUpMethodsAreTodays(t *testing.T) {
	want := []string{
		"app.auth.v1.AuthService.AddPasskey", "app.auth.v1.AuthService.ConfirmTotp", "app.auth.v1.AuthService.DisableTotp",
		"app.auth.v1.AuthService.GetPasskeyRegistrationOptions", "app.auth.v1.AuthService.RegenerateRecoveryCodes",
		"app.auth.v1.AuthService.StartTotpEnrolment", "app.devices.v1.DeviceService.RevokeDevice",
		"app.runners.v1.RunnerService.CreateRunnerEnrollment", "app.runners.v1.RunnerService.RevokeRunner",
	}
	var got []string
	for _, m := range schemaMethods() {
		if a := AccessOf(m); a.GetStepUp() {
			if a.GetKind() != optionsv1.AccessKind_ACCESS_KIND_OWNER {
				t.Errorf("%s: step-up on a %v method", m.FullName(), a.GetKind())
			}
			got = append(got, string(m.FullName()))
		}
	}
	slices.Sort(got)
	if !slices.Equal(got, want) {
		t.Fatalf("step-up methods: %v", got)
	}
}

// A node without second factors does not serve their methods.
func TestWithoutSecondFactorsTheirMethodsAreNotServed(t *testing.T) {
	n := newNodeOn(t, database(t), &testClock{at: time.Date(2026, 11, 22, 9, 0, 0, 0, time.UTC)}, nil)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	_, err := n.auth.GetPasskeySignInOptions(t.Context(), nil)
	refusal(t, err, connect.CodeUnimplemented, CodeNotFound)
	_, err = n.auth.RegenerateRecoveryCodes(as(t.Context(), token), nil)
	refusal(t, err, connect.CodeUnimplemented, CodeNotFound)
	if _, err := n.devices.ListDevices(as(t.Context(), token), &devicesv1.ListDevicesRequest{}); err != nil {
		t.Fatalf("the rest is served: %v", err)
	}
}

func caseAnUnknownPasskeyIsRefused(t *testing.T) {
	n := newNode(t)
	n.signUpOwner(t)
	_, err := n.signInWithPasskey(t, newPasskeyDevice(t), n.passkeyOptions(t), nil)
	refusal(t, err, connect.CodeUnauthenticated, CodeUnauthorized)
}

func caseAChallengeCannotBeUsedTwice(t *testing.T) {
	n := newNode(t)
	p := n.addPasskey(t, n.signUpOwner(t).GetTokens().GetAccessToken())
	c := n.passkeyOptions(t)
	if _, err := n.signInWithPasskey(t, p, c, nil); err != nil {
		t.Fatal(err)
	}
	_, err := n.signInWithPasskey(t, p, c, nil)
	refusal(t, err, connect.CodeUnauthenticated, CodeUnauthorized)
}

func caseAddingTheSamePasskeyTwiceIsRefused(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	p := n.addPasskey(t, token)
	opts, err := n.auth.GetPasskeyRegistrationOptions(as(t.Context(), token), nil)
	if err != nil {
		t.Fatal(err)
	}
	_, err = n.auth.AddPasskey(as(t.Context(), token), &authv1.AddPasskeyRequest{
		ChallengeId: opts.GetChallenge().GetChallengeId(), Name: "Again", Response: p.register(t, opts.GetChallenge().GetOptions()),
	})
	refusal(t, err, connect.CodeInvalidArgument, CodeBadRequest)
}

func caseAddingAPasskeyNeedsARecentSignIn(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	n.clock.Advance(11 * time.Minute)
	_, err := n.auth.GetPasskeyRegistrationOptions(as(t.Context(), token), nil)
	refusal(t, err, connect.CodeUnauthenticated, CodeReauthRequired)
	_, err = n.auth.AddPasskey(as(t.Context(), token), &authv1.AddPasskeyRequest{
		ChallengeId: "00000000-0000-4000-8000-000000000000", Name: "MacBook", Response: wire(t, map[string]any{}),
	})
	refusal(t, err, connect.CodeUnauthenticated, CodeReauthRequired)
}

func caseUnlockWithThePasskeyAfterTheIdleLock(t *testing.T) {
	n, phone := phoneNode(t)
	p := n.addPasskey(t, phone)
	n.clock.Advance(time.Duration(auth.IdleLockMinutes["ios"]+1) * time.Minute)
	if _, err := n.devices.ListDevices(as(t.Context(), phone), nil); codeOf(err) != CodeSessionLocked {
		t.Fatalf("locked: %v", err)
	}
	// Unlock is a `session` method: the locked session reaches it.
	opts, err := n.auth.GetUnlockOptions(as(t.Context(), phone), nil)
	if err != nil {
		t.Fatal(err)
	}
	c := opts.GetChallenge()
	unlocked, err := n.auth.Unlock(as(t.Context(), phone), &authv1.UnlockRequest{ChallengeId: c.GetChallengeId(), Response: p.assert(t, c.GetOptions())})
	if err != nil {
		t.Fatal(err)
	}
	if s := unlocked.GetSession(); s.GetAuthenticatedAt() != timestamp(n.clock.Now()) || s.GetIdleLockMinutes() != 5 {
		t.Fatalf("the unlocked session: %v", s)
	}
	if _, err := n.devices.ListDevices(as(t.Context(), phone), nil); err != nil {
		t.Fatalf("unlocked: %v", err)
	}
}

func caseAFailedUnlockIsRefused(t *testing.T) {
	n, phone := phoneNode(t)
	n.addPasskey(t, phone)
	opts, err := n.auth.GetUnlockOptions(as(t.Context(), phone), nil)
	if err != nil {
		t.Fatal(err)
	}
	c := opts.GetChallenge()
	_, err = n.auth.Unlock(as(t.Context(), phone), &authv1.UnlockRequest{ChallengeId: c.GetChallengeId(), Response: newPasskeyDevice(t).assert(t, c.GetOptions())})
	refusal(t, err, connect.CodeUnauthenticated, CodeUnauthorized)
}

func caseUnlockNeedsAPasskey(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	_, err := n.auth.GetUnlockOptions(as(t.Context(), token), nil)
	refusal(t, err, connect.CodeAborted, CodeNoPasskey)
	if status, body := postJSON(t, n, "GetUnlockOptions", token, "{}"); status != http.StatusConflict || !strings.Contains(body, `"`+CodeNoPasskey+`"`) {
		t.Fatalf("409, as today: %d %s", status, body)
	}
}

func caseUnlockDoesNotAcceptAPassword(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	status, body := postJSON(t, n, "Unlock", token, `{"password":"`+ownerPassword+`"}`)
	if status != http.StatusBadRequest || !strings.Contains(body, `"`+CodeBadRequest+`"`) {
		t.Fatalf("%d %s", status, body)
	}
}

func caseATOTPCodeCannotBeReused(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	secret, code := n.enableTOTP(t, token)
	_, err := n.newDeviceSignIn(t, code)
	refusal(t, err, connect.CodeUnauthenticated, CodeUnauthorized)
	_, err = n.auth.DisableTotp(as(t.Context(), token), &authv1.DisableTotpRequest{Code: code})
	wrongCode(t, err)
	_, err = n.auth.ConfirmTotp(as(t.Context(), token), &authv1.ConfirmTotpRequest{Code: code})
	wrongCode(t, err)
	n.clock.Advance(30 * time.Second)
	if _, err := n.newDeviceSignIn(t, n.codeNow(t, secret)); err != nil {
		t.Fatal(err)
	}
}

func caseANewSecretNeedsTwoStepSignInTurnedOffFirst(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	n.enableTOTP(t, token)
	_, err := n.auth.StartTotpEnrolment(as(t.Context(), token), nil)
	refusal(t, err, connect.CodeAlreadyExists, CodeTwoStepEnabled)
	if body := ApiErrorOf(err); len(body.GetIssues()) != 0 || body.RetryAfterSeconds != nil {
		t.Fatalf("body: %v", body)
	}
}

func caseTwoStepChangesNeedARecentSignIn(t *testing.T) {
	n := newNode(t)
	ctx := as(t.Context(), n.signUpOwner(t).GetTokens().GetAccessToken())
	n.clock.Advance(11 * time.Minute)
	_, err1 := n.auth.StartTotpEnrolment(ctx, nil)
	_, err2 := n.auth.RegenerateRecoveryCodes(ctx, nil)
	_, err3 := n.auth.ConfirmTotp(ctx, &authv1.ConfirmTotpRequest{Code: "123456"})
	_, err4 := n.auth.DisableTotp(ctx, &authv1.DisableTotpRequest{Code: "123456"})
	for _, err := range []error{err1, err2, err3, err4} {
		refusal(t, err, connect.CodeUnauthenticated, CodeReauthRequired)
	}
}

func caseTOTPIsAskedForOnANewDeviceOnly(t *testing.T) {
	n := newNode(t)
	first := n.signUpOwner(t)
	secret, _ := n.enableTOTP(t, first.GetTokens().GetAccessToken())
	_, err := n.newDeviceSignIn(t, "")
	refusal(t, err, connect.CodeUnauthenticated, CodeTotpRequired)
	known, err := n.auth.SignInWithPassword(t.Context(), &authv1.SignInWithPasswordRequest{
		Password: ownerPassword, Device: mac,
		Credential: &authv1.DeviceCredential{DeviceId: first.GetDeviceId(), DeviceKey: first.GetDeviceKey()},
	})
	if err != nil || known.GetSignIn().GetNewDevice() {
		t.Fatalf("a known device needs no code: %v %v", known, err)
	}
	n.clock.Advance(30 * time.Second)
	if _, err := n.newDeviceSignIn(t, n.codeNow(t, secret)); err != nil {
		t.Fatal(err)
	}
}

func caseAWrongOrReusedTOTPCodeCountsTowardTheLock(t *testing.T) {
	n := newNode(t)
	_, code := n.enableTOTP(t, n.signUpOwner(t).GetTokens().GetAccessToken())
	var err error
	for _, c := range []string{otherCode(code), code, otherCode(code), code, otherCode(code)} {
		_, err = n.newDeviceSignIn(t, c)
	}
	refusal(t, err, connect.CodeResourceExhausted, CodeTooManyAttempts)
	if got := ApiErrorOf(err).GetRetryAfterSeconds(); got != 60 {
		t.Fatalf("retry after %v s", got)
	}
}

func caseRegeneratingRecoveryCodesInvalidatesTheOldOnes(t *testing.T) {
	n := newNode(t)
	first := n.signUpOwner(t)
	if len(first.GetRecoveryCodes()) != 10 {
		t.Fatalf("the first account's recovery codes: %v", first.GetRecoveryCodes())
	}
	set, err := n.auth.RegenerateRecoveryCodes(as(t.Context(), first.GetTokens().GetAccessToken()), nil)
	if err != nil || len(set.GetCodes()) != 10 {
		t.Fatalf("%v %v", set, err)
	}
	_, err = n.recover(t, first.GetRecoveryCodes()[0])
	refusal(t, err, connect.CodeUnauthenticated, CodeUnauthorized)
	in, err := n.recover(t, set.GetCodes()[0])
	if err != nil || in.GetRecoveryCodesLeft() != 9 {
		t.Fatalf("%v %v", in, err)
	}
}

func caseARecoveryCodeWorksOnceIgnoresCaseAndHyphensAndReportsCodesLeft(t *testing.T) {
	n := newNode(t)
	code := n.signUpOwner(t).GetRecoveryCodes()[0]
	in, err := n.recover(t, strings.ToLower(strings.ReplaceAll(code, "-", "")))
	if err != nil || in.GetRecoveryCodesLeft() != 9 || !in.GetSignIn().GetNewDevice() {
		t.Fatalf("%v %v", in, err)
	}
	_, err = n.recover(t, code)
	refusal(t, err, connect.CodeUnauthenticated, CodeUnauthorized)
}

func caseConcurrentUsesOfOneRecoveryCodeOneSucceeds(t *testing.T) {
	n := newNode(t)
	code := n.signUpOwner(t).GetRecoveryCodes()[0]
	var wg sync.WaitGroup
	errs := make([]error, 2)
	for i := range errs {
		wg.Go(func() { _, errs[i] = n.recover(t, code) })
	}
	wg.Wait()
	if (errs[0] == nil) == (errs[1] == nil) {
		t.Fatalf("want one success: %v", errs)
	}
}

func caseAWrongRecoveryCodeCountsTowardTheLock(t *testing.T) {
	n := newNode(t)
	n.signUpOwner(t)
	var err error
	for range 5 {
		_, err = n.recover(t, "AAAAA-AAAAA")
	}
	refusal(t, err, connect.CodeResourceExhausted, CodeTooManyAttempts)
	if got := ApiErrorOf(err).GetRetryAfterSeconds(); got != 60 {
		t.Fatalf("retry after %v s", got)
	}
}

func caseAMalformedRecoveryCodeIsTheRequestSchemaS(t *testing.T) {
	n := newNode(t)
	n.signUpOwner(t)
	_, err := n.recover(t, "not a code")
	refusal(t, err, connect.CodeInvalidArgument, CodeBadRequest)
	if issues := ApiErrorOf(err).GetIssues(); len(issues) != 1 || issues[0].GetMessage() != "validation.recoveryCode" {
		t.Fatalf("issues: %v", issues)
	}
}

func caseBoundsWritesAndReportsARollingRetryTimeWithoutBlockingAuthenticatedUnlockOrAnIssuedAssertion(t *testing.T) {
	n := newNode(t, noAddressLimit)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	p := n.addPasskey(t, token)
	issued := n.passkeyOptions(t)
	for range 59 {
		n.passkeyOptions(t)
	}
	_, err := n.auth.GetPasskeySignInOptions(t.Context(), nil)
	challengeLimited(t, err, 60)
	// Over the wire: 429, the code, and the retry time.
	if status, body := postJSON(t, n, "GetPasskeySignInOptions", "", "{}"); status != http.StatusTooManyRequests || !strings.Contains(body, CodeChallengeRateLimited) {
		t.Fatalf("%d %s", status, body)
	}
	if got := n.challenges(t); got != 60 {
		t.Fatalf("%d challenges stored", got)
	}
	if _, err := n.auth.GetUnlockOptions(as(t.Context(), token), nil); err != nil {
		t.Fatalf("unlock is not in the anonymous budget: %v", err)
	}
	if _, err := n.signInWithPasskey(t, p, issued, nil); err != nil {
		t.Fatalf("an issued challenge still works: %v", err)
	}
	n.clock.Advance(15 * time.Second)
	_, err = n.auth.GetPasskeySignInOptions(t.Context(), nil)
	challengeLimited(t, err, 45)
	n.clock.Advance(45 * time.Second)
	n.passkeyOptions(t)
}

func caseSharesTheAtomicBudgetAcrossServerInstancesAndRetainsItAfterRestart(t *testing.T) {
	n := newNode(t, noAddressLimit)
	n.signUpOwner(t)
	factors := n.svc.SecondFactors
	other := newNodeOn(t, n.pool, n.clock, factors, noAddressLimit)
	var wg sync.WaitGroup
	errs := make([]error, 80)
	for i := range errs {
		copyOf := n
		if i%2 == 1 {
			copyOf = other
		}
		wg.Go(func() { _, errs[i] = copyOf.auth.GetPasskeySignInOptions(t.Context(), nil) })
	}
	wg.Wait()
	ok := 0
	for _, err := range errs {
		if err == nil {
			ok++
		} else if codeOf(err) != CodeChallengeRateLimited {
			t.Fatal(err)
		}
	}
	if ok != 60 || n.challenges(t) != 60 {
		t.Fatalf("%d issued, %d stored", ok, n.challenges(t))
	}
	restarted := newNodeOn(t, n.pool, n.clock, factors, noAddressLimit)
	_, err := restarted.auth.GetPasskeySignInOptions(t.Context(), nil)
	challengeLimited(t, err, 60)
	n.clock.Advance(time.Minute)
	restarted.passkeyOptions(t)
}
