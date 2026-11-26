package api

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"math"
	"net/http"
	"strconv"
	"time"

	"connectrpc.com/connect/v2"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"

	"node/internal/auth"
	eventsv1 "node/internal/gen/app/events/v1"
	"node/internal/schema"
)

const (
	authenticateHeader = "WWW-Authenticate"
	contentTypeHeader  = "Content-Type"
	jsonContentType    = "application/json; charset=utf-8"
)

const maxBody = 1 << 20

func (h *contract) public(r *http.Request) context.Context {
	return withPeer(r.Context(), requestPeer(r.RemoteAddr))
}

func (h *contract) limit(w http.ResponseWriter, r *http.Request) bool {
	if h.limits == nil {
		return true
	}
	if wait := h.limits.Take(requestPeer(r.RemoteAddr)); wait > 0 {
		h.fail(w, r, retryAfter(CodeRateLimited, wait))
		return false
	}
	return true
}

func (h *contract) ownerContext(w http.ResponseWriter, r *http.Request) (context.Context, bool) {
	return h.authorise(w, r, auth.Access{Kind: "owner"})
}

func (h *contract) stepUp(w http.ResponseWriter, r *http.Request) (context.Context, bool) {
	return h.authorise(w, r, auth.Access{Kind: "owner", StepUp: true})
}

func (h *contract) authorise(w http.ResponseWriter, r *http.Request, access auth.Access) (context.Context, bool) {
	if h.authn == nil {
		w.Header().Set(authenticateHeader, "Bearer")
		writeProblem(w, http.StatusUnauthorized, CodeUnauthorized)
		return nil, false
	}
	token := streamToken(r)
	var c Caller
	if token != "" {
		var err error
		c.Session, c.UserID, err = h.authn.Authenticate(r.Context(), token)
		if err != nil || c.Session == nil {
			w.Header().Set(authenticateHeader, "Bearer")
			writeProblem(w, http.StatusUnauthorized, CodeUnauthorized)
			return nil, false
		}
	}
	if d := auth.Decide(c.Session, h.authn.Now(), access); d != auth.DecisionOK {
		w.Header().Set(authenticateHeader, "Bearer")
		writeProblem(w, http.StatusUnauthorized, decisionCode(d))
		return nil, false
	}
	return context.WithValue(h.public(r), callerKey{}, c), true
}

func (h *contract) read(w http.ResponseWriter, r *http.Request, m proto.Message) bool {
	if err := decode(r, m); err != nil {
		h.fail(w, r, Problem(connect.CodeInvalidArgument, CodeBadRequest))
		return false
	}
	return true
}

func decode(r *http.Request, m proto.Message) error {
	raw, err := io.ReadAll(io.LimitReader(r.Body, maxBody+1))
	if err != nil {
		return err
	}
	if len(raw) > maxBody {
		return io.ErrUnexpectedEOF
	}
	cleaned, err := dropNulls(raw)
	if err != nil {
		return err
	}
	return protojson.UnmarshalOptions{DiscardUnknown: true}.Unmarshal(cleaned, m)
}

