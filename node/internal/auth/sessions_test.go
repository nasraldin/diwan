package auth

import (
	"context"
	"errors"
	"strings"
	"sync"
	"testing"
	"time"
)

// The cases of apps/server/src/auth/sessions.test.ts, by name. "eventsStatus 200/401" there is
// live/not live here (Authenticate), and a stream closed with 4401 is a recorded close.

const day = 24 * time.Hour

// mustPair(t)(refresh) is the refreshed pair, or fails the test.
func mustPair(t *testing.T) func(*TokenPair, error) *TokenPair {
	return func(p *TokenPair, err error) *TokenPair {
		t.Helper()
		if err != nil || p == nil {
			t.Fatalf("refresh gave %v, %v", p, err)
		}
		return p
	}
}

func TestSessionServiceIssue(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	for _, c := range []struct {
		name string
		run  func(*testing.T, *env)
	}{
		{"stores only token hashes, with the platform's idle lock", testSessionServiceIssueStoresOnlyTokenHashesWithThePlatformSIdleLock},
		{"a new session revokes the device's previous one", testSessionServiceIssueANewSessionRevokesTheDeviceSPreviousOne},
	} {
		t.Run(c.name, func(t *testing.T) { c.run(t, e) })
	}
}

func TestSessionServiceRefresh(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	for _, c := range []struct {
		name string
		run  func(*testing.T, *env)
	}{
		{"refresh rotates both tokens", testSessionServiceRefreshRefreshRotatesBothTokens},
		{"refresh grace: the previous token within 60 s from the same device rotates again", testSessionServiceRefreshRefreshGraceThePreviousTokenWithin60SFromTheSameDeviceRotate},
		{"refresh reuse after 60 s revokes the session and closes its stream", testSessionServiceRefreshRefreshReuseAfter60SRevokesTheSessionAndClosesItsStream},
		{"refresh reuse with another device's credential revokes", testSessionServiceRefreshRefreshReuseWithAnotherDeviceSCredentialRevokes},
		{"refresh with the current token but another device's credential is 401", testSessionServiceRefreshRefreshWithTheCurrentTokenButAnotherDeviceSCredentialIs401},
		{"refresh from a revoked device is 401", testSessionServiceRefreshRefreshFromARevokedDeviceIs401},
		{"a refresh token expires after 30 days without use", testSessionServiceRefreshARefreshTokenExpiresAfter30DaysWithoutUse},
	} {
		t.Run(c.name, func(t *testing.T) { c.run(t, e) })
	}
}

func TestSessionServiceRevoke(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	for _, c := range []struct {
		name string
		run  func(*testing.T, *env)
	}{
		{"revoke and revokeDevice end the sessions and close their streams with 4401", testSessionServiceRevokeRevokeAndRevokeDeviceEndTheSessionsAndCloseTheirStreamsWith4},
		{"revokeDevice marks the device revoked, cuts its access token and its refresh", testSessionServiceRevokeRevokeDeviceMarksTheDeviceRevokedCutsItsAccessTokenAndItsRef},
		{"a device revoked by any path is cut off at once, even with its session row live", testSessionServiceRevokeADeviceRevokedByAnyPathIsCutOffAtOnceEvenWithItsSessionRowLi},
		{"with a caller's transaction, streams close only after it commits", testSessionServiceRevokeWithACallerSTransactionStreamsCloseOnlyAfterItCommits},
		{"a rolled-back revoke closes nothing and leaves the session working", testSessionServiceRevokeARolledBackRevokeClosesNothingAndLeavesTheSessionWorking},
	} {
		t.Run(c.name, func(t *testing.T) { c.run(t, e) })
	}
}

func TestConcurrentRefresh(t *testing.T) {
	e := newEnv(t)
	e.signUpOwner(t)
	for _, c := range []struct {
		name string
		run  func(*testing.T, *env)
	}{
		{"two parallel refreshes with the same token and device both succeed; the later pair is live", testConcurrentRefreshTwoParallelRefreshesWithTheSameTokenAndDeviceBothSucceedTheL},
	} {
		t.Run(c.name, func(t *testing.T) { c.run(t, e) })
	}
}

