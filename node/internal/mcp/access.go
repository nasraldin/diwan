package mcp

import (
	"time"

	"google.golang.org/protobuf/reflect/protoreflect"

	"node/internal/api"
	"node/internal/auth"
	optionsv1 "node/internal/gen/app/options/v1"
)

// MayUse reports whether session may call method at now. It is the method's access
// rule: api.AccessOf and auth.Decide. A method with no rule is refused to everyone.
func MayUse(method protoreflect.MethodDescriptor, session *auth.Session, now time.Time) bool {
	access := api.AccessOf(method)
	if access == nil {
		return false
	}
	kind, ok := accessKind(access.GetKind())
	if !ok {
		return false
	}
	return auth.Decide(session, now, auth.Access{Kind: kind, StepUp: access.GetStepUp()}) == auth.DecisionOK
}

func accessKind(kind optionsv1.AccessKind) (string, bool) {
	switch kind {
	case optionsv1.AccessKind_ACCESS_KIND_PUBLIC:
		return "public", true
	case optionsv1.AccessKind_ACCESS_KIND_SESSION:
		return "session", true
	case optionsv1.AccessKind_ACCESS_KIND_OWNER:
		return "owner", true
	default:
		return "", false
	}
}
