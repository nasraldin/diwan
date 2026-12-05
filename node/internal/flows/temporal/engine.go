package temporal

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"strconv"
	"time"

	enumspb "go.temporal.io/api/enums/v1"
	"go.temporal.io/api/serviceerror"
	"go.temporal.io/api/workflowservice/v1"
	"go.temporal.io/sdk/activity"
	sdkclient "go.temporal.io/sdk/client"
	sdklog "go.temporal.io/sdk/log"
	sdktemporal "go.temporal.io/sdk/temporal"
	"go.temporal.io/sdk/worker"
	"go.temporal.io/sdk/workflow"
	temporalserver "go.temporal.io/server/temporal"
	"google.golang.org/protobuf/types/known/durationpb"

	"node/internal/flows"
)

const (
	// namespace is the one namespace the node uses.
	namespace = "default"
	// taskQueue is the queue the node's worker polls.
	taskQueue = "node"
	// stepActivity is the one activity: it runs the named step.
	stepActivity = "flows.step"
)

// Options say where the engine keeps its history and how it runs steps.
type Options struct {
	PostgreSQL PostgreSQL
	Ports      Ports
	// ReleasePorts drops the FreePorts reservation immediately before the server binds.
	// Required when Ports came from FreePorts: schema prep otherwise leaves a race (DIW-975).
	ReleasePorts func()
	// StepTimeout bounds one attempt of a step; 1 minute when zero.
	StepTimeout time.Duration
}

// Engine is flows.Engine on Temporal, with the server in this process.
type Engine struct {
	keys        *keys  // this start's certificates; only in memory
	frontend    string // the frontend's gRPC address
	server      temporalserver.Server
	client      sdkclient.Client
	worker      worker.Worker
	defs        map[string]bool
	stepTimeout time.Duration
}

var _ flows.Engine = (*Engine)(nil)

// Open starts the server on o.PostgreSQL (creating its databases and schema on first use),
// registers the node's namespace, and starts a worker for reg.
func Open(ctx context.Context, o Options, reg flows.Registry) (*Engine, error) {
	if err := reg.Validate(); err != nil {
		return nil, err
	}
	k, err := newKeys(time.Now())
	if err != nil {
		return nil, err
	}
	server, err := startServer(o.PostgreSQL, o.Ports, o.ReleasePorts, k)
	if err != nil {
		return nil, err
	}
	e := &Engine{keys: k, server: server, defs: map[string]bool{}, stepTimeout: o.StepTimeout}
	if e.stepTimeout == 0 {
		e.stepTimeout = time.Minute
	}
	frontend := net.JoinHostPort(host, strconv.Itoa(o.Ports.Frontend))
	e.frontend = frontend
	quiet := sdklog.NewStructuredLogger(slog.New(slog.DiscardHandler))
	conn := sdkclient.ConnectionOptions{TLS: k.clientTLS()}
	if err := ensureNamespace(ctx, frontend, conn, quiet); err != nil {
		_ = server.Stop()
		return nil, err
	}
	if e.client, err = sdkclient.Dial(sdkclient.Options{HostPort: frontend, Namespace: namespace, Logger: quiet, ConnectionOptions: conn}); err != nil {
		_ = server.Stop()
		return nil, fmt.Errorf("temporal: %w", err)
	}
	e.worker = worker.New(e.client, taskQueue, worker.Options{})
	steps := map[string]flows.Step{}
	for _, s := range reg.Steps {
		steps[s.Name] = s
	}
	e.worker.RegisterActivityWithOptions(runStep(steps), activity.RegisterOptions{Name: stepActivity})
	for _, d := range reg.Definitions {
		e.defs[d.Name] = true
		e.worker.RegisterWorkflowWithOptions(e.workflow(d), workflow.RegisterOptions{Name: d.Name})
	}
	if err := e.worker.Start(); err != nil {
		e.client.Close()
		_ = server.Stop()
		return nil, fmt.Errorf("temporal: %w", err)
	}
	return e, nil
}

// Close stops the worker, the client and the server.
func (e *Engine) Close() error {
	e.worker.Stop()
	e.client.Close()
	return e.server.Stop()
}

// Start implements flows.Engine: idempotent on id.
func (e *Engine) Start(ctx context.Context, id, def string, input []byte) error {
	if !e.defs[def] {
		return fmt.Errorf("flows: no definition %q", def)
	}
	_, err := e.client.ExecuteWorkflow(ctx, sdkclient.StartWorkflowOptions{
		ID: id, TaskQueue: taskQueue,
		WorkflowIDReusePolicy:    enumspb.WORKFLOW_ID_REUSE_POLICY_REJECT_DUPLICATE,
		WorkflowIDConflictPolicy: enumspb.WORKFLOW_ID_CONFLICT_POLICY_FAIL,
	}, def, input)
	var started *serviceerror.WorkflowExecutionAlreadyStarted
	if errors.As(err, &started) {
		return nil
	}
	return mapError(err)
}

// Signal implements flows.Engine.
func (e *Engine) Signal(ctx context.Context, id, name string, payload []byte) error {
	return mapError(e.client.SignalWorkflow(ctx, id, "", name, payload))
}

// Query implements flows.Engine.
func (e *Engine) Query(ctx context.Context, id, name string) ([]byte, error) {
	value, err := e.client.QueryWorkflow(ctx, id, "", name)
	var failed *serviceerror.QueryFailed
	if errors.As(err, &failed) {
		return nil, fmt.Errorf("%w: %s", flows.ErrUnknownQuery, name)
	}
	if err != nil {
		return nil, mapError(err)
	}
	var out []byte
	if err := value.Get(&out); err != nil {
		return nil, err
	}
	return out, nil
}

// Cancel implements flows.Engine.
func (e *Engine) Cancel(ctx context.Context, id string) error {
	return mapError(e.client.CancelWorkflow(ctx, id, ""))
}

// Wait implements flows.Engine.
func (e *Engine) Wait(ctx context.Context, id string) ([]byte, error) {
	var out []byte
	if err := e.client.GetWorkflow(ctx, id, "").Get(ctx, &out); err != nil {
		return nil, mapError(err)
	}
	return out, nil
}

// mapError turns Temporal's errors into the flows errors callers compare against.
func mapError(err error) error {
	var notFound *serviceerror.NotFound
	var canceled *sdktemporal.CanceledError
	switch {
	case err == nil:
		return nil
	case errors.As(err, &notFound):
		return fmt.Errorf("%w: %w", flows.ErrNotFound, err)
	case errors.As(err, &canceled):
		return fmt.Errorf("%w: %w", flows.ErrCanceled, err)
	default:
		return err
	}
}

// ensureNamespace registers the node's namespace unless it exists, retrying while the frontend
// is still starting.
func ensureNamespace(ctx context.Context, frontend string, conn sdkclient.ConnectionOptions, logger sdklog.Logger) error {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()
	for {
		err := registerNamespace(ctx, frontend, conn, logger)
		if err == nil {
			return nil
		}
		select {
		case <-ctx.Done():
			return fmt.Errorf("temporal: namespace: %w", errors.Join(ctx.Err(), err))
		case <-time.After(200 * time.Millisecond):
		}
	}
}

func registerNamespace(ctx context.Context, frontend string, conn sdkclient.ConnectionOptions, logger sdklog.Logger) error {
	nc, err := sdkclient.NewNamespaceClient(sdkclient.Options{HostPort: frontend, Logger: logger, ConnectionOptions: conn})
	if err != nil {
		return err
	}
	defer nc.Close()
	err = nc.Register(ctx, &workflowservice.RegisterNamespaceRequest{
		Namespace:                        namespace,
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
