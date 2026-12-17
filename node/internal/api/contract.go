package api

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"buf.build/go/protovalidate"
	"connectrpc.com/connect/v2"
	"google.golang.org/protobuf/encoding/protojson"

	"node/internal/auth"
	authv1 "node/internal/gen/app/auth/v1"
	eventsv1 "node/internal/gen/app/events/v1"
	ownerv1 "node/internal/gen/app/owner/v1"
	runsv1 "node/internal/gen/app/runs/v1"
	usagev1 "node/internal/gen/app/usage/v1"
	workspacesv1 "node/internal/gen/app/workspaces/v1"
	"node/internal/runs"
	"node/internal/schema"
)

// contract is the HTTP the desktop already speaks (packages/contracts), beside Connect.
// The command line keeps Connect. These routes call the same services.
type contract struct {
	authn   Authenticator
	limits  *RateLimiter
	log     *slog.Logger
	auth    *AuthServer
	owner   *OwnerServer
	spaces  *WorkspaceServer
	usage   *UsageServer
	events  *EventServer
	devices *DeviceServer
	runs    *runs.Service
}

func mountContract(mux *http.ServeMux, o Options) {
	if o.Services.Auth == nil {
		return
	}
	h := &contract{
		authn: o.Authn, limits: o.Limits, log: o.Log,
		auth: o.Services.Auth, owner: o.Services.Owner, spaces: o.Services.Workspaces,
		usage: o.Services.Usage, events: o.Services.Events, devices: o.Services.Devices,
		runs: o.Services.Runs,
	}
	if h.log == nil {
		h.log = slog.New(slog.DiscardHandler)
	}
	mux.HandleFunc("GET /v1/auth/status", h.authStatus)
	mux.HandleFunc("POST /v1/owner", h.createOwner)
	mux.HandleFunc("GET /v1/owner", h.getOwner)
	mux.HandleFunc("PATCH /v1/owner", h.updateOwner)
	mux.HandleFunc("POST /v1/auth/sign-in/password", h.signInPassword)
	mux.HandleFunc("POST /v1/auth/sign-in/recovery-code", h.signInRecovery)
	mux.HandleFunc("POST /v1/auth/sign-in/passkey/options", h.passkeySignInOptions)
	mux.HandleFunc("POST /v1/auth/sign-in/passkey", h.signInPasskey)
	mux.HandleFunc("POST /v1/auth/refresh", h.refresh)
	mux.HandleFunc("POST /v1/auth/sign-out", h.signOut)
	mux.HandleFunc("POST /v1/auth/passkeys/options", h.passkeyRegistrationOptions)
	mux.HandleFunc("POST /v1/auth/passkeys", h.addPasskey)
	mux.HandleFunc("POST /v1/auth/recovery-codes", h.regenerateRecoveryCodes)
	mux.HandleFunc("GET /v1/workspaces", h.listWorkspaces)
	mux.HandleFunc("POST /v1/workspaces", h.createWorkspace)
	mux.HandleFunc("GET /v1/usage", h.getUsage)
	mux.HandleFunc("GET /v1/events", h.listEvents)
	mux.HandleFunc("GET /v1/events/stream", h.eventStream)
	mux.HandleFunc("GET /v1/devices", h.listDevices)
	mux.HandleFunc("POST /v1/devices/{deviceId}/revoke", h.revokeDevice)
	mux.HandleFunc("POST /v1/devices/{deviceId}/confirm", h.confirmDevice)
	mux.HandleFunc("GET /v1/runs", h.listRuns)
	mux.HandleFunc("GET /v1/runs/{runId}", h.getRun)
	mux.HandleFunc("GET /v1/runs/{runId}/events", h.listRunEvents)
	mux.HandleFunc("POST /v1/runs", h.startRun)
	mux.HandleFunc("POST /v1/runs/{runId}/pause", h.pauseRun)
	mux.HandleFunc("POST /v1/runs/{runId}/resume", h.resumeRun)
	mux.HandleFunc("POST /v1/runs/{runId}/stop", h.stopRun)
}