// The cases of decideAccess in apps/server/src/auth/hook.test.ts, by name.
func TestDecideAccess(t *testing.T) {
	now := time.Date(2026, 11, 22, 9, 0, 0, 0, time.UTC)
	at := func(minutesAgo float64) time.Time { return now.Add(-time.Duration(minutesAgo * float64(time.Minute))) }
	session := func(patch func(*Session)) *Session {
		s := &Session{ID: newID(), DeviceID: newID(), CreatedAt: at(5), LastActiveAt: at(1), AuthenticatedAt: at(5),
			ExpiresAt: at(-60 * 24), IdleLockMinutes: 30, AccessTokenHash: "a", AccessExpiresAt: at(-10),
			RefreshTokenHash: "r", RefreshedAt: at(5)}
		if patch != nil {
			patch(s)
		}
		return s
	}
	owner := Access{Kind: "owner"}
	stepUp := Access{Kind: "owner", StepUp: true}
	sessionRoute := Access{Kind: "session"}
	t.Run("lets anyone through a public route", func(t *testing.T) {
		if Decide(nil, now, Access{Kind: "public"}) != DecisionOK {
			t.Fatal("refused")
		}
	})
	revoked := at(1)
	for name, s := range map[string]*Session{
		"no session":              nil,
		"a revoked session":       session(func(s *Session) { s.RevokedAt = &revoked }),
		"an expired access token": session(func(s *Session) { s.AccessExpiresAt = at(0) }),
		"an expired session":      session(func(s *Session) { s.ExpiresAt = at(0) }),
	} {
		t.Run("refuses "+name, func(t *testing.T) {
			if Decide(s, now, owner) != DecisionUnauthorised || Decide(s, now, sessionRoute) != DecisionUnauthorised {
				t.Fatal("let in")
			}
		})
	}
	t.Run("locks owner routes once idle past the session's lock minutes, not session routes", func(t *testing.T) {
		if Decide(session(func(s *Session) { s.LastActiveAt = at(30) }), now, owner) != DecisionOK ||
			Decide(session(func(s *Session) { s.LastActiveAt = at(30.01) }), now, owner) != DecisionSessionLocked ||
			Decide(session(func(s *Session) { s.LastActiveAt = at(31) }), now, sessionRoute) != DecisionOK {
			t.Fatal("idle lock")
		}
	})
	t.Run("asks for recent authentication on step-up routes; the lock comes first", func(t *testing.T) {
		if Decide(session(func(s *Session) { s.AuthenticatedAt = at(10) }), now, stepUp) != DecisionOK ||
			Decide(session(func(s *Session) { s.AuthenticatedAt = at(10.01) }), now, stepUp) != DecisionReauthRequired ||
			Decide(session(func(s *Session) { s.AuthenticatedAt = at(11) }), now, owner) != DecisionOK ||
			Decide(session(func(s *Session) { s.AuthenticatedAt = at(40); s.LastActiveAt = at(31) }), now, stepUp) != DecisionSessionLocked {
			t.Fatal("step-up")
		}
	})
}

// stores only token hashes, with the platform's idle lock
func testSessionServiceIssueStoresOnlyTokenHashesWithThePlatformSIdleLock(t *testing.T, e *env) {
	in := e.signInNewDevice(t, DeviceInfo{Name: "Browser", Platform: "web", Locale: "en"})
	s := e.session(t, in.Session.ID)
	now := e.clock.Now()
	if s.AccessTokenHash != HashToken(in.Tokens.AccessToken) || s.RefreshTokenHash != HashToken(in.Tokens.RefreshToken) ||
		s.PreviousRefreshTokenHash != nil || s.IdleLockMinutes != 15 || !s.AuthenticatedAt.Equal(now) ||
		!s.AccessExpiresAt.Equal(now.Add(15*time.Minute)) || !s.ExpiresAt.Equal(now.Add(30*day)) {
		t.Fatalf("stored session %+v", s)
	}
	var row string
	_ = e.pool.QueryRow(t.Context(), `SELECT row_to_json(s)::text FROM sessions s WHERE id = $1`, in.Session.ID).Scan(&row)
	if strings.Contains(row, in.Tokens.AccessToken) || strings.Contains(row, in.Tokens.RefreshToken) {
		t.Fatal("a token is stored readable")
	}
	if !in.Tokens.RefreshExpiresAt.Equal(s.ExpiresAt) {
		t.Fatal("refreshExpiresAt is not the session's expiry")
	}
}

