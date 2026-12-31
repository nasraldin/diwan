package api

import (
	"context"
	"errors"
	"io"
	"net/http"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"github.com/jackc/pgx/v5/pgxpool"

	"node/internal/auth"
	"node/internal/events"
	authv1 "node/internal/gen/app/auth/v1"
	devicesv1 "node/internal/gen/app/devices/v1"
	domainv1 "node/internal/gen/app/domain/v1"
	eventsv1 "node/internal/gen/app/events/v1"
	"node/internal/gen/app/events/v1/eventsv1connect"
	peoplev1 "node/internal/gen/app/people/v1"
)

// The cases of apps/server/src/routes/events.test.ts, carried by name, over Connect: the stream is
// a server stream here, not a WebSocket, so the close codes are the stream's ending errors
// (4401 is CodeUnauthorized, 4423 CodeSessionLocked). The DIW-959 cases add a second copy of the node.

// testHeartbeat keeps the session checks quick in the tests.
const testHeartbeat = 150 * time.Millisecond

// eventNode is the API with the event log, its notifier listening, and the streams registered
// with the sessions, so ending a session closes its streams.
type eventNode struct {
	*node
	log      *events.Log
	streams  *StreamRegistry
	events   eventsv1connect.EventServiceClient
	notifier *events.Notifier
	server   *EventServer
}

func newEventNode(t *testing.T) *eventNode {
	t.Helper()
	return newEventNodeOn(t, database(t), &testClock{at: time.Date(2026, 11, 22, 9, 0, 0, 0, time.UTC)})
}

// newEventNodeOn is a copy of the node over this database, with its own pool and listener.
func newEventNodeOn(t *testing.T, pool *pgxpool.Pool, clock *testClock) *eventNode {
	t.Helper()
	e := &eventNode{log: &events.Log{DB: pool}, streams: &StreamRegistry{}}
	e.notifier = &events.Notifier{Connect: events.ListenOn(pool)}
	ctx, stop := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() { defer close(done); _ = e.notifier.Run(ctx) }()
	t.Cleanup(func() { stop(); <-done })
	select {
	case <-e.notifier.Ready():
	case <-time.After(30 * time.Second):
		t.Fatal("the notifier did not listen")
	}
	e.node = newNodeOn(t, pool, clock, testFactors(t), func(o *Options) {
		o.Guard.AllowedOrigins = []string{testOrigin}
		svc := o.Services.Auth.Auth
		svc.Sessions.Streams = e.streams
		svc.Events = AuthEvents{Log: e.log}
		e.server = &EventServer{Log: e.log, Notifier: e.notifier, Sessions: svc.Sessions, Streams: e.streams, Heartbeat: testHeartbeat}
		o.Services.Events = e.server
	})
	e.events = eventsv1connect.NewEventServiceClient(connect.NewClient(connecthttp.NewTransport(e.http, e.url)))
	return e
}

// otherCopy is a second copy of the node on the same database: its own pool, listener and
// streams, as two API processes behind one address.
func (e *eventNode) otherCopy(t *testing.T) *eventNode {
	t.Helper()
	pool, err := pgxpool.NewWithConfig(t.Context(), e.pool.Config().Copy())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return newEventNodeOn(t, pool, e.clock)
}

// appendDevices appends n device.updated events, one transaction each.
func (e *eventNode) appendDevices(t *testing.T, n int, name string) {
	t.Helper()
	for range n {
		if _, err := e.log.Append(t.Context(), nil, events.Event{Type: "device.updated", Payload: &domainv1.Device{
			Id: "00000000-0000-4000-8000-000000000002", Name: name, Platform: "macos", Locale: "en",
			LastSeenAt: "2026-11-07T11:13:00.000Z", CreatedAt: "2026-11-07T11:13:00.000Z",
		}}); err != nil {
			t.Fatal(err)
		}
	}
}

// reader is an open stream and what it has received.
type reader struct {
	stream eventsv1connect.EventServiceStreamEventsClientStream
	cancel context.CancelFunc
	frames chan *eventsv1.StreamEventsResponse
	done   chan error
}