func dropNulls(raw []byte) ([]byte, error) {
	if len(bytes.TrimSpace(raw)) == 0 {
		return []byte("{}"), nil
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	var value any
	if err := dec.Decode(&value); err != nil {
		return nil, err
	}
	return json.Marshal(stripNull(value))
}

func stripNull(value any) any {
	switch typed := value.(type) {
	case map[string]any:
		out := make(map[string]any, len(typed))
		for key, item := range typed {
			if item == nil {
				continue
			}
			out[key] = stripNull(item)
		}
		return out
	case []any:
		out := make([]any, len(typed))
		for i, item := range typed {
			out[i] = stripNull(item)
		}
		return out
	default:
		return value
	}
}

func (h *contract) writeSignIn(w http.ResponseWriter, r *http.Request, status int, signed *auth.SignedIn, codes []string) {
	if signed == nil || signed.Device == nil || signed.Session == nil {
		h.fail(w, r, auth.ErrSignInFailed)
		return
	}
	owner, err := h.auth.Auth.Owner(r.Context(), signed.Device.UserID)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	left, err := h.auth.Auth.RecoveryCodesLeft(r.Context(), signed.Device.UserID)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	if left < 0 {
		left = 0
	}
	if left > 10 {
		left = 10
	}
	body := map[string]any{
		"owner": asJSON(owner.Message()), "device": asJSON(domainDevice(signed.Device)),
		"session": asJSON(session(signed.Session)), "tokens": asJSON(tokens(signed.Tokens)),
		"deviceKey": nil, "recoveryCodesLeft": left,
	}
	if signed.IsNew && signed.DeviceKey != "" {
		body["deviceKey"] = signed.DeviceKey
	}
	if codes != nil {
		body["recoveryCodes"] = map[string][]string{"codes": codes}
	}
	writeJSON(w, status, body)
}

func asJSON(m proto.Message) any {
	raw, err := schema.MarshalJSON(m)
	if err != nil {
		return nil
	}
	var value any
	if err := json.Unmarshal(raw, &value); err != nil {
		return nil
	}
	return value
}

func (h *contract) writeMessage(w http.ResponseWriter, r *http.Request, status int, m proto.Message) {
	raw, err := schema.MarshalJSON(m)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	w.Header().Set(contentTypeHeader, jsonContentType)
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(json.RawMessage(raw)); err != nil {
		h.log.Debug("contract write failed", "error", err)
	}
}

func (h *contract) fail(w http.ResponseWriter, r *http.Request, err error) {
	problem := toProblem(r.Context(), h.log, time.Now, r.URL.Path, err)
	var cerr *connect.Error
	if !errors.As(problem, &cerr) {
		writeProblem(w, http.StatusInternalServerError, CodeInternal)
		return
	}
	body := ApiErrorOf(cerr)
	if body != nil && body.RetryAfterSeconds != nil {
		w.Header().Set("Retry-After", strconv.Itoa(int(body.GetRetryAfterSeconds())))
	}
	if body == nil {
		writeProblem(w, statusOf(cerr.Code()), CodeInternal)
		return
	}
	raw, merr := schema.MarshalJSON(body)
	if merr != nil {
		writeProblem(w, statusOf(cerr.Code()), body.GetCode())
		return
	}
	w.Header().Set(contentTypeHeader, jsonContentType)
	w.WriteHeader(statusOf(cerr.Code()))
	_, _ = w.Write(raw)
}

func statusOf(code connect.Code) int {
	switch code {
	case connect.CodeInvalidArgument:
		return http.StatusBadRequest
	case connect.CodeUnauthenticated:
		return http.StatusUnauthorized
	case connect.CodePermissionDenied:
		return http.StatusForbidden
	case connect.CodeNotFound:
		return http.StatusNotFound
	case connect.CodeAlreadyExists, connect.CodeAborted:
		return http.StatusConflict
	case connect.CodeResourceExhausted:
		return http.StatusTooManyRequests
	case connect.CodeFailedPrecondition:
		return http.StatusBadRequest
	case connect.CodeUnavailable:
		return http.StatusServiceUnavailable
	case connect.CodeUnimplemented:
		return http.StatusNotImplemented
	default:
		return http.StatusInternalServerError
	}
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	raw, err := json.Marshal(body)
	if err != nil {
		writeProblem(w, http.StatusInternalServerError, CodeInternal)
		return
	}
	w.Header().Set(contentTypeHeader, jsonContentType)
	w.WriteHeader(status)
	_, _ = w.Write(raw)
}

func messagesOf[T proto.Message](list []T) ([]json.RawMessage, error) {
	raw := make([]json.RawMessage, 0, len(list))
	for _, message := range list {
		body, err := schema.MarshalJSON(message)
		if err != nil {
			return nil, err
		}
		raw = append(raw, body)
	}
	return raw, nil
}

func eventQuery(r *http.Request) *eventsv1.ListEventsRequest {
	after, limit, err := pageQuery(r, 0, defaultEventPage)
	req := &eventsv1.ListEventsRequest{}
	if err != nil {
		return req
	}
	if after > 0 {
		req.After = after
	}
	if limit > 0 && limit <= math.MaxInt32 {
		n := int32(limit)
		req.Limit = &n
	}
	return req
}

func pageQuery(r *http.Request, afterDefault, limitDefault int64) (int64, int64, error) {
	after := afterDefault
	if raw := r.URL.Query().Get("after"); raw != "" {
		n, err := strconv.ParseInt(raw, 10, 64)
		if err != nil {
			return 0, 0, err
		}
		after = n
	}
	limit := limitDefault
	if raw := r.URL.Query().Get("limit"); raw != "" {
		n, err := strconv.ParseInt(raw, 10, 64)
		if err != nil {
			return 0, 0, err
		}
		limit = n
	}
	return after, limit, nil
}
