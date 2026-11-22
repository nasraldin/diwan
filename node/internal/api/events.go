package api

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

	"connectrpc.com/connect/v2"
	"google.golang.org/protobuf/proto"

	"node/internal/auth"
	"node/internal/events"
	domainv1 "node/internal/gen/app/domain/v1"
	eventsv1 "node/internal/gen/app/events/v1"
	"node/internal/gen/app/events/v1/eventsv1connect"
	"node/internal/schema"
)

// EventServer serves app.events.v1.EventService over node/internal/events
// (apps/server/src/routes/events.ts).
type EventServer struct {
	Log      *events.Log
	Notifier *events.Notifier
	Sessions *auth.Sessions
	// Streams are this copy's open streams: ending a session closes its streams (auth's
	// StreamCloser). Required.
	Streams *StreamRegistry
	// Heartbeat is how long a stream stays silent before a heartbeat; 0 is
	// events.DefaultHeartbeat.
	Heartbeat time.Duration
}

// The page size when a ListEvents request sets none (packages/contracts ListEventsQuery).
const defaultEventPage = 100

// ListEvents is a page of the log after `after`.
func (s *EventServer) ListEvents(ctx context.Context, req *eventsv1.ListEventsRequest) (*eventsv1.ListEventsResponse, error) {
	limit := defaultEventPage
	if req.Limit != nil {
		limit = int(req.GetLimit())
	}
	page, err := s.Log.List(ctx, req.GetAfter(), limit)
	if err != nil {
		return nil, err
	}
	if len(page.Events) == 0 {
		if err := s.refuseAhead(ctx, req.GetAfter()); err != nil {
			return nil, err
		}
	}
	return &eventsv1.ListEventsResponse{Events: page.Events, LastSeq: page.LastSeq, HasMore: page.HasMore}, nil
}

// refuseAhead is cursor_ahead (409, as today: Aborted, see secondFactorProblem) for a cursor
// past the end of the log.
func (s *EventServer) refuseAhead(ctx context.Context, after int64) error {
	ahead, err := s.Log.Ahead(ctx, after)
	if err != nil {
		return err
	}
	if ahead {
		return Problem(connect.CodeAborted, CodeCursorAhead)
	}
	return nil
}

// StreamEvents replays the log after `after`, says caught_up, then follows it live.
func (s *EventServer) StreamEvents(ctx context.Context, req *eventsv1.StreamEventsRequest, stream eventsv1connect.EventServiceStreamEventsServerStream) error {
	c, err := caller(ctx)
	if err != nil {
		return err
	}
	if err := s.refuseAhead(ctx, req.GetAfter()); err != nil {
		return err
	}
	ctx, cancel := context.WithCancelCause(ctx)
	defer cancel(nil)
	defer s.Streams.add(c.Session.ID, c.Session.DeviceID, cancel)()
	// A revoke may have committed since the access rule ran: check once now, then at every
	// heartbeat (expiry and the idle lock are found there; a revoke closes the stream at once).
	check := func(ctx context.Context) error { return s.sessionLive(ctx, c.Session.ID) }
	if err := check(ctx); err != nil {
		return err
	}
	err = events.Follow(ctx, s.Log, s.Notifier, req.GetAfter(), s.Heartbeat, check, func(f events.Frame) error {
		return stream.Send(frame(f))
	})
	if cause := context.Cause(ctx); cause != nil && !errors.Is(cause, context.Canceled) {
		return cause // closed by a revoke, or ended with its session
	}
	return err
}

func frame(f events.Frame) *eventsv1.StreamEventsResponse {
	switch {
	case f.Event != nil:
		return &eventsv1.StreamEventsResponse{Frame: &eventsv1.StreamEventsResponse_Event{Event: f.Event}}
	case f.CaughtUp:
		return &eventsv1.StreamEventsResponse{Frame: &eventsv1.StreamEventsResponse_CaughtUp{CaughtUp: &eventsv1.CaughtUp{LastSeq: f.LastSeq}}}
	default:
		return &eventsv1.StreamEventsResponse{Frame: &eventsv1.StreamEventsResponse_Heartbeat{Heartbeat: &eventsv1.Heartbeat{LastSeq: f.LastSeq}}}
	}
}

// sessionLive is nil while the stream's session is live and unlocked: the stream ends with
// CodeUnauthorized once it has ended (StreamCloseCode.sessionEnded, 4401, today) and session_locked
// once it idles past its lock (sessionLocked, 4423). An open stream does not count as activity.
func (s *EventServer) sessionLive(ctx context.Context, sessionID string) error {
	state, err := s.Sessions.State(ctx, sessionID)
	if err != nil {
		return err
	}
	switch state {
	case auth.SessionEnded:
		return Problem(connect.CodeUnauthenticated, CodeUnauthorized)
	case auth.SessionLocked:
		return Problem(connect.CodeUnauthenticated, CodeSessionLocked)
	}
	return nil
}

