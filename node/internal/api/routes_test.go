package api

import (
	"context"
	"encoding/json"
	"fmt"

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
	peoplev1 "node/internal/gen/app/people/v1"
)

// The HTTP-level cases of apps/server/src/routes/{owner,auth,devices}.test.ts, carried by name
// (subtest names are the TypeScript names). Their service-level cases are node/internal/auth's.

func TestFirstRunOverTheAPI(t *testing.T) {
	t.Run("status before and after owner creation", firstRunCase1)
	t.Run("creates the owner and signs in on the first device", firstRunCase2)
	t.Run("no sign-up after the owner exists", firstRunCase3)
	t.Run("two concurrent creates: one 201, one 409", firstRunCase4)
	t.Run("weak and breached passwords are refused with i18n keys", firstRunCase5)
	t.Run("with requireSetupCode (embedded mode) a loopback request needs the code too", firstRunCase6)
	t.Run("a server listening beyond loopback asks loopback requests for the setup code too", firstRunCase7)
}

func firstRunCase1(t *testing.T) {
	n := newNode(t)
	before, err := n.auth.GetAuthStatus(t.Context(), &authv1.GetAuthStatusRequest{})
	if err != nil || before.GetHasOwner() || before.GetSetupCodeRequired() {
		t.Fatalf("before: %v %v (a loopback request to a loopback-only node needs no code)", before, err)
	}
	n.signUpOwner(t)
	after, err := n.auth.GetAuthStatus(t.Context(), &authv1.GetAuthStatusRequest{})
	if err != nil || !after.GetHasOwner() || after.GetSetupCodeRequired() {
		t.Fatalf("after: %v %v", after, err)
	}
}

func firstRunCase2(t *testing.T) {
	n := newNode(t)
	in := n.signUpOwner(t)
	if !in.GetNewDevice() || in.GetDeviceKey() == "" || in.GetTokens().GetAccessToken() == "" {
		t.Fatalf("%v", in)
	}
	list, err := n.devices.ListDevices(as(t.Context(), in.GetTokens().GetAccessToken()), &devicesv1.ListDevicesRequest{})
	if err != nil || len(list.GetDevices()) != 1 || list.GetDevices()[0].GetConfirmedAt() == "" {
		t.Fatalf("the first device is confirmed already: %v %v", list, err)
	}
}

func firstRunCase3(t *testing.T) {
	n := newNode(t)
	n.signUpOwner(t)
	_, err := n.auth.CreateFirstAccount(t.Context(), &authv1.CreateFirstAccountRequest{
		FullName: "B", PreferredName: "B", Email: "b@example.com", Timezone: "UTC", Password: ownerPassword, Device: mac,
	})
	if connect.CodeOf(err) != connect.CodeAlreadyExists || codeOf(err) != CodeOwnerExists {
		t.Fatalf("%v", err)
	}
}

func firstRunCase4(t *testing.T) {
	n := newNode(t)
	var wg sync.WaitGroup
	errs := make([]error, 2)
	for i := range errs {
		wg.Go(func() {
			_, errs[i] = n.auth.CreateFirstAccount(t.Context(), &authv1.CreateFirstAccountRequest{
				FullName: "A", PreferredName: "A", Email: "a@example.com", Timezone: "UTC", Password: ownerPassword, Device: mac,
			})
		})
	}
	wg.Wait()
	codes := []string{codeOf(errs[0]), codeOf(errs[1])}
	slices.Sort(codes)
	if codes[0] != "" || codes[1] != CodeOwnerExists {
		t.Fatalf("%q", codes)
	}
}

func firstRunCase5(t *testing.T) {
	n := newNode(t)
	for password, key := range map[string]string{"short": "validation.passwordTooShort", "password1234": "validation.passwordBreached"} {
		_, err := n.auth.CreateFirstAccount(t.Context(), &authv1.CreateFirstAccountRequest{
			FullName: "A", PreferredName: "A", Email: "a@example.com", Timezone: "UTC", Password: password, Device: mac,
		})
		body := ApiErrorOf(err)
		if connect.CodeOf(err) != connect.CodeInvalidArgument || body.GetCode() != CodeBadRequest ||
			len(body.GetIssues()) != 1 || body.GetIssues()[0].GetMessage() != key {
			t.Errorf("%q: %v", password, body)
		}
	}
}