func (h *contract) authStatus(w http.ResponseWriter, r *http.Request) {
	res, err := h.auth.GetAuthStatus(h.public(r), &authv1.GetAuthStatusRequest{})
	if err != nil {
		h.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{
		"ownerExists": res.GetHasOwner(), "setupCodeRequired": res.GetSetupCodeRequired(),
	})
}

func (h *contract) createOwner(w http.ResponseWriter, r *http.Request) {
	if !h.limit(w, r) {
		return
	}
	var req authv1.CreateFirstAccountRequest
	if !h.read(w, r, &req) {
		return
	}
	signed, err := h.auth.Auth.CreateFirstAccount(h.public(r), h.auth.Setup, auth.FirstAccount{
		FullName: req.GetFullName(), PreferredName: req.GetPreferredName(), Email: req.GetEmail(),
		Timezone: req.GetTimezone(), Password: req.GetPassword(), SetupCode: req.GetSetupCode(),
		CodeRequired: h.auth.setupCodeRequired(requestPeer(r.RemoteAddr)), Device: deviceInfo(req.GetDevice()),
	})
	if err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeSignIn(w, r, http.StatusCreated, signed, signed.RecoveryCodes)
}

func (h *contract) signInPassword(w http.ResponseWriter, r *http.Request) {
	if !h.limit(w, r) {
		return
	}
	var req authv1.SignInWithPasswordRequest
	if !h.read(w, r, &req) {
		return
	}
	signed, err := h.auth.Auth.SignInWithPassword(h.public(r), auth.PasswordSignIn{
		Email: req.GetEmail(), Password: req.GetPassword(), TwoStepCode: req.GetTwoStepCode(),
		Device: deviceInfo(req.GetDevice()), Credential: credential(req.GetCredential()),
	})
	if err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeSignIn(w, r, http.StatusOK, signed, nil)
}

func (h *contract) signInRecovery(w http.ResponseWriter, r *http.Request) {
	if !h.limit(w, r) {
		return
	}
	var req authv1.SignInWithRecoveryCodeRequest
	if !h.read(w, r, &req) {
		return
	}
	signed, err := h.auth.Auth.SignInWithRecoveryCode(h.public(r), auth.RecoveryCodeSignIn{
		Email: req.GetEmail(), Code: req.GetRecoveryCode(),
		Device: deviceInfo(req.GetDevice()), Credential: credential(req.GetCredential()),
	})
	if err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeSignIn(w, r, http.StatusOK, signed, nil)
}

func (h *contract) passkeySignInOptions(w http.ResponseWriter, r *http.Request) {
	if !h.limit(w, r) {
		return
	}
	res, err := h.auth.GetPasskeySignInOptions(h.public(r), &authv1.GetPasskeySignInOptionsRequest{})
	h.writeMessage(w, r, http.StatusOK, res.GetChallenge(), err)
}

func (h *contract) signInPasskey(w http.ResponseWriter, r *http.Request) {
	if !h.limit(w, r) {
		return
	}
	var req authv1.SignInWithPasskeyRequest
	if !h.read(w, r, &req) {
		return
	}
	response, err := browserJSON(req.GetResponse())
	if err != nil {
		h.fail(w, r, auth.ErrSignInFailed)
		return
	}
	signed, err := h.auth.Auth.SignInWithPasskey(h.public(r), auth.PasskeySignIn{
		ChallengeID: req.GetChallengeId(), Response: response,
		Device: deviceInfo(req.GetDevice()), Credential: credential(req.GetCredential()),
	})
	if err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeSignIn(w, r, http.StatusOK, signed, nil)
}

func (h *contract) refresh(w http.ResponseWriter, r *http.Request) {
	if !h.limit(w, r) {
		return
	}
	var req authv1.RefreshRequest
	if !h.read(w, r, &req) {
		return
	}
	cred := credential(req.GetCredential())
	if cred == nil {
		h.fail(w, r, Problem(connect.CodeInvalidArgument, CodeBadRequest))
		return
	}
	pair, err := h.auth.Auth.Refresh(h.public(r), req.GetRefreshToken(), *cred)
	if err != nil || pair == nil {
		if err == nil {
			err = auth.ErrSignInFailed
		}
		h.fail(w, r, err)
		return
	}
	h.writeMessage(w, r, http.StatusOK, tokens(*pair), nil)
}