func (e *eventNode) open(t *testing.T, token string, after int64) *reader {
	t.Helper()
	ctx, cancel := context.WithCancel(as(context.Background(), token))
	stream, err := e.events.StreamEvents(ctx, &eventsv1.StreamEventsRequest{After: after})
	if err != nil {
		cancel()
		t.Fatal(err)
	}
	r := &reader{stream: stream, cancel: cancel, frames: make(chan *eventsv1.StreamEventsResponse, 4096), done: make(chan error, 1)}
	go func() {
		for {
			f, err := stream.Receive()
			if err != nil {
				r.done <- err
				return
			}
			r.frames <- f
		}
	}()
	t.Cleanup(func() { cancel(); _ = stream.Close() })
	return r
}

// next is the next frame other than a heartbeat.
func (r *reader) next(t *testing.T) *eventsv1.StreamEventsResponse {
	t.Helper()
	deadline := time.After(30 * time.Second)
	for {
		select {
		case f := <-r.frames:
			if f.GetHeartbeat() == nil {
				return f
			}
		case err := <-r.done:
			t.Fatalf("the stream ended: %v", err)
		case <-deadline:
			t.Fatal("no frame within 30 s")
		}
	}
}

// eventsUntilCaughtUp reads events up to the caught_up marker and returns their seqs and the
// marker's lastSeq.
func (r *reader) eventsUntilCaughtUp(t *testing.T) ([]int64, int64) {
	t.Helper()
	var seqs []int64
	for {
		f := r.next(t)
		if c := f.GetCaughtUp(); c != nil {
			return seqs, c.GetLastSeq()
		}
		seqs = append(seqs, int64(f.GetEvent().GetSeq()))
	}
}

// liveEvents reads n events after caught_up.
func (r *reader) liveEvents(t *testing.T, n int) []int64 {
	t.Helper()
	var seqs []int64
	for len(seqs) < n {
		f := r.next(t)
		if f.GetEvent() == nil {
			t.Fatalf("expected an event, got %v", f)
		}
		seqs = append(seqs, int64(f.GetEvent().GetSeq()))
	}
	return seqs
}

// ended is the error the stream ended with.
func (r *reader) ended(t *testing.T) error {
	t.Helper()
	select {
	case err := <-r.done:
		return err
	case <-time.After(30 * time.Second):
		t.Fatal("the stream did not end within 30 s")
	}
	return nil
}

func upTo(from, to int64) []int64 {
	var out []int64
	for i := from; i <= to; i++ {
		out = append(out, i)
	}
	return out
}

func TestTheEventStream(t *testing.T) {
	t.Run("replays the log, says caught_up, then streams new events live", streamCase1)
	t.Run("delivers every event in seq order to several clients during a burst", streamCase2)
	t.Run("resumes after a disconnect from the last seq received, without repeats or gaps", streamCase3)
	t.Run("starts from the beginning when after is left out", streamCase4)
	t.Run("sends a heartbeat while the log is quiet", streamCase5)
}

func streamCase1(t *testing.T) {
	e := newEventNode(t)
	token := e.signUpOwner(t).GetTokens().GetAccessToken()
	e.appendDevices(t, 3, "before")
	r := e.open(t, token, 0)
	replayed, last := r.eventsUntilCaughtUp(t)
	if !slices.Equal(replayed, []int64{1, 2, 3}) || last != 3 {
		t.Fatalf("replayed %v, caught up at %d", replayed, last)
	}
	e.appendDevices(t, 2, "live")
	if live := r.liveEvents(t, 2); !slices.Equal(live, []int64{4, 5}) {
		t.Fatalf("live %v", live)
	}
}

func streamCase2(t *testing.T) {
	e := newEventNode(t)
	token := e.signUpOwner(t).GetTokens().GetAccessToken()
	readers := []*reader{e.open(t, token, 0), e.open(t, token, 0), e.open(t, token, 0)}
	for _, r := range readers {
		r.eventsUntilCaughtUp(t)
	}
	// A burst from several writers at once: every client sees every event, once, in seq order.
	const writers, each = 5, 20
	var wg sync.WaitGroup
	for range writers {
		wg.Go(func() { e.appendDevices(t, each, "burst") })
	}
	wg.Wait()
	for i, r := range readers {
		if got := r.liveEvents(t, writers*each); !slices.Equal(got, upTo(1, writers*each)) {
			t.Fatalf("client %d: %v", i, got)
		}
	}
}