func firstRunCase6(t *testing.T) {
	n := newNode(t, func(o *Options) {
		o.Services.Auth.RequireSetupCode = true
		o.Services.Auth.Setup = auth.NewSetupCode(time.Date(2026, 11, 22, 9, 0, 0, 0, time.UTC), nil)
	})
	status, err := n.auth.GetAuthStatus(t.Context(), &authv1.GetAuthStatusRequest{})
	if err != nil || !status.GetSetupCodeRequired() {
		t.Fatalf("%v %v", status, err)
	}
	_, err = n.auth.CreateFirstAccount(t.Context(), &authv1.CreateFirstAccountRequest{
		FullName: "A", PreferredName: "A", Email: "a@example.com", Timezone: "UTC", Password: ownerPassword, Device: mac,
	})
	if connect.CodeOf(err) != connect.CodePermissionDenied || codeOf(err) != CodeSetupCodeRequired {
		t.Fatalf("%v", err)
	}
}

func firstRunCase7(t *testing.T) {
	n := newNode(t, func(o *Options) { o.Services.Auth.LoopbackOnly = false })
	status, err := n.auth.GetAuthStatus(t.Context(), &authv1.GetAuthStatusRequest{})
	if err != nil || !status.GetSetupCodeRequired() {
		t.Fatalf("%v %v", status, err)
	}
}

func TestPasswordSignInOverTheAPI(t *testing.T) {
	t.Run("a known device signs in with the password; no notification", func(t *testing.T) {
		n := newNode(t)
		first := n.signUpOwner(t)
		again, err := n.auth.SignInWithPassword(t.Context(), &authv1.SignInWithPasswordRequest{
			Password: ownerPassword, Device: mac,
			Credential: &authv1.DeviceCredential{DeviceId: first.GetDeviceId(), DeviceKey: first.GetDeviceKey()},
		})
		if err != nil || again.GetSignIn().GetNewDevice() || again.GetSignIn().GetDeviceId() != first.GetDeviceId() || again.GetSignIn().GetDeviceKey() != "" {
			t.Fatalf("%v %v", again, err)
		}
	})
	t.Run("a wrong password is "+CodeUnauthorized+" and says nothing more", func(t *testing.T) {
		n := newNode(t)
		n.signUpOwner(t)
		_, err := n.auth.SignInWithPassword(t.Context(), &authv1.SignInWithPasswordRequest{Password: "wrong password here", Device: mac})
		body := ApiErrorOf(err)
		if connect.CodeOf(err) != connect.CodeUnauthenticated || body.GetCode() != CodeUnauthorized || len(body.GetIssues()) != 0 || body.RetryAfterSeconds != nil {
			t.Fatalf("%v", body)
		}
	})
}

func TestFailedAttemptLockOverTheAPI(t *testing.T) {
	t.Run("five wrong passwords lock for a minute", func(t *testing.T) {
		n := newNode(t)
		n.signUpOwner(t)
		var err error
		for range 5 {
			_, err = n.auth.SignInWithPassword(t.Context(), &authv1.SignInWithPasswordRequest{Password: "wrong password here", Device: mac})
		}
		body := ApiErrorOf(err)
		if connect.CodeOf(err) != connect.CodeResourceExhausted || body.GetCode() != CodeTooManyAttempts || body.GetRetryAfterSeconds() != 60 {
			t.Fatalf("%v", body)
		}
	})
}

func TestDevicesAndSessionsOverTheAPI(t *testing.T) {
	t.Run("sign-out revokes the session", func(t *testing.T) {
		n := newNode(t)
		in := n.signUpOwner(t)
		ctx := as(t.Context(), in.GetTokens().GetAccessToken())
		if _, err := n.auth.SignOut(ctx, &authv1.SignOutRequest{}); err != nil {
			t.Fatal(err)
		}
		if _, err := n.devices.ListDevices(ctx, &devicesv1.ListDevicesRequest{}); codeOf(err) != CodeUnauthorized {
			t.Fatalf("after sign-out: %v", err)
		}
	})
}