// a new session revokes the device's previous one
func testSessionServiceIssueANewSessionRevokesTheDeviceSPreviousOne(t *testing.T, e *env) {
	first := e.signInNewDevice(t, mac)
	_, second, _, err := e.svc.Sessions.Issue(t.Context(), first.Device.ID, "macos", nil)
	if err != nil {
		t.Fatal(err)
	}
	if e.live(t, first.Tokens.AccessToken) || !e.live(t, second.AccessToken) {
		t.Fatal("the earlier session is still live, or the new one is not")
	}
	if p, err := e.svc.Refresh(t.Context(), first.Tokens.RefreshToken, credentialOf(first)); p != nil || err != nil {
		t.Fatalf("the earlier refresh token still works: %v %v", p, err)
	}
}

// refresh rotates both tokens
func testSessionServiceRefreshRefreshRotatesBothTokens(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	e.clock.Advance(10 * time.Second)
	next := mustPair(t)(e.svc.Refresh(ctx, in.Tokens.RefreshToken, credentialOf(in)))
	if next.AccessToken == in.Tokens.AccessToken || next.RefreshToken == in.Tokens.RefreshToken ||
		!next.RefreshExpiresAt.Equal(e.clock.Now().Add(30*day)) {
		t.Fatal("not rotated")
	}
	if e.live(t, in.Tokens.AccessToken) || !e.live(t, next.AccessToken) {
		t.Fatal("old access token live or new one dead")
	}
	s := e.session(t, in.Session.ID)
	if s.RefreshTokenHash != HashToken(next.RefreshToken) || s.PreviousRefreshTokenHash == nil ||
		*s.PreviousRefreshTokenHash != HashToken(in.Tokens.RefreshToken) || !s.RefreshedAt.Equal(e.clock.Now()) ||
		// A refresh is neither activity nor a sign-in.
		!s.LastActiveAt.Equal(in.Session.LastActiveAt) || !s.AuthenticatedAt.Equal(in.Session.AuthenticatedAt) {
		t.Fatalf("stored %+v", s)
	}
}

// refresh grace: the previous token within 60 s from the same device rotates again
func testSessionServiceRefreshRefreshGraceThePreviousTokenWithin60SFromTheSameDeviceRotate(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	cred := credentialOf(in)
	lost := mustPair(t)(e.svc.Refresh(ctx, in.Tokens.RefreshToken, cred))
	e.clock.Advance(30 * time.Second)
	retried := mustPair(t)(e.svc.Refresh(ctx, in.Tokens.RefreshToken, cred))
	if retried.RefreshToken == lost.RefreshToken || !e.live(t, retried.AccessToken) || e.live(t, lost.AccessToken) {
		t.Fatal("grace rotation")
	}
	// The token retried with has had its one grace: it is two rotations old now.
	if p, err := e.svc.Refresh(ctx, in.Tokens.RefreshToken, cred); p != nil || err != nil {
		t.Fatal("a second grace")
	}
	e.clock.Advance(61 * time.Second)
	if _, err := e.svc.Refresh(ctx, lost.RefreshToken, cred); !errors.Is(err, ErrRefreshReused) {
		t.Fatalf("after the grace: %v", err)
	}
	if e.live(t, retried.AccessToken) {
		t.Fatal("the session survived reuse")
	}
}

// refresh reuse after 60 s revokes the session and closes its stream
func testSessionServiceRefreshRefreshReuseAfter60SRevokesTheSessionAndClosesItsStream(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	cred := credentialOf(in)
	next := mustPair(t)(e.svc.Refresh(ctx, in.Tokens.RefreshToken, cred))
	e.clock.Advance(61 * time.Second)
	if _, err := e.svc.Refresh(ctx, in.Tokens.RefreshToken, cred); !errors.Is(err, ErrRefreshReused) {
		t.Fatalf("reuse: %v", err)
	}
	if !e.streams.sessionClosed(in.Session.ID) || e.live(t, next.AccessToken) {
		t.Fatal("stream not closed or session live")
	}
	if p, _ := e.svc.Refresh(ctx, next.RefreshToken, cred); p != nil {
		t.Fatal("the revoked session still refreshes")
	}
}