func streamCase3(t *testing.T) {
	e := newEventNode(t)
	token := e.signUpOwner(t).GetTokens().GetAccessToken()
	e.appendDevices(t, 4, "before")
	first := e.open(t, token, 0)
	seen, _ := first.eventsUntilCaughtUp(t)
	first.cancel()
	_ = first.ended(t)
	e.appendDevices(t, 3, "while away")
	again := e.open(t, token, seen[len(seen)-1])
	replayed, last := again.eventsUntilCaughtUp(t)
	if !slices.Equal(replayed, []int64{5, 6, 7}) || last != 7 {
		t.Fatalf("resumed with %v (caught up at %d): repeats or gaps", replayed, last)
	}
}

func streamCase4(t *testing.T) {
	e := newEventNode(t)
	token := e.signUpOwner(t).GetTokens().GetAccessToken()
	e.appendDevices(t, 2, "d")
	stream, err := e.events.StreamEvents(as(t.Context(), token), &eventsv1.StreamEventsRequest{})
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = stream.Close() }()
	f, err := stream.Receive()
	if err != nil || f.GetEvent().GetSeq() != 1 {
		t.Fatalf("%v %v", f, err)
	}
}

func streamCase5(t *testing.T) {
	e := newEventNode(t)
	token := e.signUpOwner(t).GetTokens().GetAccessToken()
	r := e.open(t, token, 0)
	r.eventsUntilCaughtUp(t)
	select {
	case f := <-r.frames:
		if f.GetHeartbeat() == nil || f.GetHeartbeat().GetLastSeq() != 0 {
			t.Fatalf("%v", f)
		}
	case err := <-r.done:
		t.Fatal(err)
	case <-time.After(10 * testHeartbeat):
		t.Fatal("no heartbeat")
	}
}

func TestSessionExpiryDuringContinuousLiveEvents(t *testing.T) {
	e := newEventNode(t)
	token := e.signUpOwner(t).GetTokens().GetAccessToken()
	r := e.open(t, token, 0)
	r.eventsUntilCaughtUp(t)
	e.appendDevices(t, 1, "first")
	r.liveEvents(t, 1)
	e.clock.Advance(400 * 24 * time.Hour)
	// Keep writing faster than the heartbeat. Expiration must still close
	// the stream even when its event log never has a quiet interval.
	writes := time.NewTicker(testHeartbeat / 10)
	defer writes.Stop()
	deadline := time.After(5 * testHeartbeat)
	for {
		select {
		case <-writes.C:
			e.appendDevices(t, 1, "busy")
		case err := <-r.done:
			if codeOf(err) != CodeUnauthorized {
				t.Fatalf("expected expired session, got %v", err)
			}
			return
		case <-deadline:
			t.Fatal("events kept an expired session alive")
		}
	}
}

func TestACursorPastTheEndOfTheLog(t *testing.T) {
	t.Run("is refused before the stream starts with cursor_ahead", func(t *testing.T) {
		e := newEventNode(t)
		token := e.signUpOwner(t).GetTokens().GetAccessToken()
		e.appendDevices(t, 1, "d")
		r := e.open(t, token, 5)
		err := r.ended(t)
		if connect.CodeOf(err) != connect.CodeAborted || codeOf(err) != CodeCursorAhead {
			t.Fatalf("%v", err)
		}
	})
	t.Run("is answered over HTTP with 409 cursor_ahead", func(t *testing.T) {
		e := newEventNode(t)
		token := e.signUpOwner(t).GetTokens().GetAccessToken()
		req, _ := http.NewRequestWithContext(t.Context(), http.MethodPost, e.url+eventsv1connect.EventServiceListEventsProcedure, strings.NewReader(`{"after":"9"}`))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+token)
		res, err := e.http.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		body, _ := io.ReadAll(res.Body)
		_ = res.Body.Close()
		if res.StatusCode != http.StatusConflict || !strings.Contains(string(body), CodeCursorAhead) {
			t.Fatalf("%d %s", res.StatusCode, body)
		}
	})
}

