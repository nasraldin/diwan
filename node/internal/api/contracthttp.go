package api

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"math"
	"net"
	"net/http"
	"strconv"
	"time"

	"connectrpc.com/connect/v2"
	"google.golang.org/protobuf/proto"

	"node/internal/auth"
	"node/internal/schema"
)

// mountContractRoutes serves the JSON the desktop still sends (packages/contracts) until DIW-976.
// The handlers call auth.Service; they do not implement sign-in again.
func mountContractRoutes(mux *http.ServeMux, authn *AuthServer, log *slog.Logger) {
	if log == nil {
		log = slog.New(slog.DiscardHandler)
	}
	mux.HandleFunc("GET /v1/auth/status", func(w http.ResponseWriter, r *http.Request) {
		authn.desktopStatus(w, r, log)
	})
	mux.HandleFunc("POST /v1/owner", func(w http.ResponseWriter, r *http.Request) {
		authn.desktopCreate(w, r, log)
	})
	mux.HandleFunc("POST /v1/auth/sign-in/recovery-code", func(w http.ResponseWriter, r *http.Request) {
		authn.desktopRecover(w, r, log)
	})
}

// setupRequired is codeNeeded for a plain HTTP request: RemoteAddr, not a Connect call.
func setupRequired(a *AuthServer, remote string) bool {
	host, _, err := net.SplitHostPort(remote)
	if err != nil {
		host = remote
	}
	local := IsLoopback(HostName(host))
	return a.RequireSetupCode || !a.LoopbackOnly || !local
}

func (a *AuthServer) desktopStatus(w http.ResponseWriter, r *http.Request, log *slog.Logger) {
	var exists bool
	if err := a.Auth.DB.QueryRow(r.Context(), `SELECT EXISTS (SELECT 1 FROM owner)`).Scan(&exists); err != nil {
		writeRefusal(w, log, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{
		"ownerExists":       exists,
		"setupCodeRequired": !exists && setupRequired(a, r.RemoteAddr),
	})
}

type desktopDevice struct {
	Name     string `json:"name"`
	Platform string `json:"platform"`
	Locale   string `json:"locale"`
}

type desktopCredential struct {
	DeviceID  string `json:"deviceId"`
	DeviceKey string `json:"deviceKey"`
}

type createOwnerBody struct {
	FullName      string             `json:"fullName"`
	PreferredName string             `json:"preferredName"`
	Email         string             `json:"email"`
	Password      string             `json:"password"`
	Timezone      string             `json:"timezone"`
	SetupCode     *string            `json:"setupCode"`
	Device        desktopDevice      `json:"device"`
	Credential    *desktopCredential `json:"credential"`
}

type recoveryBody struct {
	RecoveryCode string             `json:"recoveryCode"`
	Device       desktopDevice      `json:"device"`
	Credential   *desktopCredential `json:"credential"`
}

func (a *AuthServer) desktopCreate(w http.ResponseWriter, r *http.Request, log *slog.Logger) {
	var body createOwnerBody
	if !readBody(w, r, &body) {
		return
	}
	code := ""
	if body.SetupCode != nil {
		code = *body.SetupCode
	}
	signed, err := a.Auth.CreateFirstAccount(r.Context(), a.Setup, auth.FirstAccount{
		FullName: body.FullName, PreferredName: body.PreferredName, Email: body.Email,
		Timezone: body.Timezone, Password: body.Password, SetupCode: code,
		CodeRequired: setupRequired(a, r.RemoteAddr),
		Device:       auth.DeviceInfo{Name: body.Device.Name, Platform: body.Device.Platform, Locale: body.Device.Locale},
		Credential:   credentialOf(body.Credential),
	})
	if err != nil {
		writeRefusal(w, log, err)
		return
	}
	writeSignIn(w, r, log, a.Auth, signed, signed.RecoveryCodes)
}

func (a *AuthServer) desktopRecover(w http.ResponseWriter, r *http.Request, log *slog.Logger) {
	var body recoveryBody
	if !readBody(w, r, &body) {
		return
	}
	// The desktop contract has no email: an empty one is the first account.
	signed, err := a.Auth.SignInWithRecoveryCode(r.Context(), auth.RecoveryCodeSignIn{
		Code: body.RecoveryCode,
		Device: auth.DeviceInfo{
			Name: body.Device.Name, Platform: body.Device.Platform, Locale: body.Device.Locale,
		},
		Credential: credentialOf(body.Credential),
	})
	if err != nil {
		writeRefusal(w, log, err)
		return
	}
	writeSignIn(w, r, log, a.Auth, signed, nil)
}

func credentialOf(c *desktopCredential) *auth.DeviceCredential {
	if c == nil || c.DeviceID == "" {
		return nil
	}
	return &auth.DeviceCredential{DeviceID: c.DeviceID, DeviceKey: c.DeviceKey}
}

func readBody(w http.ResponseWriter, r *http.Request, dest any) bool {
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dest); err != nil {
		status := http.StatusBadRequest
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			status = http.StatusRequestEntityTooLarge
		}
		writeProblem(w, status, CodeBadRequest)
		return false
	}
	return true
}

