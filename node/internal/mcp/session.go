package mcp

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"connectrpc.com/connect/v2"

	"node/internal/api"
	"node/internal/auth"
	"node/internal/cli"
)

const (
	listDevicesTool = "device.list-devices"
	stepUpProbeTool = "auth.add-passkey"
)

// classifyToken asks the API what this token may do and returns a session auth.Decide
// treats the same way. It never stores the token. ListDevices is a read. AddPasskey is
// sent as {} so schema validation rejects it when the handler reads the request, before
// it can add a passkey, when a recent sign-in would allow the method.
//
// A node that does not serve those methods (today's serve role registers system only)
// fails closed: only public tools are listed. Calls still send the token, so the API
// enforces the rule.
func classifyToken(ctx context.Context, token, base string, client *http.Client, now time.Time) *auth.Session {
	token = strings.TrimSpace(token)
	if token == "" || strings.TrimSpace(base) == "" {
		return nil
	}
	list := cli.MethodByCommand(listDevicesTool)
	if list == nil {
		return nil
	}
	_, err := cli.Call(ctx, list, cli.CallOptions{BaseURL: base, Token: token, HTTP: client, Input: []byte("{}")})
	switch classifyErr(err) {
	case "ok":
		return ownerFromStepUp(ctx, token, base, client, now)
	case "locked":
		return lockedSession(now)
	default:
		return nil
	}
}

func ownerFromStepUp(ctx context.Context, token, base string, client *http.Client, now time.Time) *auth.Session {
	add := cli.MethodByCommand(stepUpProbeTool)
	if add == nil {
		return ownerSession(now, false)
	}
	_, err := cli.Call(ctx, add, cli.CallOptions{BaseURL: base, Token: token, HTTP: client, Input: []byte("{}")})
	kind := classifyErr(err)
	return ownerSession(now, kind == "validation" || kind == "ok")
}

func classifyErr(err error) string {
	if err == nil {
		return "ok"
	}
	var ce *connect.Error
	if !errors.As(err, &ce) {
		return "other"
	}
	switch {
	case ce.Code() == connect.CodeInvalidArgument:
		return "validation"
	case ce.Message() == api.CodeSessionLocked:
		return "locked"
	case ce.Message() == api.CodeReauthRequired:
		return "reauth"
	case ce.Message() == api.CodeUnauthorized:
		return "unauthorised"
	default:
		return "other"
	}
}

func ownerSession(now time.Time, stepUp bool) *auth.Session {
	authenticated := now.Add(-auth.ReauthWindow - time.Minute)
	if stepUp {
		authenticated = now
	}
	return &auth.Session{
		ID: "mcp", DeviceID: "mcp", CreatedAt: now.Add(-time.Hour),
		LastActiveAt: now, AuthenticatedAt: authenticated,
		ExpiresAt: now.Add(24 * time.Hour), IdleLockMinutes: 30,
		AccessExpiresAt: now.Add(10 * time.Minute),
	}
}

func lockedSession(now time.Time) *auth.Session {
	session := ownerSession(now, false)
	session.LastActiveAt = now.Add(-time.Duration(session.IdleLockMinutes)*time.Minute - time.Minute)
	return session
}