func TestLiveDeliveryWhenTheListenerConnectionDrops(t *testing.T) {
	t.Run("reconnects and still delivers what was written meanwhile", func(t *testing.T) {
		e := newEventNode(t)
		token := e.signUpOwner(t).GetTokens().GetAccessToken()
		r := e.open(t, token, 0)
		r.eventsUntilCaughtUp(t)
		// End every listening connection of the database: the notifier's.
		var ended int
		if err := e.pool.QueryRow(t.Context(), `SELECT count(*) FILTER (WHERE pg_terminate_backend(pid)) FROM pg_stat_activity WHERE datname = current_database() AND query ILIKE 'LISTEN%'`).Scan(&ended); err != nil || ended != 1 {
			t.Fatalf("ended %d listening connections: %v", ended, err)
		}
		e.appendDevices(t, 2, "while the listener was down")
		if got := r.liveEvents(t, 2); !slices.Equal(got, []int64{1, 2}) {
			t.Fatalf("%v", got)
		}
	})
}

func TestListEvents(t *testing.T) {
	t.Run("answers 500 internal, never a partial page, when a stored event breaks its contract", listEventsCase1)
	t.Run("pages the same log over HTTP", listEventsCase2)
	t.Run("needs a signed-in, unlocked session", listEventsCase3)
}

func listEventsCase1(t *testing.T) {
	e := newEventNode(t)
	token := e.signUpOwner(t).GetTokens().GetAccessToken()
	e.appendDevices(t, 1, "fine")
	if _, err := e.pool.Exec(t.Context(), `UPDATE event_log_head SET seq = 2 WHERE id = 1`); err != nil {
		t.Fatal(err)
	}
	if _, err := e.pool.Exec(t.Context(), `INSERT INTO events (seq, type, payload) VALUES (2, 'device.updated', '{"id":"broken"}')`); err != nil {
		t.Fatal(err)
	}
	page, err := e.events.ListEvents(as(t.Context(), token), &eventsv1.ListEventsRequest{})
	if connect.CodeOf(err) != connect.CodeInternal || codeOf(err) != CodeInternal || page != nil {
		t.Fatalf("%v %v", page, err)
	}
}

func listEventsCase2(t *testing.T) {
	e := newEventNode(t)
	token := e.signUpOwner(t).GetTokens().GetAccessToken()
	e.appendDevices(t, 3, "d")
	limit := int32(2)
	first, err := e.events.ListEvents(as(t.Context(), token), &eventsv1.ListEventsRequest{Limit: &limit})
	if err != nil || len(first.GetEvents()) != 2 || first.GetLastSeq() != 2 || !first.GetHasMore() {
		t.Fatalf("%v %v", first, err)
	}
	rest, err := e.events.ListEvents(as(t.Context(), token), &eventsv1.ListEventsRequest{After: first.GetLastSeq()})
	if err != nil || len(rest.GetEvents()) != 1 || rest.GetEvents()[0].GetSeq() != 3 || rest.GetHasMore() {
		t.Fatalf("%v %v", rest, err)
	}
}

func listEventsCase3(t *testing.T) {
	e := newEventNode(t)
	_, err := e.events.ListEvents(t.Context(), &eventsv1.ListEventsRequest{})
	if codeOf(err) != CodeUnauthorized {
		t.Fatalf("%v", err)
	}
	r := e.open(t, "not-a-token", 0)
	if err := r.ended(t); codeOf(err) != CodeUnauthorized {
		t.Fatalf("stream: %v", err)
	}
}