func (h *contract) signOut(w http.ResponseWriter, r *http.Request) {
	ctx, ok := h.authorise(w, r, auth.Access{Kind: "session"})
	if !ok {
		return
	}
	c, _ := CallerFrom(ctx)
	if err := h.auth.Auth.SignOut(ctx, c.Session.ID); err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeMessage(w, r, http.StatusOK, session(c.Session), nil)
}

func (h *contract) passkeyRegistrationOptions(w http.ResponseWriter, r *http.Request) {
	ctx, ok := h.stepUp(w, r)
	if !ok {
		return
	}
	res, err := h.auth.GetPasskeyRegistrationOptions(ctx, &authv1.GetPasskeyRegistrationOptionsRequest{})
	h.writeMessage(w, r, http.StatusOK, res.GetChallenge(), err)
}

func (h *contract) addPasskey(w http.ResponseWriter, r *http.Request) {
	ctx, ok := h.stepUp(w, r)
	if !ok {
		return
	}
	var req authv1.AddPasskeyRequest
	if !h.read(w, r, &req) {
		return
	}
	res, err := h.auth.AddPasskey(ctx, &req)
	h.writeMessage(w, r, http.StatusCreated, res.GetPasskey(), err)
}

func (h *contract) regenerateRecoveryCodes(w http.ResponseWriter, r *http.Request) {
	ctx, ok := h.stepUp(w, r)
	if !ok {
		return
	}
	res, err := h.auth.RegenerateRecoveryCodes(ctx, &authv1.RegenerateRecoveryCodesRequest{})
	if err != nil {
		h.fail(w, r, err)
		return
	}
	codes := res.GetCodes()
	if codes == nil {
		codes = []string{}
	}
	writeJSON(w, http.StatusOK, map[string][]string{"codes": codes})
}

func serviceAvailable(w http.ResponseWriter, present bool) bool {
	if !present {
		writeProblem(w, http.StatusNotFound, CodeNotFound)
	}
	return present
}

func (h *contract) getOwner(w http.ResponseWriter, r *http.Request) {
	ctx, ok := h.ownerContext(w, r)
	if !ok || !serviceAvailable(w, h.owner != nil) {
		return
	}
	res, err := h.owner.GetOwner(ctx, &ownerv1.GetOwnerRequest{})
	h.writeMessage(w, r, http.StatusOK, res.GetOwner(), err)
}

func (h *contract) updateOwner(w http.ResponseWriter, r *http.Request) {
	ctx, ok := h.ownerContext(w, r)
	if !ok || !serviceAvailable(w, h.owner != nil) {
		return
	}
	var req ownerv1.UpdateOwnerRequest
	if !h.read(w, r, &req) {
		return
	}
	res, err := h.owner.UpdateOwner(ctx, &req)
	h.writeMessage(w, r, http.StatusOK, res.GetOwner(), err)
}

func (h *contract) listWorkspaces(w http.ResponseWriter, r *http.Request) {
	ctx, ok := h.ownerContext(w, r)
	if !ok || !serviceAvailable(w, h.spaces != nil) {
		return
	}
	res, err := h.spaces.ListWorkspaces(ctx, &workspacesv1.ListWorkspacesRequest{})
	h.writeMessage(w, r, http.StatusOK, res, err)
}

func (h *contract) createWorkspace(w http.ResponseWriter, r *http.Request) {
	ctx, ok := h.ownerContext(w, r)
	if !ok || !serviceAvailable(w, h.spaces != nil) {
		return
	}
	var req workspacesv1.CreateWorkspaceRequest
	if !h.read(w, r, &req) {
		return
	}
	res, err := h.spaces.CreateWorkspace(ctx, &req)
	h.writeMessage(w, r, http.StatusCreated, res.GetWorkspace(), err)
}

