// Package tconf is what the node needs to talk to Temporal without containing the server:
// the namespace, the ports, the options, and namespace registration (SDK only). The node
// built without the server (cmd/nodeworker) uses only this.
package tconf

import (
	"context"
	"errors"
	"log/slog"
	"time"

	enumspb "go.temporal.io/api/enums/v1"
	"go.temporal.io/api/serviceerror"
	"go.temporal.io/api/workflowservice/v1"
	sdkclient "go.temporal.io/sdk/client"
	sdklog "go.temporal.io/sdk/log"
	"google.golang.org/protobuf/types/known/durationpb"
)

// Namespace is the one namespace the node uses.
const Namespace = "default"

// Ports are the four services' gRPC ports and the frontend's HTTP port.
type Ports struct{ Frontend, History, Matching, Worker, FrontendHTTP int }

// Options say where PostgreSQL is and which ports to use.
type Options struct {
	PGPort   int
	Password string
	Ports    Ports
	Logger   *slog.Logger
}

// Server is a running Temporal server in this process.
type Server interface{ Stop() error }

// Embed starts Temporal in this process; nil in a node built without the server.
type Embed func(Options) (Server, error)

// EnsureNamespace registers the node's namespace unless it exists, retrying while the
// frontend is still starting.
func EnsureNamespace(ctx context.Context, frontend string) error {
	for {
		err := registerNamespace(ctx, frontend)
		if err == nil {
			return nil
		}
		select {
		case <-ctx.Done():
			return errors.Join(ctx.Err(), err)
		case <-time.After(200 * time.Millisecond):
		}
	}
}

func registerNamespace(ctx context.Context, frontend string) error {
	nc, err := sdkclient.NewNamespaceClient(sdkclient.Options{HostPort: frontend, Logger: sdklog.NewStructuredLogger(slog.New(slog.DiscardHandler))})
	if err != nil {
		return err
	}
	defer nc.Close()
	err = nc.Register(ctx, &workflowservice.RegisterNamespaceRequest{
		Namespace:                        Namespace,
		WorkflowExecutionRetentionPeriod: durationpb.New(24 * time.Hour),
		HistoryArchivalState:             enumspb.ARCHIVAL_STATE_DISABLED,
		VisibilityArchivalState:          enumspb.ARCHIVAL_STATE_DISABLED,
	})
	var exists *serviceerror.NamespaceAlreadyExists
	if errors.As(err, &exists) {
		return nil
	}
	return err
}