func TestRefreshOverTheAPI(t *testing.T) {
	t.Run("a refresh token gets new tokens once; another device or reuse is "+CodeUnauthorized, func(t *testing.T) {
		n := newNode(t)
		in := n.signUpOwner(t)
		cred := &authv1.DeviceCredential{DeviceId: in.GetDeviceId(), DeviceKey: in.GetDeviceKey()}
		res, err := n.auth.Refresh(t.Context(), &authv1.RefreshRequest{RefreshToken: in.GetTokens().GetRefreshToken(), Credential: cred})
		if err != nil || res.GetTokens().GetAccessToken() == in.GetTokens().GetAccessToken() {
			t.Fatalf("%v %v", res, err)
		}
		other := &authv1.DeviceCredential{DeviceId: "00000000-0000-4000-8000-000000000000", DeviceKey: in.GetDeviceKey()}
		if _, err := n.auth.Refresh(t.Context(), &authv1.RefreshRequest{RefreshToken: res.GetTokens().GetRefreshToken(), Credential: other}); codeOf(err) != CodeUnauthorized {
			t.Fatalf("another device: %v", err)
		}
		n.clock.Advance(2 * time.Minute) // past the reuse grace
		if _, err := n.auth.Refresh(t.Context(), &authv1.RefreshRequest{RefreshToken: in.GetTokens().GetRefreshToken(), Credential: cred}); codeOf(err) != CodeUnauthorized {
			t.Fatalf("reuse: %v", err)
		}
	})
}

func TestDevicesOverTheAPI(t *testing.T) {
	t.Run("revoking this device signs it out", devicesCase1)
	t.Run("revoking a device needs a recent sign-in", devicesCase2)
	t.Run("confirm marks it seen", devicesCase3)
	t.Run("listDevices shows revokedAt", devicesCase4)
	t.Run("an unknown device is 404", devicesCase5)
}

func devicesCase1(t *testing.T) {
	n, owner, _ := devicesSetup(t)
	ctx := as(t.Context(), owner.GetTokens().GetAccessToken())
	res, err := n.devices.RevokeDevice(ctx, &devicesv1.RevokeDeviceRequest{DeviceId: owner.GetDeviceId()})
	if err != nil || res.GetDevice().GetRevokedAt() == "" {
		t.Fatalf("%v %v", res, err)
	}
	if _, err := n.devices.ListDevices(ctx, &devicesv1.ListDevicesRequest{}); codeOf(err) != CodeUnauthorized {
		t.Fatalf("after revoking itself: %v", err)
	}
}

func devicesCase2(t *testing.T) {
	n, owner, phone := devicesSetup(t)
	n.clock.Advance(11 * time.Minute)
	ctx := as(t.Context(), owner.GetTokens().GetAccessToken())
	if _, err := n.devices.ListDevices(ctx, &devicesv1.ListDevicesRequest{}); err != nil {
		t.Fatalf("listing needs no recent sign-in: %v", err)
	}
	_, err := n.devices.RevokeDevice(ctx, &devicesv1.RevokeDeviceRequest{DeviceId: phone.GetDeviceId()})
	if connect.CodeOf(err) != connect.CodeUnauthenticated || codeOf(err) != CodeReauthRequired {
		t.Fatalf("%v", err)
	}
}

func devicesCase3(t *testing.T) {
	n, _, phone := devicesSetup(t)
	res, err := n.devices.ConfirmDevice(as(t.Context(), phone.GetTokens().GetAccessToken()), &devicesv1.ConfirmDeviceRequest{DeviceId: phone.GetDeviceId()})
	if err != nil || res.GetDevice().GetConfirmedAt() == "" {
		t.Fatalf("%v %v", res, err)
	}
}

func devicesCase4(t *testing.T) {
	n, owner, phone := devicesSetup(t)
	ctx := as(t.Context(), owner.GetTokens().GetAccessToken())
	if _, err := n.devices.RevokeDevice(ctx, &devicesv1.RevokeDeviceRequest{DeviceId: phone.GetDeviceId()}); err != nil {
		t.Fatal(err)
	}
	list, err := n.devices.ListDevices(ctx, &devicesv1.ListDevicesRequest{})
	if err != nil {
		t.Fatal(err)
	}
	for _, d := range list.GetDevices() {
		if d.GetId() == phone.GetDeviceId() && d.GetRevokedAt() == "" {
			t.Fatal("the revoked phone has no revokedAt")
		}
	}
}