func (h *contract) getUsage(w http.ResponseWriter, r *http.Request) {
	ctx, ok := h.ownerContext(w, r)
	if !ok || !serviceAvailable(w, h.usage != nil) {
		return
	}
	period := r.URL.Query().Get("period")
	if period != "" && period != "today" {
		h.fail(w, r, Problem(connect.CodeInvalidArgument, CodeBadRequest))
		return
	}
	res, err := h.usage.GetUsage(ctx, &usagev1.GetUsageRequest{})
	h.writeMessage(w, r, http.StatusOK, res.GetSummary(), err)
}

func (h *contract) listEvents(w http.ResponseWriter, r *http.Request) {
	ctx, ok := h.ownerContext(w, r)
	if !ok || !serviceAvailable(w, h.events != nil) {
		return
	}
	after, limit, err := pageQuery(r, 0, defaultEventPage)
	if err != nil || after < 0 || limit < 1 || limit > 500 {
		h.fail(w, r, Problem(connect.CodeInvalidArgument, CodeBadRequest))
		return
	}
	size := int32(limit)
	res, err := h.events.ListEvents(ctx, &eventsv1.ListEventsRequest{After: after, Limit: &size})
	h.writeMessage(w, r, http.StatusOK, res, err)
}

func (h *contract) listDevices(w http.ResponseWriter, r *http.Request) {
	ctx, ok := h.ownerContext(w, r)
	if !ok || !serviceAvailable(w, h.devices != nil) {
		return
	}
	c, _ := CallerFrom(ctx)
	list, err := h.devices.Auth.ListDevices(ctx, c.UserID)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	raw := make([]json.RawMessage, 0, len(list))
	for i := range list {
		body, err := schema.MarshalJSON(domainDevice(&list[i]))
		if err != nil {
			h.fail(w, r, err)
			return
		}
		raw = append(raw, body)
	}
	writeJSON(w, http.StatusOK, map[string]any{"devices": raw})
}

func (h *contract) revokeDevice(w http.ResponseWriter, r *http.Request) {
	h.deviceChange(w, r, true)
}

func (h *contract) confirmDevice(w http.ResponseWriter, r *http.Request) {
	h.deviceChange(w, r, false)
}

func (h *contract) deviceChange(w http.ResponseWriter, r *http.Request, revoke bool) {
	var ctx context.Context
	var ok bool
	if revoke {
		ctx, ok = h.stepUp(w, r)
	} else {
		ctx, ok = h.ownerContext(w, r)
	}
	if !ok || !serviceAvailable(w, h.devices != nil) {
		return
	}
	c, _ := CallerFrom(ctx)
	var device *auth.Device
	var err error
	if revoke {
		device, err = h.devices.Auth.RevokeDevice(ctx, c.UserID, r.PathValue("deviceId"))
	} else {
		device, err = h.devices.Auth.ConfirmDevice(ctx, c.UserID, r.PathValue("deviceId"))
	}
	if err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeMessage(w, r, http.StatusOK, domainDevice(device), nil)
}

func (h *contract) listRuns(w http.ResponseWriter, r *http.Request) {
	ctx, ok := h.ownerContext(w, r)
	if !ok || !serviceAvailable(w, h.runs != nil) {
		return
	}
	scope := r.URL.Query().Get("scope")
	if scope == "" {
		scope = "active"
	}
	if scope != "active" && scope != "recent" {
		h.fail(w, r, Problem(connect.CodeInvalidArgument, CodeBadRequest))
		return
	}
	list, err := h.runs.Store.List(ctx, scope)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	raw, err := messagesOf(list)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"runs": raw})
}

func (h *contract) getRun(w http.ResponseWriter, r *http.Request) {
	ctx, ok := h.ownerContext(w, r)
	if !ok || !serviceAvailable(w, h.runs != nil) {
		return
	}
	record := h.findRun(w, r, ctx)
	if record != nil {
		h.writeMessage(w, r, http.StatusOK, record.Run, nil)
	}
}