func TestSessionChecksOnAnOpenStream(t *testing.T) {
	t.Run("an open stream ends locked (CodeSessionLocked) once the session idles past its lock", func(t *testing.T) {
		e := newEventNode(t)
		token := e.signUpOwner(t).GetTokens().GetAccessToken()
		r := e.open(t, token, 0)
		r.eventsUntilCaughtUp(t)
		e.clock.Advance(time.Duration(auth.IdleLockMinutes["macos"]+1) * time.Minute)
		if err := r.ended(t); codeOf(err) != CodeSessionLocked {
			t.Fatalf("%v", err)
		}
	})
	t.Run("an open stream ends signed out (CodeUnauthorized) once the session expires", func(t *testing.T) {
		e := newEventNode(t)
		token := e.signUpOwner(t).GetTokens().GetAccessToken()
		r := e.open(t, token, 0)
		r.eventsUntilCaughtUp(t)
		e.clock.Advance(400 * 24 * time.Hour)
		if err := r.ended(t); codeOf(err) != CodeUnauthorized {
			t.Fatalf("%v", err)
		}
	})
	t.Run("an open stream ends signed out (CodeUnauthorized) at the next heartbeat once its device is revoked by any path", func(t *testing.T) {
		e := newEventNode(t)
		in := e.signUpOwner(t)
		r := e.open(t, in.GetTokens().GetAccessToken(), 0)
		r.eventsUntilCaughtUp(t)
		// Not through the API: the registry is not told, the heartbeat's check finds it.
		if _, err := e.pool.Exec(t.Context(), `UPDATE devices SET revoked_at = now() WHERE id = $1`, in.GetDeviceId()); err != nil {
			t.Fatal(err)
		}
		if err := r.ended(t); codeOf(err) != CodeUnauthorized {
			t.Fatalf("%v", err)
		}
	})
	t.Run("revoking its device ends its streams at once, not at the next heartbeat", func(t *testing.T) {
		e := newEventNode(t)
		e.server.Heartbeat = time.Hour // no heartbeat, no check: only the revoke can end it
		in := e.signUpOwner(t)
		token := in.GetTokens().GetAccessToken()
		r := e.open(t, token, 0)
		r.eventsUntilCaughtUp(t)
		if _, err := e.devices.RevokeDevice(as(t.Context(), token), &devicesv1.RevokeDeviceRequest{DeviceId: in.GetDeviceId()}); err != nil {
			t.Fatal(err)
		}
		if err := r.ended(t); codeOf(err) != CodeUnauthorized {
			t.Fatalf("%v", err)
		}
		waitFor(t, func() bool { return e.streams.Len() == 0 }, "the stream was not removed from the registry")
	})
}

func TestDeviceRevocationKeepsTheSessionAndStreamWhenTheEventCannotCommit(t *testing.T) {
	e := newEventNode(t)
	e.server.Heartbeat = time.Hour
	in := e.signUpOwner(t)
	token := in.GetTokens().GetAccessToken()
	ctx := as(t.Context(), token)
	r := e.open(t, token, 0)
	_, before := r.eventsUntilCaughtUp(t)
	request := &devicesv1.RevokeDeviceRequest{DeviceId: in.GetDeviceId()}

	if _, err := e.pool.Exec(ctx, `ALTER TABLE events ADD CONSTRAINT refuse_device_update CHECK (type <> 'device.updated') NOT VALID`); err != nil {
		t.Fatal(err)
	}
	if _, err := e.devices.RevokeDevice(ctx, request); connect.CodeOf(err) != connect.CodeInternal {
		t.Fatalf("revoke with event log refusal: %v", err)
	}
	if _, err := e.devices.ListDevices(ctx, &devicesv1.ListDevicesRequest{}); err != nil {
		t.Fatalf("the failed revoke ended the session: %v", err)
	}
	if head, err := e.log.Head(ctx); err != nil || head != before {
		t.Fatalf("event cursor after rollback: %d, %v", head, err)
	}

	if _, err := e.pool.Exec(ctx, `ALTER TABLE events DROP CONSTRAINT refuse_device_update`); err != nil {
		t.Fatal(err)
	}
	e.appendDevices(t, 1, "After the rolled-back revocation")
	if got := r.liveEvents(t, 1); !slices.Equal(got, []int64{before + 1}) {
		t.Fatalf("the stream missed the next event: %v", got)
	}
	if _, err := e.devices.RevokeDevice(ctx, request); err != nil {
		t.Fatalf("retry device revocation: %v", err)
	}
	if err := r.ended(t); codeOf(err) != CodeUnauthorized {
		t.Fatalf("the stream did not end on committed revocation: %v", err)
	}
}

