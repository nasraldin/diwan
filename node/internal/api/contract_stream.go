package api

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"connectrpc.com/connect/v2"
	"golang.org/x/net/websocket"

	"node/internal/events"
	"node/internal/schema"
)

// Stream close codes clients branch on (packages/contracts StreamCloseCode).
const (
	streamCloseSessionEnded  = 4401
	streamCloseSessionLocked = 4423
)

// streamToken is the access token of a request: Authorization, or the event stream's
// diwan.bearer subprotocol (the page cannot set Authorization on a WebSocket).
func streamToken(r *http.Request) string {
	if token := BearerToken(r.Header.Get("Authorization")); token != "" {
		return token
	}
	for _, protocol := range strings.Split(r.Header.Get("Sec-WebSocket-Protocol"), ",") {
		protocol = strings.TrimSpace(protocol)
		if token, ok := strings.CutPrefix(protocol, "diwan.bearer."); ok && token != "" {
			return token
		}
	}
	return ""
}

func (h *contract) eventStream(w http.ResponseWriter, r *http.Request) {
	if h.events == nil {
		writeProblem(w, http.StatusNotFound, CodeNotFound)
		return
	}
	ctx, ok := h.ownerContext(w, r)
	if !ok {
		return
	}
	after, err := strconv.ParseInt(r.URL.Query().Get("after"), 10, 64)
	if r.URL.Query().Get("after") == "" {
		after, err = 0, nil
	}
	if err != nil || after < 0 {
		h.fail(w, r, Problem(connect.CodeInvalidArgument, CodeBadRequest))
		return
	}
	if err := h.events.refuseAhead(ctx, after); err != nil {
		h.fail(w, r, err)
		return
	}
	caller, _ := CallerFrom(ctx)
	websocket.Server{
		Handshake: func(cfg *websocket.Config, req *http.Request) error {
			if cfg.Origin == nil {
				cfg.Origin = &url.URL{Scheme: "http", Host: "localhost"}
			}
			for _, protocol := range cfg.Protocol {
				if protocol == "diwan" {
					cfg.Protocol = []string{"diwan"}
					return nil
				}
			}
			return websocket.ErrBadWebSocketProtocol
		},
		Handler: func(ws *websocket.Conn) {
			h.follow(ws, caller, after)
		},
	}.ServeHTTP(w, r)
}

func (h *contract) follow(ws *websocket.Conn, caller Caller, after int64) {
	ctx, cancel := context.WithCancelCause(ws.Request().Context())
	defer cancel(nil)
	defer h.events.Streams.add(caller.Session.ID, caller.Session.DeviceID, cancel)()
	check := func(ctx context.Context) error { return h.events.sessionLive(ctx, caller.Session.ID) }
	if err := check(ctx); err != nil {
		closeEventStream(ws, err)
		return
	}
	err := events.Follow(ctx, h.events.Log, h.events.Notifier, after, h.events.Heartbeat, check, func(frame events.Frame) error {
		if frame.Heartbeat || frame.Event == nil && !frame.CaughtUp {
			return nil
		}
		var payload any
		if frame.Event != nil {
			raw, err := schema.MarshalJSON(frame.Event)
			if err != nil {
				return err
			}
			payload = map[string]any{"kind": "event", "event": jsonRaw(raw)}
		} else {
			payload = map[string]any{"kind": "caught_up", "lastSeq": frame.LastSeq}
		}
		return websocket.JSON.Send(ws, payload)
	})
	// A revoke/sign-out cancels with errStreamSessionEnded; Follow then returns ctx.Err()
	// (Canceled). Prefer the cause so the client sees 4401/4423 instead of a plain close.
	if cause := context.Cause(ctx); ApiErrorOf(cause) != nil {
		closeEventStream(ws, cause)
		return
	}
	if err != nil && !errors.Is(err, context.Canceled) {
		closeEventStream(ws, err)
	}
}

// Only an explicit auth result invalidates the desktop session. An unavailable database,
// notifier shutdown or other internal error disconnects the stream so the client retries.
func eventStreamCloseCode(err error) int {
	if body := ApiErrorOf(err); body != nil {
		switch body.GetCode() {
		case CodeSessionLocked:
			return streamCloseSessionLocked
		case CodeUnauthorized:
			return streamCloseSessionEnded
		}
	}
	return 1011 // WebSocket internal server error
}

func closeEventStream(ws *websocket.Conn, err error) {
	_ = ws.WriteClose(eventStreamCloseCode(err))
	_ = ws.Close()
}

// jsonRaw keeps an already-encoded JSON value inside another object.
type jsonRaw []byte

func (j jsonRaw) MarshalJSON() ([]byte, error) {
	if len(j) == 0 {
		return []byte("null"), nil
	}
	return j, nil
}
