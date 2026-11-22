package api

import (
	"net/http"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"connectrpc.com/validate"

	"node/internal/gen/app/system/v1/systemv1connect"
)

// Interceptors are what every method of the node's API runs behind, in order. The first checks
// the request against the validation rules declared in the schema (protovalidate) and refuses it
// with InvalidArgument, and the rule's details, before the handler runs (ADR-0025 point 7).
func Interceptors() []connect.ServerInterceptor {
	return []connect.ServerInterceptor{validate.NewServerInterceptor()}
}

// Services are the implementations the node serves.
type Services struct {
	System systemv1connect.SystemServiceHandler
}

// NewHandler is the node's API: every service on one Connect server, behind Interceptors, served
// for the Connect protocol, gRPC and gRPC-Web.
func NewHandler(s Services) http.Handler {
	server := connect.NewServer(Interceptors()...)
	systemv1connect.RegisterSystemServiceHandler(server, s.System)
	mux := http.NewServeMux()
	connecthttp.Mount(mux, server, connecthttp.WithGRPC(), connecthttp.WithGRPCWeb())
	return mux
}
