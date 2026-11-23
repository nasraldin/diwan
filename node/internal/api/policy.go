package api

import (
	"context"
	"sync"

	"connectrpc.com/connect/v2"

	"node/internal/policy"
)

// GatedProcedures are Connect procedure paths that must call RecordAuthorisation with an
// Allowed result before returning successfully. Auth and session methods are not listed:
// their access rules (DIW-958) are enough. Action routes (runs, DIW-965) register here.
var (
	gatedMu         sync.RWMutex
	gatedProcedures = map[string]bool{}
)

// SetGatedProcedure marks procedure as requiring a policy authorisation (tests and future
// action routes). An empty procedure is ignored.
func SetGatedProcedure(procedure string, gated bool) {
	if procedure == "" {
		return
	}
	gatedMu.Lock()
	defer gatedMu.Unlock()
	if gated {
		gatedProcedures[procedure] = true
	} else {
		delete(gatedProcedures, procedure)
	}
}

func isGated(procedure string) bool {
	gatedMu.RLock()
	defer gatedMu.RUnlock()
	return gatedProcedures[procedure]
}

// ProcedureGated reports whether procedure must record an Allowed authorisation before it
// can succeed. A caller that offers the procedure (the MCP server) hides it until it has a
// result policy.Allowed accepts. The API still enforces the gate on the call.
func ProcedureGated(procedure string) bool {
	return isGated(procedure)
}

type authorisationKey struct{}
type gateCheckedKey struct{}

type gateChecked struct{ ok bool }

// RecordAuthorisation stores the policy result for a gated method. Refuses when the result
// is not Allowed (fail closed). Handlers of gated procedures must call it before any side effect.
func RecordAuthorisation(ctx context.Context, result policy.AuthorisationResult) (context.Context, error) {
	if !policy.Allowed(result) {
		return ctx, Problem(connect.CodePermissionDenied, CodeForbidden)
	}
	ctx = context.WithValue(ctx, authorisationKey{}, result)
	if g, ok := ctx.Value(gateCheckedKey{}).(*gateChecked); ok {
		g.ok = true
	}
	return ctx, nil
}

// AuthorisationFrom returns the authorisation recorded for this call, if any.
func AuthorisationFrom(ctx context.Context) (policy.AuthorisationResult, bool) {
	r, ok := ctx.Value(authorisationKey{}).(policy.AuthorisationResult)
	return r, ok
}

// RequireAuthorisation fails closed when no Allowed authorisation was recorded.
func RequireAuthorisation(ctx context.Context) (policy.AuthorisationResult, error) {
	r, ok := AuthorisationFrom(ctx)
	if !ok || !policy.Allowed(r) {
		return policy.AuthorisationResult{}, Problem(connect.CodePermissionDenied, CodeForbidden)
	}
	return r, nil
}

// gatedStream refuses Send until RecordAuthorisation has marked the gate checked, so a
// gated handler cannot deliver a response without a decision (fail closed).
type gatedStream struct {
	connect.ServerStream
	checked *gateChecked
}

func (g gatedStream) Send(msg any) error {
	if g.checked == nil || !g.checked.ok {
		return Problem(connect.CodePermissionDenied, CodeForbidden)
	}
	return g.ServerStream.Send(msg)
}

// policyInterceptor requires gated procedures to record an Allowed authorisation before
// sending a response. A gated method that sends without a decision fails closed.
func policyInterceptor() connect.ServerInterceptor {
	return func(next connect.ServerFunc) connect.ServerFunc {
		return func(ctx context.Context, spec connect.Spec, stream connect.ServerStream) error {
			if !isGated(spec.Procedure) {
				return next(ctx, spec, stream)
			}
			checked := &gateChecked{}
			return next(
				context.WithValue(ctx, gateCheckedKey{}, checked),
				spec,
				gatedStream{ServerStream: stream, checked: checked},
			)
		}
	}
}
