package mcp

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"

	"google.golang.org/protobuf/reflect/protoreflect"

	"node/internal/api"
	"node/internal/auth"
	"node/internal/cli"
	"node/internal/policy"
)

// errUnknownTool is a tool name that is not a unary schema method.
var errUnknownTool = errors.New("mcp: unknown tool")

// Server lists and calls schema methods for one caller.
// Set the address, token and client before Serve. Session, when set, is the caller
// and no probe runs. Gate, when set, supplies the authorisation for a gated procedure;
// without one, a gated method is not listed (fail closed). The call still goes to the API.
type Server struct {
	BaseURL string
	Token   string
	HTTP    *http.Client
	Version string
	Session *auth.Session
	Now     func() time.Time
	Gate    func(procedure string) (policy.AuthorisationResult, bool)

	mu       sync.Mutex
	probed   bool
	resolved *auth.Session
}

// List is the tools this caller may use, one per unary method, in name order.
func (s *Server) List(ctx context.Context) []Tool {
	session := s.session(ctx)
	now := s.now()
	var out []Tool
	for _, method := range unaryMethods() {
		if !s.visible(method, session, now) {
			continue
		}
		out = append(out, toolFor(method))
	}
	slices.SortFunc(out, func(a, b Tool) int { return strings.Compare(a.Name, b.Name) })
	return out
}

func (s *Server) visible(method protoreflect.MethodDescriptor, session *auth.Session, now time.Time) bool {
	if !MayUse(method, session, now) {
		return false
	}
	procedure := procedureOf(method)
	if !api.ProcedureGated(procedure) {
		return true
	}
	if s.Gate == nil {
		return false
	}
	result, ok := s.Gate(procedure)
	return ok && policy.Allowed(result)
}

// Result is the text an agent reads. IsError is a tool failure, not a protocol failure.
type Result struct {
	Content string
	IsError bool
}

// Call runs the tool. A method this caller may not use is refused before any request,
// so the handler does not run. An allowed call is the API call.
func (s *Server) Call(ctx context.Context, name string, args []byte) (Result, error) {
	method := cli.MethodByCommand(name)
	if method == nil || method.IsStreamingClient() || method.IsStreamingServer() {
		return Result{}, fmt.Errorf("%w: %s", errUnknownTool, name)
	}
	if !MayUse(method, s.session(ctx), s.now()) {
		return Result{Content: "not allowed", IsError: true}, nil
	}
	raw, err := cli.Call(ctx, method, cli.CallOptions{
		BaseURL: s.BaseURL, Token: s.Token, Input: args, HTTP: s.HTTP,
	})
	if err != nil {
		return Result{Content: err.Error(), IsError: true}, nil
	}
	return Result{Content: string(raw), IsError: false}, nil
}

func (s *Server) session(ctx context.Context) *auth.Session {
	s.mu.Lock()
	if s.Session != nil {
		session := s.Session
		s.mu.Unlock()
		return session
	}
	if s.probed {
		session := s.resolved
		s.mu.Unlock()
		return session
	}
	token, base, client, now := s.Token, s.BaseURL, s.HTTP, s.now()
	s.mu.Unlock()

	resolved := classifyToken(ctx, token, base, client, now)

	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.probed {
		s.probed = true
		s.resolved = resolved
	}
	return s.resolved
}

func (s *Server) now() time.Time {
	if s != nil && s.Now != nil {
		return s.Now()
	}
	return time.Now().UTC()
}