// refresh reuse with another device's credential revokes
func testSessionServiceRefreshRefreshReuseWithAnotherDeviceSCredentialRevokes(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	other := e.signInNewDevice(t, DeviceInfo{Name: "Layla’s iPhone", Platform: "ios", Locale: "ar"})
	next := mustPair(t)(e.svc.Refresh(ctx, in.Tokens.RefreshToken, credentialOf(in)))
	e.clock.Advance(5 * time.Second)
	if _, err := e.svc.Refresh(ctx, in.Tokens.RefreshToken, credentialOf(other)); !errors.Is(err, ErrRefreshReused) {
		t.Fatalf("another device's credential: %v", err)
	}
	if e.live(t, next.AccessToken) || !e.live(t, other.Tokens.AccessToken) {
		t.Fatal("wrong session revoked")
	}
}

// refresh with the current token but another device's credential is 401
func testSessionServiceRefreshRefreshWithTheCurrentTokenButAnotherDeviceSCredentialIs401(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	other := e.signInNewDevice(t, DeviceInfo{Name: "Layla’s iPhone", Platform: "ios", Locale: "ar"})
	if p, err := e.svc.Refresh(ctx, in.Tokens.RefreshToken, credentialOf(other)); p != nil || err != nil {
		t.Fatal("another device refreshed")
	}
	if p, err := e.svc.Refresh(ctx, in.Tokens.RefreshToken, DeviceCredential{DeviceID: in.Device.ID, DeviceKey: other.DeviceKey}); p != nil || err != nil {
		t.Fatal("a wrong key refreshed")
	}
	if !e.live(t, in.Tokens.AccessToken) {
		t.Fatal("the session was revoked")
	}
	mustPair(t)(e.svc.Refresh(ctx, in.Tokens.RefreshToken, credentialOf(in)))
}

// refresh from a revoked device is 401
func testSessionServiceRefreshRefreshFromARevokedDeviceIs401(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	if _, err := setDeviceRevoked(ctx, e.pool, in.Device.ID, e.clock.Now()); err != nil {
		t.Fatal(err)
	}
	if p, err := e.svc.Refresh(ctx, in.Tokens.RefreshToken, credentialOf(in)); p != nil || err != nil {
		t.Fatal("a revoked device refreshed")
	}
}

// a refresh token expires after 30 days without use
func testSessionServiceRefreshARefreshTokenExpiresAfter30DaysWithoutUse(t *testing.T, e *env) {
	ctx := context.Background()
	used := e.signInNewDevice(t, mac)
	unused := e.signInNewDevice(t, mac)
	e.clock.Advance(20 * day)
	slid := mustPair(t)(e.svc.Refresh(ctx, used.Tokens.RefreshToken, credentialOf(used)))
	e.clock.Advance(10*day + time.Second)
	if p, _ := e.svc.Refresh(ctx, unused.Tokens.RefreshToken, credentialOf(unused)); p != nil {
		t.Fatal("an unused session outlived 30 days")
	}
	mustPair(t)(e.svc.Refresh(ctx, slid.RefreshToken, credentialOf(used)))
}

// revoke and revokeDevice end the sessions and close their streams with 4401
func testSessionServiceRevokeRevokeAndRevokeDeviceEndTheSessionsAndCloseTheirStreamsWith4(t *testing.T, e *env) {
	ctx := context.Background()
	a := e.signInNewDevice(t, mac)
	b := e.signInNewDevice(t, mac)
	if _, err := e.svc.Sessions.Revoke(ctx, a.Session.ID, nil); err != nil {
		t.Fatal(err)
	}
	if !e.streams.sessionClosed(a.Session.ID) || e.live(t, a.Tokens.AccessToken) {
		t.Fatal("revoke")
	}
	if _, err := e.svc.Sessions.RevokeDevice(ctx, b.Device.ID, nil); err != nil {
		t.Fatal(err)
	}
	if !e.streams.deviceClosed(b.Device.ID) || e.live(t, b.Tokens.AccessToken) {
		t.Fatal("revokeDevice")
	}
}