func (h *contract) findRun(w http.ResponseWriter, r *http.Request, ctx context.Context) *runs.Record {
	record, err := h.runs.Store.Get(ctx, nil, r.PathValue("runId"), false)
	if err != nil {
		h.fail(w, r, err)
		return nil
	}
	if record == nil {
		writeProblem(w, http.StatusNotFound, CodeNotFound)
	}
	return record
}

func (h *contract) listRunEvents(w http.ResponseWriter, r *http.Request) {
	ctx, ok := h.ownerContext(w, r)
	if !ok || !serviceAvailable(w, h.runs != nil) {
		return
	}
	after, limit, err := pageQuery(r, -1, 500)
	if err != nil || after < -1 || limit < 1 || limit > 500 {
		h.fail(w, r, Problem(connect.CodeInvalidArgument, CodeBadRequest))
		return
	}
	if h.findRun(w, r, ctx) == nil {
		return
	}
	page, err := h.runs.Store.ListEvents(ctx, r.PathValue("runId"), after, int(limit))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	raw, err := messagesOf(page.Events)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"events": raw, "lastSeq": page.LastSeq, "hasMore": page.HasMore})
}

func (h *contract) startRun(w http.ResponseWriter, r *http.Request) {
	h.runCommand(w, r, http.StatusCreated, func(ctx context.Context) (*runs.Record, error) {
		var req runsv1.StartRunRequest
		raw, err := requestBody(r)
		if err != nil || protojson.Unmarshal(raw, &req) != nil {
			return nil, Problem(connect.CodeInvalidArgument, CodeBadRequest)
		}
		req.Title, req.Prompt = strings.TrimSpace(req.Title), strings.TrimSpace(req.Prompt)
		if err := protovalidate.Validate(&req); err != nil {
			return nil, startValidationProblem(err)
		}
		return h.runs.Start(ctx, startInput(&req))
	})
}

// Keep the desktop contract's specific message for a relative folder.
func startValidationProblem(err error) error {
	var invalid *protovalidate.ValidationError
	if !errors.As(err, &invalid) {
		return err
	}
	issues := issuesOf(invalid.ToProto())
	for _, issue := range issues {
		if len(issue.Path) == 2 && issue.Path[1] == "folder" && issue.Message == "validation.issue.invalid_format" {
			issue.Message = "validation.absolutePath"
		}
	}
	return Problem(connect.CodeInvalidArgument, CodeBadRequest, issues...)
}

func (h *contract) pauseRun(w http.ResponseWriter, r *http.Request) {
	h.runCommand(w, r, http.StatusOK, func(ctx context.Context) (*runs.Record, error) {
		return h.runs.Pause(ctx, r.PathValue("runId"))
	})
}

func (h *contract) resumeRun(w http.ResponseWriter, r *http.Request) {
	h.runCommand(w, r, http.StatusCreated, func(ctx context.Context) (*runs.Record, error) {
		return h.runs.Resume(ctx, r.PathValue("runId"))
	})
}

func (h *contract) stopRun(w http.ResponseWriter, r *http.Request) {
	h.runCommand(w, r, http.StatusOK, func(ctx context.Context) (*runs.Record, error) {
		return h.runs.Stop(ctx, r.PathValue("runId"))
	})
}

func (h *contract) runCommand(w http.ResponseWriter, r *http.Request, status int, work func(context.Context) (*runs.Record, error)) {
	ctx, ok := h.ownerContext(w, r)
	if !ok || !serviceAvailable(w, h.runs != nil) {
		return
	}
	record, err := work(ctx)
	if err != nil {
		var refusal *runs.Refusal
		if errors.As(err, &refusal) && refusal.Status == http.StatusBadGateway {
			writeProblem(w, refusal.Status, refusal.Code)
			return
		}
		h.fail(w, r, runProblem(err))
		return
	}
	h.writeMessage(w, r, status, record.Run, nil)
}