func TestRemovingMemberKeepsAccessAndTwoStepIfTheirCredentialsCannotBeDeleted(t *testing.T) {
	e := newEventNode(t)
	e.server.Heartbeat = time.Hour
	ctx := t.Context()
	owner := as(ctx, e.signUpOwner(t).GetTokens().GetAccessToken())
	const email = "member@example.com"
	const password = "a different long passphrase"
	invitation, err := e.people.Invite(owner, &peoplev1.InviteRequest{Email: email, Role: "member"})
	if err != nil {
		t.Fatal(err)
	}
	joined, err := e.people.AcceptInvitation(ctx, &peoplev1.AcceptInvitationRequest{
		Token: invitation.GetToken(), FullName: "Sam Member", PreferredName: "Sam", Password: password, Device: mac,
	})
	if err != nil {
		t.Fatal(err)
	}
	token := joined.GetSignIn().GetTokens().GetAccessToken()
	member := as(ctx, token)
	e.enableTOTP(t, token)
	r := e.open(t, token, 0)
	_, before := r.eventsUntilCaughtUp(t)
	request := &peoplev1.RemovePersonRequest{PersonId: joined.GetPerson().GetId()}

	// Fail the removal at its last credential deletion, after it has changed the devices and sessions.
	if _, err := e.pool.Exec(ctx, `CREATE TABLE retained_totp (id uuid REFERENCES secrets (id))`); err != nil {
		t.Fatal(err)
	}
	insert, err := e.pool.Exec(ctx, `INSERT INTO retained_totp SELECT id FROM secrets WHERE purpose = 'totp'`)
	if err != nil || insert.RowsAffected() != 1 {
		t.Fatalf("retain the member's active two-step secret: %v", err)
	}

	if _, err := e.people.RemovePerson(owner, request); connect.CodeOf(err) != connect.CodeInternal {
		t.Fatalf("remove with a referenced credential: %v", err)
	}
	if _, err := e.devices.ListDevices(member, &devicesv1.ListDevicesRequest{}); err != nil {
		t.Fatalf("the failed removal revoked the member's session: %v", err)
	}
	if _, err := e.auth.SignInWithPassword(ctx, &authv1.SignInWithPasswordRequest{
		Email: email, Password: password, Device: imac,
	}); codeOf(err) != CodeTotpRequired {
		t.Fatalf("the failed removal changed the member's two-step sign-in: %v", err)
	}
	e.appendDevices(t, 1, "After the rolled-back removal")
	if got := r.liveEvents(t, 1); !slices.Equal(got, []int64{before + 1}) {
		t.Fatalf("the member's stream missed the next event: %v", got)
	}

	if _, err := e.pool.Exec(ctx, `DROP TABLE retained_totp`); err != nil {
		t.Fatal(err)
	}
	if _, err := e.people.RemovePerson(owner, request); err != nil {
		t.Fatalf("retry removing the member: %v", err)
	}
	if err := r.ended(t); codeOf(err) != CodeUnauthorized {
		t.Fatalf("the successful removal did not close the member's stream: %v", err)
	}
}

func waitFor(t *testing.T, ok func() bool, msg string) {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for !ok() {
		if time.Now().After(deadline) {
			t.Fatal(msg)
		}
		time.Sleep(10 * time.Millisecond)
	}
}

