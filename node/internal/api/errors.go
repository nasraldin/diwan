package api

import (
	"context"
	"errors"
	"log/slog"
	"math"
	"strings"
	"time"

	validatepb "buf.build/gen/go/bufbuild/protovalidate/protocolbuffers/go/buf/validate"
	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connectproto"
	"github.com/jackc/pgx/v5/pgconn"
	"google.golang.org/protobuf/proto"

	"node/internal/auth"
	domainv1 "node/internal/gen/app/domain/v1"
)

// Problem is a refusal with the stable ApiError code clients branch on (packages/contracts
// ApiErrorCode; clients show `error.<code>` from packages/i18n). Every error the API returns is
// one: the code travels as the Connect error's message and, in full, as an ApiError detail.
func Problem(code connect.Code, apiCode string, issues ...*domainv1.ApiIssue) *connect.Error {
	return problem(code, &domainv1.ApiError{Code: apiCode, Issues: issues})
}

func problem(code connect.Code, body *domainv1.ApiError) *connect.Error {
	err := connect.NewError(code, body.GetCode())
	if detail, derr := connectproto.NewErrorDetail(body); derr == nil {
		err = err.WithDetail(detail)
	}
	return err
}

// retryAfter is a refusal that says when to try again (too_many_attempts, rate_limited).
func retryAfter(apiCode string, wait time.Duration) *connect.Error {
	seconds := math.Max(1, math.Ceil(wait.Seconds()))
	return problem(connect.CodeResourceExhausted, &domainv1.ApiError{Code: apiCode, RetryAfterSeconds: proto.Float64(seconds)})
}

// ApiErrorOf reads the ApiError a Connect error carries, if any.
func ApiErrorOf(err error) *domainv1.ApiError {
	var cerr *connect.Error
	if !errors.As(err, &cerr) {
		return nil
	}
	for _, d := range cerr.Details() {
		if m, derr := connectproto.UnmarshalErrorDetail(d); derr == nil {
			if body, ok := m.(*domainv1.ApiError); ok {
				return body
			}
		}
	}
	return nil
}

// errorsInterceptor is the outermost interceptor: whatever a method returns leaves as a Problem
// (apps/server/src/http/errors.ts registerErrorHandling). Unknown failures are logged and
// answered `internal`, with no detail of the cause.
func errorsInterceptor(log *slog.Logger, now func() time.Time) connect.ServerInterceptor {
	return func(next connect.ServerFunc) connect.ServerFunc {
		return func(ctx context.Context, spec connect.Spec, stream connect.ServerStream) error {
			err := next(ctx, spec, stream)
			if err == nil {
				return nil
			}
			return toProblem(ctx, log, now, spec.Procedure, err)
		}
	}
}

// toProblem maps an error to the Problem the TypeScript server answers for it.
func toProblem(ctx context.Context, log *slog.Logger, now func() time.Time, procedure string, err error) error {
	if ApiErrorOf(err) != nil {
		return err
	}
	if v := violations(err); v != nil {
		return Problem(connect.CodeInvalidArgument, CodeBadRequest, issuesOf(v)...)
	}
	if p := secondFactorProblem(ctx, err); p != nil {
		return p
	}
	var locked *auth.Locked
	var refused *auth.PasswordRefused
	switch {
	case errors.As(err, &locked):
		return retryAfter(CodeTooManyAttempts, locked.Until.Sub(now()))
	case errors.As(err, &refused):
		return Problem(connect.CodeInvalidArgument, CodeBadRequest, &domainv1.ApiIssue{
			Path: []string{"body", "password"}, Message: passwordKey(refused.Check),
		})
	case errors.Is(err, auth.ErrSignInFailed), errors.Is(err, auth.ErrRefreshReused):
		return Problem(connect.CodeUnauthenticated, CodeUnauthorized)
	case errors.Is(err, auth.ErrTOTPRequired):
		return Problem(connect.CodeUnauthenticated, CodeTotpRequired)
	case errors.Is(err, auth.ErrAccountExists):
		return Problem(connect.CodeAlreadyExists, CodeOwnerExists)
	case errors.Is(err, auth.ErrSetupCodeRequired):
		return Problem(connect.CodePermissionDenied, CodeSetupCodeRequired)
	case errors.Is(err, auth.ErrForbidden):
		return Problem(connect.CodePermissionDenied, CodeForbidden)
	case errors.Is(err, auth.ErrNotFound):
		return Problem(connect.CodeNotFound, CodeNotFound)
	case errors.Is(err, auth.ErrInvitationUnusable):
		return Problem(connect.CodeNotFound, CodeInvitationUnusable)
	case errors.Is(err, auth.ErrLastOwner):
		return Problem(connect.CodeFailedPrecondition, CodeLastOwner)
	case errors.Is(err, auth.ErrAddressTaken):
		return Problem(connect.CodeAlreadyExists, CodeAddressTaken)
	case databaseUnavailable(err):
		log.WarnContext(ctx, "database unavailable", "procedure", procedure, "error", err)
		return Problem(connect.CodeUnavailable, CodeUnavailable)
	}
	var cerr *connect.Error
	if errors.As(err, &cerr) && cerr.Code() != connect.CodeInternal && cerr.Code() != connect.CodeUnknown {
		// The transport's own refusals: bad JSON, unknown method, a message too large.
		if cerr.Code() == connect.CodeUnimplemented || cerr.Code() == connect.CodeNotFound {
			return Problem(connect.CodeNotFound, CodeNotFound)
		}
		return Problem(cerr.Code(), CodeBadRequest)
	}
	log.ErrorContext(ctx, "request failed", "procedure", procedure, "error", err)
	return Problem(connect.CodeInternal, CodeInternal)
}