type recoveryCodesBody struct {
	Codes []string `json:"codes"`
}

type signInBody struct {
	Owner             json.RawMessage    `json:"owner"`
	Device            json.RawMessage    `json:"device"`
	Session           json.RawMessage    `json:"session"`
	Tokens            json.RawMessage    `json:"tokens"`
	DeviceKey         *string            `json:"deviceKey"`
	RecoveryCodesLeft int                `json:"recoveryCodesLeft"`
	RecoveryCodes     *recoveryCodesBody `json:"recoveryCodes,omitempty"`
}

// writeSignIn writes a CreateOwnerResult (codes set, 201) or a SignInResult (codes nil, 200).
func writeSignIn(w http.ResponseWriter, r *http.Request, log *slog.Logger, svc *auth.Service, signed *auth.SignedIn, codes []string) {
	body, err := signInParts(r, svc, signed, codes)
	if err != nil {
		writeRefusal(w, log, err)
		return
	}
	status := http.StatusOK
	if codes != nil {
		status = http.StatusCreated
	}
	writeJSON(w, status, body)
}

func signInParts(r *http.Request, svc *auth.Service, signed *auth.SignedIn, codes []string) (signInBody, error) {
	if signed == nil || signed.Device == nil || signed.Session == nil {
		return signInBody{}, errors.New("sign-in was incomplete")
	}
	owner, err := svc.Owner(r.Context(), signed.Device.UserID)
	if err != nil {
		return signInBody{}, err
	}
	left := len(codes)
	if codes == nil {
		left, err = svc.RecoveryCodesLeft(r.Context(), signed.Device.UserID)
		if err != nil {
			return signInBody{}, err
		}
	}
	raw, err := marshalParts(owner.Message(), domainDevice(signed.Device), session(signed.Session), tokens(signed.Tokens))
	if err != nil {
		return signInBody{}, err
	}
	body := signInBody{
		Owner: raw[0], Device: raw[1], Session: raw[2], Tokens: raw[3], RecoveryCodesLeft: left,
	}
	if signed.IsNew && signed.DeviceKey != "" {
		key := signed.DeviceKey
		body.DeviceKey = &key
	}
	if codes != nil {
		body.RecoveryCodes = &recoveryCodesBody{Codes: codes}
	}
	return body, nil
}

func marshalParts(messages ...proto.Message) ([]json.RawMessage, error) {
	out := make([]json.RawMessage, len(messages))
	for i, message := range messages {
		raw, err := schema.MarshalJSON(message)
		if err != nil {
			return nil, err
		}
		out[i] = raw
	}
	return out, nil
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	raw, err := json.Marshal(body)
	if err != nil {
		writeProblem(w, http.StatusInternalServerError, CodeInternal)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_, _ = w.Write(raw)
}

func writeRefusal(w http.ResponseWriter, log *slog.Logger, err error) {
	if log == nil {
		log = slog.New(slog.DiscardHandler)
	}
	problem := toProblem(context.Background(), log, time.Now, "desktop", err)
	body := ApiErrorOf(problem)
	if body == nil {
		writeProblem(w, httpStatusOf(connect.CodeOf(problem)), CodeInternal)
		return
	}
	raw, merr := schema.MarshalJSON(body)
	if merr != nil {
		writeProblem(w, http.StatusInternalServerError, CodeInternal)
		return
	}
	if body.RetryAfterSeconds != nil {
		w.Header().Set("Retry-After", strconv.Itoa(int(math.Round(body.GetRetryAfterSeconds()))))
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(httpStatusOf(connect.CodeOf(problem)))
	_, _ = w.Write(raw)
}

// httpStatusOf is connect's HTTP mapping (connecthttp connectCodeToHTTP). A code it does not
// list is 500.
func httpStatusOf(code connect.Code) int {
	status, ok := connectHTTP[code]
	if !ok {
		return http.StatusInternalServerError
	}
	return status
}

var connectHTTP = map[connect.Code]int{
	connect.CodeCanceled:           499,
	connect.CodeInvalidArgument:    http.StatusBadRequest,
	connect.CodeDeadlineExceeded:   http.StatusGatewayTimeout,
	connect.CodeNotFound:           http.StatusNotFound,
	connect.CodeAlreadyExists:      http.StatusConflict,
	connect.CodePermissionDenied:   http.StatusForbidden,
	connect.CodeResourceExhausted:  http.StatusTooManyRequests,
	connect.CodeFailedPrecondition: http.StatusBadRequest,
	connect.CodeAborted:            http.StatusConflict,
	connect.CodeOutOfRange:         http.StatusBadRequest,
	connect.CodeUnimplemented:      http.StatusNotImplemented,
	connect.CodeInternal:           http.StatusInternalServerError,
	connect.CodeUnavailable:        http.StatusServiceUnavailable,
	connect.CodeDataLoss:           http.StatusInternalServerError,
	connect.CodeUnauthenticated:    http.StatusUnauthorized,
}