// DIW-959: with several copies of the node on one database, a stream on one copy sees what any
// copy appends, in order, with no gaps; a copy that stops takes only its own streams with it.
func TestSeveralCopiesOfTheNode(t *testing.T) {
	t.Run("a stream from one API copy sees an event appended by another", func(t *testing.T) {
		a := newEventNode(t)
		token := a.signUpOwner(t).GetTokens().GetAccessToken()
		b := a.otherCopy(t)
		r := b.open(t, token, 0)
		r.eventsUntilCaughtUp(t)
		a.appendDevices(t, 2, "appended on a")
		if got := r.liveEvents(t, 2); !slices.Equal(got, []int64{1, 2}) {
			t.Fatalf("%v", got)
		}
	})
	t.Run("ordering under concurrent appends from both copies", func(t *testing.T) {
		a := newEventNode(t)
		token := a.signUpOwner(t).GetTokens().GetAccessToken()
		b := a.otherCopy(t)
		ra, rb := a.open(t, token, 0), b.open(t, token, 0)
		ra.eventsUntilCaughtUp(t)
		rb.eventsUntilCaughtUp(t)
		var wg sync.WaitGroup
		for _, n := range []*eventNode{a, b, a, b} {
			wg.Go(func() { n.appendDevices(t, 15, "both") })
		}
		wg.Wait()
		for name, r := range map[string]*reader{"a": ra, "b": rb} {
			if got := r.liveEvents(t, 60); !slices.Equal(got, upTo(1, 60)) {
				t.Fatalf("copy %s: %v", name, got)
			}
		}
	})
	t.Run("an event auth publishes reaches a stream on the other copy", func(t *testing.T) {
		a := newEventNode(t)
		in := a.signUpOwner(t)
		b := a.otherCopy(t)
		r := b.open(t, in.GetTokens().GetAccessToken(), 0)
		r.eventsUntilCaughtUp(t)
		// A second device signs in on a: device.updated (as packages/contracts Device).
		if _, err := a.auth.SignInWithPassword(t.Context(), signInRequest()); err != nil {
			t.Fatal(err)
		}
		f := r.next(t)
		if f.GetEvent().GetType() != "device.updated" || f.GetEvent().GetPayload().GetFields()["platform"].GetStringValue() != "ios" {
			t.Fatalf("%v", f)
		}
	})
}

func TestAStreamThatEndsLeavesNothingBehind(t *testing.T) {
	e := newEventNode(t)
	token := e.signUpOwner(t).GetTokens().GetAccessToken()
	r := e.open(t, token, 0)
	r.eventsUntilCaughtUp(t)
	if e.streams.Len() != 1 {
		t.Fatalf("open streams %d", e.streams.Len())
	}
	r.cancel()
	if err := r.ended(t); !errors.Is(err, context.Canceled) && connect.CodeOf(err) != connect.CodeCanceled {
		t.Fatalf("%v", err)
	}
	waitFor(t, func() bool { return e.streams.Len() == 0 }, "the stream stayed registered after its client left")
}

// signInRequest is the owner's password sign-in on a new device, an iPhone.
func signInRequest() *authv1.SignInWithPasswordRequest {
	return &authv1.SignInWithPasswordRequest{
		Email: "owner@example.com", Password: ownerPassword,
		Device: &authv1.DeviceInfo{Name: "An iPhone", Platform: "ios", Locale: "en"},
	}
}

// What auth publishes is written as packages/contracts writes it: Log.Append refuses anything
// else, so a wrong rendering fails the change itself.
func TestAuthEventsArePublishedAsTheContractSays(t *testing.T) {
	e := newEventNode(t)
	token := e.signUpOwner(t).GetTokens().GetAccessToken()
	e.enableTOTP(t, token)
	page, err := e.log.List(t.Context(), 0, 100)
	if err != nil {
		t.Fatal(err)
	}
	var owner *domainv1.DomainEvent
	for _, ev := range page.Events {
		if ev.GetType() == "owner.updated" {
			owner = ev
		}
	}
	f := owner.GetPayload().GetFields()
	if owner == nil || !f["twoStepEnabled"].GetBoolValue() || f["email"].GetStringValue() != "owner@example.com" || f["workingHours"].GetStructValue() == nil {
		t.Fatalf("owner.updated: %v", owner)
	}
}

