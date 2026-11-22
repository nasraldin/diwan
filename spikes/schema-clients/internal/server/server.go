// Package server serves the spike's EventService with Connect: one handler answers the Connect
// protocol (HTTP/1.1 and HTTP/2, JSON and binary), gRPC and gRPC-Web.
package server

import (
	"context"
	"errors"
	"net/http"
	"time"

	"connectrpc.com/connect"

	eventsv1 "spikes/schema-clients/gen/go/spike/events/v1"
	"spikes/schema-clients/gen/go/spike/events/v1/eventsv1connect"
	"spikes/schema-clients/internal/eventlog"
)

// replayPage is how many events are read from the log per step while replaying.
const replayPage uint64 = 256

// Service implements eventsv1connect.EventServiceHandler on a Log.
type Service struct {
	Log *eventlog.Log
	// Heartbeat is how long the stream may stay silent before a heartbeat is sent.
	Heartbeat time.Duration
}

var _ eventsv1connect.EventServiceHandler = (*Service)(nil)

// GetStatus returns the latest sequence number.
func (s *Service) GetStatus(
	_ context.Context, _ *connect.Request[eventsv1.GetStatusRequest],
) (*connect.Response[eventsv1.GetStatusResponse], error) {
	return connect.NewResponse(&eventsv1.GetStatusResponse{LatestSequence: s.Log.Latest()}), nil
}

// StreamEvents replays every event after the request's sequence number, sends caught_up once
// the replay reaches the end of the log, then sends each new event as it is written.
func (s *Service) StreamEvents(
	ctx context.Context,
	req *connect.Request[eventsv1.StreamEventsRequest],
	stream *connect.ServerStream[eventsv1.StreamEventsResponse],
) error {
	after := req.Msg.GetAfterSequence()
	if latest := s.Log.Latest(); after > latest {
		return connect.NewError(connect.CodeOutOfRange, errors.New("after_sequence is beyond the end of the log"))
	}
	caughtUp := false
	heartbeat := time.NewTimer(s.Heartbeat)
	defer heartbeat.Stop()
	for {
		events, latest, written := s.Log.After(after, replayPage)
		var err error
		if after, err = sendEvents(stream, events, after); err != nil {
			return err
		}
		if after < latest {
			continue // more to replay
		}
		if !caughtUp {
			caughtUp = true
			if err := stream.Send(&eventsv1.StreamEventsResponse{
				Item: &eventsv1.StreamEventsResponse_CaughtUp{CaughtUp: &eventsv1.CaughtUp{Sequence: after}},
			}); err != nil {
				return err
			}
		}
		heartbeat.Reset(s.Heartbeat)
		if done, err := s.wait(ctx, stream, written, heartbeat.C, latest); done || err != nil {
			return err
		}
	}
}

// sendEvents sends events in order and returns the last sequence number sent.
func sendEvents(stream *connect.ServerStream[eventsv1.StreamEventsResponse], events []*eventsv1.Event, after uint64) (uint64, error) {
	for _, event := range events {
		if err := stream.Send(&eventsv1.StreamEventsResponse{
			Item: &eventsv1.StreamEventsResponse_Event{Event: event},
		}); err != nil {
			return after, err
		}
		after = event.GetSequence()
	}
	return after, nil
}

// wait blocks until the next write, the heartbeat (which it sends), or the end of the stream
// (done).
func (s *Service) wait(
	ctx context.Context,
	stream *connect.ServerStream[eventsv1.StreamEventsResponse],
	written <-chan struct{}, beat <-chan time.Time, latest uint64,
) (done bool, err error) {
	select {
	case <-ctx.Done():
		return true, nil
	case <-written:
		return false, nil
	case <-beat:
		return false, stream.Send(&eventsv1.StreamEventsResponse{
			Item: &eventsv1.StreamEventsResponse_Heartbeat{Heartbeat: &eventsv1.Heartbeat{LatestSequence: latest}},
		})
	}
}

// Handler returns the Connect handler for the service, wrapped in a CORS check that allows only
// the listed origins (deny by default) and answers their preflight requests.
func Handler(s *Service, allowedOrigins []string) http.Handler {
	mux := http.NewServeMux()
	path, handler := eventsv1connect.NewEventServiceHandler(s)
	mux.Handle(path, handler)
	return withCORS(mux, allowedOrigins)
}
