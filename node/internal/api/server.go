package api

import (
	"log/slog"
	"net/http"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"connectrpc.com/validate"

	"node/internal/auth"
	"node/internal/gen/app/auth/v1/authv1connect"
	"node/internal/gen/app/devices/v1/devicesv1connect"
	"node/internal/gen/app/events/v1/eventsv1connect"
	"node/internal/gen/app/owner/v1/ownerv1connect"
	"node/internal/gen/app/people/v1/peoplev1connect"
	"node/internal/gen/app/runners/v1/runnersv1connect"
	"node/internal/gen/app/runs/v1/runsv1connect"
	"node/internal/gen/app/system/v1/systemv1connect"
	"node/internal/gen/app/usage/v1/usagev1connect"
	"node/internal/gen/app/workspaces/v1/workspacesv1connect"
	"node/internal/runs"
)

// Interceptors are what every method of the node's API runs behind, in order: errors leave as
// Problems; the method's access rule and the per-address limit; the policy gate for procedures
// registered with SetGatedProcedure (DIW-967: a gated method without a decision fails closed);
// then the request is checked against the validation rules declared in the schema
// (protovalidate), refused with InvalidArgument and its issues before the handler runs
// (ADR-0025 point 7).
func Interceptors(log *slog.Logger, authn Authenticator, limits *RateLimiter) []connect.ServerInterceptor {
	if log == nil {
		log = slog.New(slog.DiscardHandler)
	}
	now := time.Now
	if authn != nil {
		now = authn.Now
	}
	return []connect.ServerInterceptor{
		errorsInterceptor(log, now),
		accessInterceptor(authn, limits),
		policyInterceptor(),
		validate.NewServerInterceptor(validate.WithValidator(requestValidator{})),
	}
}

// Services are the implementations the node serves.
type Services struct {
	System *System
	Auth   *AuthServer
	// Devices, People, Events, Workspaces, Owner and Usage are served when set.
	Devices    *DeviceServer
	People     *PeopleServer
	Events     *EventServer
	Workspaces *WorkspaceServer
	Owner      *OwnerServer
	Usage      *UsageServer
	// Runner serves runner enrollment, list, revocation, provider accounts, and the runner channel (DIW-960).
	Runner *RunnerServer
	// Runs serves the run routes the desktop page calls (DIW-975).
	Runs *runs.Service
}

// Options build the whole API.
type Options struct {
	Services Services
	// Authn finds sessions; nil serves public methods only.
	Authn Authenticator
	Guard GuardOptions
	// ContractRoutes serves the plain JSON routes the desktop still calls
	// (GET /v1/auth/status, POST /v1/owner, POST /v1/auth/sign-in/recovery-code)
	// beside Connect. Compose turns this on. The installed service does not.
	// DIW-976 removes them when the desktop uses the generated client.
	ContractRoutes bool
	Limits         *RateLimiter
	Log            *slog.Logger
}

// DefaultLimits are the per-address limits for unauthenticated sign-in work: ten at once, then
// one every six seconds (ten a minute).
func DefaultLimits(now func() time.Time) *RateLimiter {
	return &RateLimiter{Burst: 10, Every: 6 * time.Second, Now: now}
}

// NewAuthenticator is the Authenticator over the node's sessions.
func NewAuthenticator(a *auth.Service) Authenticator { return sessionAuthenticator{auth: a} }

// New is the node's API as one http.Handler: the guard (origin and host), the health route, and
// every service on one Connect server for the Connect protocol, gRPC and gRPC-Web.
func New(o Options) http.Handler {
	log := o.Log
	if log == nil {
		log = slog.New(slog.DiscardHandler)
	}
	server := connect.NewServer(Interceptors(log, o.Authn, o.Limits)...)
	o.Services.register(server)
	mux := http.NewServeMux()
	connecthttp.Mount(mux, server, connecthttp.WithGRPC(), connecthttp.WithGRPCWeb())
	if o.Services.System != nil {
		mux.Handle(HealthPath, healthHandler(o.Services.System))
	}
	if o.Services.Runner != nil {
		o.Services.Runner.Mount(mux, o.Authn, log)
	}
	// Compose (DIW-974) opts into the auth subset. The desktop on this Mac (DIW-975)
	// mounts the full JSON contract the client already speaks.
	if o.ContractRoutes {
		if o.Services.Auth != nil {
			mountContractRoutes(mux, o.Services.Auth, log)
		}
	} else {
		mountContract(mux, o)
	}
	return Guard(mux, o.Guard, log)
}

// NewHandler is New with SystemService only, open to loopback callers (kept for DIW-953's tests).
func NewHandler(s Services) http.Handler {
	return New(Options{Services: s, Guard: GuardOptions{Listen: "127.0.0.1"}})
}

func (s Services) register(server *connect.Server) {
	if s.System != nil {
		systemv1connect.RegisterSystemServiceHandler(server, s.System)
	}
	if s.Auth != nil {
		authv1connect.RegisterAuthServiceHandler(server, s.Auth)
	}
	if s.Devices != nil {
		devicesv1connect.RegisterDeviceServiceHandler(server, s.Devices)
	}
	if s.People != nil {
		peoplev1connect.RegisterPeopleServiceHandler(server, s.People)
	}
	if s.Events != nil {
		eventsv1connect.RegisterEventServiceHandler(server, s.Events)
	}
	if s.Workspaces != nil {
		workspacesv1connect.RegisterWorkspaceServiceHandler(server, s.Workspaces)
	}
	if s.Owner != nil {
		ownerv1connect.RegisterOwnerServiceHandler(server, s.Owner)
	}
	if s.Runs != nil {
		runsv1connect.RegisterRunServiceHandler(server, runRPC{service: s.Runs})
	}
	if s.Runner != nil {
		runnersv1connect.RegisterRunnerServiceHandler(server, runnerRPC{server: s.Runner})
	}
	if s.Usage != nil {
		usagev1connect.RegisterUsageServiceHandler(server, s.Usage)
	}
}