// StreamRegistry is this copy's open event streams, by session and device: auth's StreamCloser,
// so signing out, a revoke and a removal end the streams they make stale as soon as they commit
// (apps/server/src/auth/streams.ts).
type StreamRegistry struct {
	mu   sync.Mutex
	next int
	open map[int]openStream
}

type openStream struct {
	session, device string
	cancel          context.CancelCauseFunc
}

// errStreamSessionEnded is how a stream closed by its session's end finishes.
var errStreamSessionEnded = Problem(connect.CodeUnauthenticated, CodeUnauthorized)

// add registers a stream and returns the function that removes it.
func (r *StreamRegistry) add(session, device string, cancel context.CancelCauseFunc) func() {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.open == nil {
		r.open = map[int]openStream{}
	}
	id := r.next
	r.next++
	r.open[id] = openStream{session: session, device: device, cancel: cancel}
	return func() {
		r.mu.Lock()
		defer r.mu.Unlock()
		delete(r.open, id)
	}
}

// CloseSessions ends the streams of these sessions.
func (r *StreamRegistry) CloseSessions(sessionIDs []string) {
	ended := map[string]bool{}
	for _, id := range sessionIDs {
		ended[id] = true
	}
	r.closeWhere(func(s openStream) bool { return ended[s.session] })
}

// CloseDevice ends the streams of every session of this device.
func (r *StreamRegistry) CloseDevice(deviceID string) {
	r.closeWhere(func(s openStream) bool { return s.device == deviceID })
}

func (r *StreamRegistry) closeWhere(match func(openStream) bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, s := range r.open {
		if match(s) {
			s.cancel(errStreamSessionEnded)
		}
	}
}

// Len is the number of open streams.
func (r *StreamRegistry) Len() int {
	r.mu.Lock()
	defer r.mu.Unlock()
	return len(r.open)
}

// AuthEvents is auth's Events over the event log: it writes what auth publishes as the
// contract's payloads (apps/server/src/routes/{owner,auth,devices}.ts): a device as
// packages/contracts Device, a security change of the first account as the whole Owner.
//
// auth.Notifier must return nil (no notification yet on this node) or a proto.Message that
// matches the event type — typically *domainv1.Notification for notification.created. Any
// other value fails the append and the caller's transaction: Log.Append would refuse it, and
// a silent skip would drop a notification the TypeScript server publishes.
type AuthEvents struct{ Log *events.Log }

// Append renders events and appends them in tx. An event with no payload (a notification when
// the node renders none) is left out.
func (a AuthEvents) Append(ctx context.Context, tx auth.Executor, in ...auth.Event) error {
	out := make([]events.Event, 0, len(in))
	for _, e := range in {
		payload, err := render(ctx, tx, e.Payload)
		if err != nil {
			return err
		}
		if payload != nil {
			out = append(out, events.Event{Type: e.Type, Payload: payload})
		}
	}
	_, err := a.Log.Append(ctx, tx, out...)
	return err
}

func render(ctx context.Context, tx auth.Executor, payload any) (proto.Message, error) {
	switch p := payload.(type) {
	case nil:
		return nil, nil
	case proto.Message:
		return p, nil
	case *auth.Device:
		return domainDevice(p), nil
	case auth.SecurityChanged:
		return ownerView(ctx, tx, p)
	}
	return nil, fmt.Errorf("api: auth.Notifier must return nil or a DomainEvent payload (proto.Message), not %T", payload)
}

// domainDevice is a device as events publish it (packages/contracts Device).
func domainDevice(d *auth.Device) *domainv1.Device {
	out := &domainv1.Device{
		Id: d.ID, Name: d.Name, Platform: d.Platform, Locale: d.Locale,
		LastSeenAt: timestamp(d.LastSeenAt), CreatedAt: timestamp(d.CreatedAt),
	}
	if d.RevokedAt != nil {
		out.RevokedAt = proto.String(timestamp(*d.RevokedAt))
	}
	if d.ConfirmedAt != nil {
		out.ConfirmedAt = proto.String(timestamp(*d.ConfirmedAt))
	}
	return out
}

// ownerView is the first account as owner.updated publishes it (the TypeScript store's toOwner),
// read in the transaction that changed it.
func ownerView(ctx context.Context, tx auth.Executor, c auth.SecurityChanged) (*domainv1.Owner, error) {
	o := &domainv1.Owner{TwoStepEnabled: c.TwoStepEnabled}
	var hours []byte
	var created time.Time
	err := tx.QueryRow(ctx, `SELECT owner_id::text, full_name, preferred_name, email, timezone, working_hours, update_preference, created_at FROM owner WHERE id = 1`).
		Scan(&o.Id, &o.FullName, &o.PreferredName, &o.Email, &o.Timezone, &hours, &o.UpdatePreference, &created)
	if err != nil {
		return nil, err
	}
	o.CreatedAt = timestamp(created)
	o.WorkingHours = &domainv1.WeeklyWindow{}
	if err := schema.UnmarshalJSON(hours, o.WorkingHours); err != nil {
		return nil, err
	}
	for i := range c.Passkeys {
		o.Passkeys = append(o.Passkeys, passkey(&c.Passkeys[i]))
	}
	return o, nil
}