// revokeDevice marks the device revoked, cuts its access token and its refresh
func testSessionServiceRevokeRevokeDeviceMarksTheDeviceRevokedCutsItsAccessTokenAndItsRef(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	if _, err := e.svc.Sessions.RevokeDevice(ctx, in.Device.ID, nil); err != nil {
		t.Fatal(err)
	}
	if d := e.device(t, in.Device.ID); d.RevokedAt == nil || !d.RevokedAt.Equal(e.clock.Now()) {
		t.Fatal("not revoked now")
	}
	if e.live(t, in.Tokens.AccessToken) {
		t.Fatal("access token live")
	}
	if p, _ := e.svc.Refresh(ctx, in.Tokens.RefreshToken, credentialOf(in)); p != nil {
		t.Fatal("refresh works")
	}
}

// a device revoked by any path is cut off at once, even with its session row live
func testSessionServiceRevokeADeviceRevokedByAnyPathIsCutOffAtOnceEvenWithItsSessionRowLi(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	if !e.live(t, in.Tokens.AccessToken) {
		t.Fatal("not live")
	}
	if _, err := setDeviceRevoked(ctx, e.pool, in.Device.ID, e.clock.Now()); err != nil {
		t.Fatal(err)
	}
	if state, _ := e.svc.Sessions.State(ctx, in.Session.ID); e.live(t, in.Tokens.AccessToken) || state != SessionEnded {
		t.Fatal("still live")
	}
}

// with a caller's transaction, streams close only after it commits
func testSessionServiceRevokeWithACallerSTransactionStreamsCloseOnlyAfterItCommits(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	tx, err := e.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	after, err := e.svc.Sessions.Revoke(ctx, in.Session.ID, tx)
	if err != nil {
		t.Fatal(err)
	}
	if e.streams.sessionClosed(in.Session.ID) {
		t.Fatal("closed before commit")
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	if e.streams.sessionClosed(in.Session.ID) {
		t.Fatal("closed before afterCommit ran")
	}
	after()
	after() // once only
	if !e.streams.sessionClosed(in.Session.ID) {
		t.Fatal("afterCommit did not close")
	}
}

// a rolled-back revoke closes nothing and leaves the session working
func testSessionServiceRevokeARolledBackRevokeClosesNothingAndLeavesTheSessionWorking(t *testing.T, e *env) {
	ctx := context.Background()
	in := e.signInNewDevice(t, mac)
	tx, err := e.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := e.svc.Sessions.RevokeDevice(ctx, in.Device.ID, tx); err != nil {
		t.Fatal(err)
	}
	_ = tx.Rollback(ctx)
	if e.streams.deviceClosed(in.Device.ID) || !e.live(t, in.Tokens.AccessToken) {
		t.Fatal("a rolled-back revoke had an effect")
	}
}

// two parallel refreshes with the same token and device both succeed; the later pair is live
func testConcurrentRefreshTwoParallelRefreshesWithTheSameTokenAndDeviceBothSucceedTheL(t *testing.T, e *env) {
	in := e.signInNewDevice(t, mac)
	cred := credentialOf(in)
	pairs := make([]*TokenPair, 2)
	var wg sync.WaitGroup
	for i := range pairs {
		wg.Go(func() {
			p, err := e.svc.Refresh(context.Background(), in.Tokens.RefreshToken, cred)
			if err == nil {
				pairs[i] = p
			}
		})
	}
	wg.Wait()
	if pairs[0] == nil || pairs[1] == nil {
		t.Fatalf("a refresh failed: %v", pairs)
	}
	live := 0
	var livePair *TokenPair
	for _, p := range pairs {
		if e.live(t, p.AccessToken) {
			live++
			livePair = p
		}
	}
	s := e.session(t, in.Session.ID)
	if live != 1 || s.RevokedAt != nil || s.RefreshTokenHash != HashToken(livePair.RefreshToken) {
		t.Fatalf("%d live pairs, session %+v", live, s)
	}
}