func TestDisablingTwoStepPreservesSignInPolicyUntilTheOwnerUpdateCommits(t *testing.T) {
	e := newEventNode(t)
	token := e.signUpOwner(t).GetTokens().GetAccessToken()
	e.addPasskey(t, token)
	secret, _ := e.enableTOTP(t, token)
	e.clock.Advance(30 * time.Second)
	ctx := as(t.Context(), token)
	request := &authv1.DisableTotpRequest{Code: e.codeNow(t, secret)}
	r := e.open(t, token, 0)
	_, before := r.eventsUntilCaughtUp(t)

	if _, err := e.pool.Exec(ctx, `ALTER TABLE events ADD CONSTRAINT refuse_owner_update CHECK (type <> 'owner.updated') NOT VALID`); err != nil {
		t.Fatal(err)
	}
	if _, err := e.auth.DisableTotp(ctx, request); connect.CodeOf(err) != connect.CodeInternal {
		t.Fatalf("disable two-step with an unavailable event log: %v", err)
	}
	if _, err := e.newDeviceSignIn(t, ""); codeOf(err) != CodeTotpRequired {
		t.Fatalf("new device no longer requires two-step after rollback: %v", err)
	}
	if head, err := e.log.Head(ctx); err != nil || head != before {
		t.Fatalf("event cursor after failed disable: %d, %v", head, err)
	}

	if _, err := e.pool.Exec(ctx, `ALTER TABLE events DROP CONSTRAINT refuse_owner_update`); err != nil {
		t.Fatal(err)
	}
	off, err := e.auth.DisableTotp(ctx, request)
	if err != nil || off.GetTwoStepEnabled() {
		t.Fatalf("retry disabling two-step: %v", err)
	}
	event := r.next(t).GetEvent()
	payload := event.GetPayload().GetFields()
	enabled, present := payload["twoStepEnabled"]
	if event.GetType() != "owner.updated" || int64(event.GetSeq()) != before+1 || !present || enabled.GetBoolValue() ||
		len(payload["passkeys"].GetListValue().GetValues()) != 1 {
		t.Fatal("the committed owner update did not show two-step disabled with the existing passkey")
	}
	if _, err := e.newDeviceSignIn(t, ""); err != nil {
		t.Fatalf("new device still needs two-step after the update committed: %v", err)
	}
}

// A Notify that returns a contract Notification is published; a non-proto value fails closed
// (the append and its transaction) instead of dropping the notification or writing a bad payload.
func TestAuthEventsAcceptANotificationFromNotify(t *testing.T) {
	e := newEventNode(t)
	e.svc.Notify = noteNotifications{}
	token := e.signUpOwner(t).GetTokens().GetAccessToken()
	r := e.open(t, token, 0)
	r.eventsUntilCaughtUp(t)
	if _, err := e.auth.SignInWithPassword(t.Context(), signInRequest()); err != nil {
		t.Fatal(err)
	}
	got := map[string]bool{}
	for range 2 {
		got[r.next(t).GetEvent().GetType()] = true
	}
	if !got["device.updated"] || !got["notification.created"] {
		t.Fatalf("types %v", got)
	}

	tx, err := e.pool.Begin(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = tx.Rollback(t.Context()) })
	bad := AuthEvents{Log: e.log}
	err = bad.Append(t.Context(), tx, auth.Event{Type: "notification.created", Payload: struct{ X int }{1}})
	if err == nil || !strings.Contains(err.Error(), "proto.Message") {
		t.Fatalf("want a clear refusal, got %v", err)
	}
}

// noteNotifications is a Notify that returns the contract Notification the TypeScript server writes.
type noteNotifications struct{}

func (noteNotifications) NewDevice(d *auth.Device) any {
	return &domainv1.Notification{
		Id: "00000000-0000-4000-8000-000000000099", Event: "auth.new_device", Severity: "critical",
		Title:     &domainv1.LocalizedText{En: "New device", Ar: "جهاز جديد"},
		Body:      &domainv1.LocalizedText{En: d.Name, Ar: d.Name},
		DeviceId:  &d.ID,
		ThreadKey: "device:" + d.ID,
		Actions: []*domainv1.NotificationAction{
			{Id: "device.confirm", LabelKey: "notificationAction.itWasMe"},
			{Id: "device.revoke", LabelKey: "notificationAction.revoke"},
		},
	}
}

func (noteNotifications) FailedAttempts(count, minutes int) any {
	_ = count
	_ = minutes
	return &domainv1.Notification{
		Id: "00000000-0000-4000-8000-000000000098", Event: "auth.failed_attempts", Severity: "critical",
		Title:     &domainv1.LocalizedText{En: "Sign-in locked", Ar: "تم قفل تسجيل الدخول"},
		Body:      &domainv1.LocalizedText{En: "locked", Ar: "مقفل"},
		ThreadKey: "auth",
		Actions:   []*domainv1.NotificationAction{{Id: "devices.open", LabelKey: "notificationAction.openDevices"}},
	}
}