// secondFactorProblem maps the errors of DIW-957's methods (apps/server/src/routes/auth.ts), or
// is nil for any other error.
func secondFactorProblem(ctx context.Context, err error) error {
	var denied *auth.AccessDenied
	var limited *auth.ChallengeLimited
	switch {
	case errors.As(err, &denied):
		// The session changed while the request waited for its locks.
		info, _ := connect.CallInfoForServerContext(ctx)
		return unauthorised(info, decisionCode(denied.Decision))
	case errors.As(err, &limited):
		return retryAfter(CodeChallengeRateLimited, time.Duration(limited.RetryAfterSeconds)*time.Second)
	case errors.Is(err, auth.ErrWrongCode):
		return Problem(connect.CodeInvalidArgument, CodeBadRequest, &domainv1.ApiIssue{
			Path: []string{"body", "code"}, Message: "validation.twoStepCodeWrong",
		})
	case errors.Is(err, auth.ErrTwoStepEnabled):
		return Problem(connect.CodeAlreadyExists, CodeTwoStepEnabled)
	case errors.Is(err, auth.ErrNoPasskey):
		// 409, as today: Aborted is the code the Connect protocol answers with 409 besides
		// AlreadyExists (connectrpc.com/connect/v2 connecthttp/protocol_connect.go,
		// connectCodeToHTTP); FailedPrecondition would be 400.
		return Problem(connect.CodeAborted, CodeNoPasskey)
	case errors.Is(err, auth.ErrBadPasskey):
		return Problem(connect.CodeInvalidArgument, CodeBadRequest)
	case errors.Is(err, auth.ErrSecondFactorsOff):
		// A node built without them does not serve their methods.
		return Problem(connect.CodeUnimplemented, CodeNotFound)
	}
	return nil
}

// decisionCode is the ApiError code of an access decision that refuses.
func decisionCode(d auth.Decision) string {
	switch d {
	case auth.DecisionSessionLocked:
		return CodeSessionLocked
	case auth.DecisionReauthRequired:
		return CodeReauthRequired
	default:
		return CodeUnauthorized
	}
}

// passwordKey is the validation key for a refused new password (packages/contracts messages).
func passwordKey(check auth.PasswordCheck) string {
	switch check {
	case auth.PasswordTooShort:
		return "validation.passwordTooShort"
	case auth.PasswordTooLong:
		return "validation.passwordTooLong"
	case auth.PasswordBreached:
		return "validation.passwordBreached"
	}
	return "validation.issue.custom"
}

// unavailableCodes are the PostgreSQL error classes that mean "the database is not reachable
// right now" (apps/server/src/http/errors.ts UNAVAILABLE_CODES): admin shutdown, cannot connect
// now, and every connection exception (class 08).
var unavailableCodes = map[string]bool{"57P01": true, "57P03": true}

func databaseUnavailable(err error) bool {
	var pg *pgconn.PgError
	if errors.As(err, &pg) {
		return unavailableCodes[pg.Code] || strings.HasPrefix(pg.Code, "08")
	}
	var connect *pgconn.ConnectError
	return errors.As(err, &connect)
}

// violations is the protovalidate result a validation failure carries.
func violations(err error) *validatepb.Violations {
	var cerr *connect.Error
	if !errors.As(err, &cerr) || cerr.Code() != connect.CodeInvalidArgument {
		return nil
	}
	for _, d := range cerr.Details() {
		if m, derr := connectproto.UnmarshalErrorDetail(d); derr == nil {
			if v, ok := m.(*validatepb.Violations); ok {
				return v
			}
		}
	}
	return nil
}

// issuesOf turns protovalidate's violations into ApiIssues: the path in the request body, and
// the validation key packages/i18n shows (validation.issue.<code>, as Zod's issue codes map).
func issuesOf(v *validatepb.Violations) []*domainv1.ApiIssue {
	issues := make([]*domainv1.ApiIssue, 0, len(v.GetViolations()))
	for _, violation := range v.GetViolations() {
		path := []string{"body"}
		for _, el := range violation.GetField().GetElements() {
			path = append(path, el.GetFieldName())
		}
		issues = append(issues, &domainv1.ApiIssue{Path: path, Message: keyOf(violation)})
	}
	return issues
}

// keyOf is the message key of one violation. A rule whose message is a key already
// (`validation.clockTime`, from the schema's CEL rules) keeps it; others map by rule kind.
func keyOf(v *validatepb.Violation) string {
	if msg := v.GetMessage(); strings.HasPrefix(msg, "validation.") {
		return msg
	}
	rule := v.GetRuleId()
	kind := rule[strings.LastIndex(rule, ".")+1:]
	switch kind {
	case "min_len", "min_bytes", "min_items", "min_pairs", "gte", "gt":
		return "validation.issue.too_small"
	case "max_len", "max_bytes", "max_items", "max_pairs", "lte", "lt":
		return "validation.issue.too_big"
	case "pattern", "uuid", "email", "uri", "hostname", "ip", "prefix", "suffix", "contains":
		return "validation.issue.invalid_format"
	case "in", "not_in", "const", "defined_only", "len":
		return "validation.issue.invalid_value"
	case "required":
		return "validation.issue.invalid_type"
	}
	return "validation.issue.custom"
}