func devicesCase5(t *testing.T) {
	n, owner, _ := devicesSetup(t)
	_, err := n.devices.RevokeDevice(as(t.Context(), owner.GetTokens().GetAccessToken()), &devicesv1.RevokeDeviceRequest{DeviceId: "00000000-0000-4000-8000-000000000000"})
	if connect.CodeOf(err) != connect.CodeNotFound || codeOf(err) != CodeNotFound {
		t.Fatalf("%v", err)
	}
}

// People over the API (ADR-0032): what node/internal/auth's TestPeople proves, through the codes
// clients see.
func TestPeopleOverTheAPI(t *testing.T) {
	n := newNode(t)
	owner := n.signUpOwner(t)
	ownerCtx := as(t.Context(), owner.GetTokens().GetAccessToken())
	inv, err := n.people.Invite(ownerCtx, &peoplev1.InviteRequest{Email: "member@example.com", Role: "member"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := n.people.Invite(ownerCtx, &peoplev1.InviteRequest{Email: "member@example.com", Role: "member"}); codeOf(err) != CodeAddressTaken {
		t.Fatalf("a second invitation for the address: %v", err)
	}
	joined, err := n.people.AcceptInvitation(t.Context(), &peoplev1.AcceptInvitationRequest{
		Token: inv.GetToken(), FullName: "Sam Member", PreferredName: "Sam", Password: "another long passphrase", Device: mac,
	})
	if err != nil || joined.GetPerson().GetRole() != "member" {
		t.Fatalf("accept: %v %v", joined, err)
	}
	if _, err := n.people.AcceptInvitation(t.Context(), &peoplev1.AcceptInvitationRequest{
		Token: inv.GetToken(), FullName: "Sam Member", PreferredName: "Sam", Password: "another long passphrase", Device: mac,
	}); codeOf(err) != CodeInvitationUnusable {
		t.Fatalf("a used invitation: %v", err)
	}
	memberCtx := as(t.Context(), joined.GetSignIn().GetTokens().GetAccessToken())
	if _, err := n.people.Invite(memberCtx, &peoplev1.InviteRequest{Email: "x@example.com", Role: "viewer"}); codeOf(err) != CodeForbidden {
		t.Fatalf("a member inviting: %v", err)
	}
	var ownerID string
	if err := n.svc.DB.QueryRow(t.Context(), `SELECT user_id::text FROM devices WHERE id = $1`, owner.GetDeviceId()).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	if _, err := n.people.ChangeRole(ownerCtx, &peoplev1.ChangeRoleRequest{PersonId: ownerID, Role: "admin"}); codeOf(err) != CodeLastOwner {
		t.Fatalf("lowering the last Owner: %v", err)
	}
	if _, err := n.people.RemovePerson(ownerCtx, &peoplev1.RemovePersonRequest{PersonId: joined.GetPerson().GetId()}); err != nil {
		t.Fatal(err)
	}
	if _, err := n.devices.ListDevices(memberCtx, &devicesv1.ListDevicesRequest{}); codeOf(err) != CodeUnauthorized {
		t.Fatalf("a removed person's session: %v", err)
	}
}

func TestRoleChangesRevokeOnlyInvitationsThatExceedTheNewRole(t *testing.T) {
	n := newNode(t)
	ctx := t.Context()
	owner := as(ctx, n.signUpOwner(t).GetTokens().GetAccessToken())

	invite := func(actor context.Context, email, role string) string {
		t.Helper()
		inv, err := n.people.Invite(actor, &peoplev1.InviteRequest{Email: email, Role: role})
		if err != nil {
			t.Fatalf("invite a %s: %v", role, err)
		}
		return inv.GetToken()
	}
	accept := func(token string) (*peoplev1.AcceptInvitationResponse, error) {
		return n.people.AcceptInvitation(ctx, &peoplev1.AcceptInvitationRequest{
			Token: token, FullName: "Invited Person", PreferredName: "Person",
			Password: "another long passphrase", Device: mac,
		})
	}
	second, err := accept(invite(owner, "other-owner@example.com", "owner"))
	if err != nil {
		t.Fatal(err)
	}
	secondCtx := as(ctx, second.GetSignIn().GetTokens().GetAccessToken())
	changeRole := func(role string) {
		t.Helper()
		result, err := n.people.ChangeRole(owner, &peoplev1.ChangeRoleRequest{
			PersonId: second.GetPerson().GetId(), Role: role,
		})
		if err != nil || result.GetPerson().GetRole() != role {
			t.Fatalf("change the inviter's role to %s: %v", role, err)
		}
	}

	ownerInvitation := invite(secondCtx, "future-owner@example.com", "owner")
	memberInvitation := invite(secondCtx, "new-member@example.com", "member")
	changeRole("admin")
	if _, err := accept(ownerInvitation); codeOf(err) != CodeInvitationUnusable {
		t.Fatalf("an Owner invitation survived the inviter's move to Admin: %v", err)
	}
	joined, err := accept(memberInvitation)
	if err != nil || joined.GetPerson().GetRole() != "member" {
		t.Fatalf("the Admin's Member invitation did not survive: %v", err)
	}

	viewerInvitation := invite(secondCtx, "new-viewer@example.com", "viewer")
	changeRole("viewer")
	changeRole("owner")
	if _, err := accept(viewerInvitation); codeOf(err) != CodeInvitationUnusable {
		t.Fatalf("reinstating the inviter restored an already revoked Viewer invitation: %v", err)
	}
	if _, err := accept(ownerInvitation); codeOf(err) != CodeInvitationUnusable {
		t.Fatalf("reinstating the inviter restored an already revoked Owner invitation: %v", err)
	}
}

// A request that breaks the schema's rules is refused with each issue's path and key.
func TestValidationIssuesCarryPathsAndKeys(t *testing.T) {
	n := newNode(t)
	_, err := n.auth.CreateFirstAccount(t.Context(), &authv1.CreateFirstAccountRequest{
		FullName: "", PreferredName: "A", Email: "not an address", Timezone: "UTC", Password: ownerPassword,
		Device: &authv1.DeviceInfo{Name: "A", Platform: "amiga", Locale: "en"},
	})
	body := ApiErrorOf(err)
	got := map[string]string{}
	for _, issue := range body.GetIssues() {
		got[strings.Join(issue.GetPath(), ".")] = issue.GetMessage()
	}
	want := map[string]string{
		"body.full_name": "validation.issue.too_small", "body.email": "validation.issue.invalid_format",
		"body.device.platform": "validation.issue.invalid_value",
	}
	if connect.CodeOf(err) != connect.CodeInvalidArgument || body.GetCode() != CodeBadRequest {
		t.Fatalf("%v", err)
	}
	for path, key := range want {
		if got[path] != key {
			t.Errorf("%s: %q, want %q (all: %v)", path, got[path], key, got)
		}
	}
}

// Ten sign-in attempts at once from one address, then one every six seconds; another address
// is unaffected; the answer says when to retry.
func TestSignInWorkIsLimitedPerAddress(t *testing.T) {
	n := newNode(t)
	n.signUpOwner(t)
	attempt := func() error {
		_, err := n.auth.SignInWithPassword(t.Context(), &authv1.SignInWithPasswordRequest{Password: "wrong password here", Device: mac})
		return err
	}
	var err error
	for i := 0; i < 11; i++ {
		err = attempt()
	}
	body := ApiErrorOf(err)
	if body.GetCode() != CodeRateLimited || body.GetRetryAfterSeconds() < 1 || connect.CodeOf(err) != connect.CodeResourceExhausted {
		t.Fatalf("the eleventh attempt: %v", err)
	}
	n.clock.Advance(6 * time.Second)
	if err := attempt(); codeOf(err) == CodeRateLimited {
		t.Fatal("no attempt free after six seconds")
	}
	limits := &RateLimiter{Burst: 1, Every: time.Minute, Now: n.clock.Now}
	if limits.Take("192.0.2.1") != 0 || limits.Take("192.0.2.1") == 0 || limits.Take("192.0.2.2") != 0 {
		t.Fatal("addresses are not limited separately")
	}
}

func TestTheLimiterTableHasAHardCap(t *testing.T) {
	c := &testClock{at: time.Unix(0, 0)}
	l := &RateLimiter{Burst: 10, Every: 6 * time.Second, Now: c.Now, MaxBuckets: 1000}
	for i := range 100_000 {
		l.Take(fmt.Sprintf("10.%d.%d.%d", i>>16&255, i>>8&255, i&255))
		if l.size() > 1000 {
			t.Fatalf("%d buckets after %d addresses", l.size(), i+1)
		}
	}
	// One eviction per new address once full: each insert does constant work, never a scan.
	if l.Evictions != 100_000-1000 {
		t.Fatalf("evictions %d, want one per insert past the cap", l.Evictions)
	}
}

func TestTheLimiterEvictsTheLeastRecentlyUsedBucket(t *testing.T) {
	c := &testClock{at: time.Unix(0, 0)}
	l := &RateLimiter{Burst: 1, Every: time.Minute, Now: c.Now, MaxBuckets: 2}
	l.Take("192.0.2.1") // used up
	l.Take("192.0.2.2")
	l.Take("192.0.2.1") // still refused, and now the most recently used
	l.Take("192.0.2.3") // evicts 192.0.2.2, not the client being refused
	if l.Take("192.0.2.1") == 0 {
		t.Fatal("the refused client got a new bucket")
	}
	if l.Resets != 1 { // 192.0.2.2 had used its one attempt
		t.Fatalf("resets %d", l.Resets)
	}
}

func TestSourceKeys(t *testing.T) {
	for _, tc := range []struct{ a, b string }{
		{"2001:db8:1:2::1", "2001:db8:1:2:ffff:eeee:dddd:cccc"}, // one /64: one bucket
		{"::ffff:192.0.2.7", "192.0.2.7"},                       // IPv4-mapped is IPv4
	} {
		if sourceKey(tc.a) != sourceKey(tc.b) {
			t.Errorf("%s and %s are different sources: %s, %s", tc.a, tc.b, sourceKey(tc.a), sourceKey(tc.b))
		}
	}
	if sourceKey("2001:db8:1:2::1") == sourceKey("2001:db8:1:3::1") || sourceKey("192.0.2.7") == sourceKey("192.0.2.8") {
		t.Fatal("different /64s or IPv4 addresses share a bucket")
	}
	c := &testClock{at: time.Unix(0, 0)}
	l := &RateLimiter{Burst: 1, Every: time.Minute, Now: c.Now}
	if l.Take("2001:db8:1:2::1") != 0 || l.Take("2001:db8:1:2::2") == 0 {
		t.Fatal("two addresses in one /64 do not share a bucket")
	}
}

func TestHealthRouteAnswersAsToday(t *testing.T) {
	for _, tc := range []struct {
		up     bool
		status int
		body   map[string]string
	}{
		{true, 200, map[string]string{"status": "ok", "database": "up", "version": "1.2.3"}},
		{false, 503, map[string]string{"status": CodeUnavailable, "database": "down", "version": "1.2.3"}},
	} {
		n := newNode(t, func(o *Options) {
			o.Services.System.Migrated = func(context.Context) bool { return tc.up }
		})
		get, _ := http.NewRequestWithContext(t.Context(), http.MethodGet, n.url+HealthPath, nil)
		resp, err := n.http.Do(get)
		if err != nil {
			t.Fatal(err)
		}
		raw, _ := io.ReadAll(resp.Body)
		_ = resp.Body.Close()
		var got map[string]string
		if err := json.Unmarshal(raw, &got); err != nil || resp.StatusCode != tc.status || !maps(got, tc.body) {
			t.Fatalf("%d %s", resp.StatusCode, raw)
		}
		if ct := resp.Header.Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
			t.Fatalf("content type %q", ct)
		}
	}
	n := newNode(t)
	req, _ := http.NewRequestWithContext(t.Context(), http.MethodPost, n.url+HealthPath, nil)
	resp, err := n.http.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusMethodNotAllowed {
		t.Fatalf("POST: %d", resp.StatusCode)
	}
}

func maps(a, b map[string]string) bool {
	if len(a) != len(b) {
		return false
	}
	for k, v := range a {
		if b[k] != v {
			return false
		}
	}
	return true
}

// devicesSetup is the owner on a Mac and on a phone (apps/server/src/routes/devices.test.ts).
func devicesSetup(t *testing.T) (*node, *authv1.SignIn, *authv1.SignIn) {
	n := newNode(t)
	owner := n.signUpOwner(t)
	phone, err := n.auth.SignInWithPassword(t.Context(), &authv1.SignInWithPasswordRequest{
		Password: ownerPassword, Device: &authv1.DeviceInfo{Name: "A test phone", Platform: "ios", Locale: "en"},
	})
	if err != nil {
		t.Fatal(err)
	}
	return n, owner, phone.GetSignIn()
}
