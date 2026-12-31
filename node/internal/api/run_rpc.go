package api

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"buf.build/go/protovalidate"
	"connectrpc.com/connect/v2"
	"google.golang.org/protobuf/proto"

	"node/internal/auth"
	domainv1 "node/internal/gen/app/domain/v1"
	runsv1 "node/internal/gen/app/runs/v1"
	"node/internal/runs"
)

// The current run and machine stores are installation-wide. A session alone
// does not grant a member access to another workspace's runs (ADR-0032).
func installationCaller(ctx context.Context, db auth.Executor) (Caller, error) {
	c, err := caller(ctx)
	if err != nil {
		return Caller{}, err
	}
	p, err := auth.PersonOf(ctx, db, c.UserID)
	if err != nil {
		return Caller{}, err
	}
	if !p.MayManageWorkspaces() {
		return Caller{}, auth.ErrForbidden
	}
	return c, nil
}

type runRPC struct{ service *runs.Service }

func (s runRPC) ListRuns(ctx context.Context, req *runsv1.ListRunsRequest) (*runsv1.ListRunsResponse, error) {
	if _, err := installationCaller(ctx, s.service.Store.DB); err != nil {
		return nil, err
	}
	scope := req.GetScope()
	if scope == "" {
		scope = "active"
	}
	list, err := s.service.Store.List(ctx, scope)
	if err != nil {
		return nil, err
	}
	return &runsv1.ListRunsResponse{Runs: list}, nil
}

func (s runRPC) find(ctx context.Context, id string) (*domainv1.Run, error) {
	if _, err := installationCaller(ctx, s.service.Store.DB); err != nil {
		return nil, err
	}
	record, err := s.service.Store.Get(ctx, nil, id, false)
	if err != nil {
		return nil, err
	}
	if record == nil {
		return nil, Problem(connect.CodeNotFound, CodeNotFound)
	}
	return record.Run, nil
}

func (s runRPC) GetRun(ctx context.Context, req *runsv1.GetRunRequest) (*runsv1.GetRunResponse, error) {
	run, err := s.find(ctx, req.GetRunId())
	if err != nil {
		return nil, err
	}
	return &runsv1.GetRunResponse{Run: run}, nil
}

func (s runRPC) ListRunEvents(ctx context.Context, req *runsv1.ListRunEventsRequest) (*runsv1.ListRunEventsResponse, error) {
	if _, err := s.find(ctx, req.GetRunId()); err != nil {
		return nil, err
	}
	after, limit := int64(-1), 500
	if req.After != nil {
		after = int64(req.GetAfter())
	}
	if req.Limit != nil {
		limit = int(req.GetLimit())
	}
	page, err := s.service.Store.ListEvents(ctx, req.GetRunId(), after, limit)
	if err != nil {
		return nil, err
	}
	return &runsv1.ListRunEventsResponse{Events: page.Events, LastSeq: float64(page.LastSeq), HasMore: page.HasMore}, nil
}

func (s runRPC) StartRun(ctx context.Context, req *runsv1.StartRunRequest) (*runsv1.StartRunResponse, error) {
	if _, err := installationCaller(ctx, s.service.Store.DB); err != nil {
		return nil, err
	}
	input := startInput(req)
	if input.Title == "" || input.Prompt == "" {
		return nil, Problem(connect.CodeInvalidArgument, CodeBadRequest)
	}
	record, err := s.service.Start(ctx, input)
	if err != nil {
		return nil, runProblem(err)
	}
	return &runsv1.StartRunResponse{Run: record.Run}, nil
}

// The desktop contract trims these fields before applying length limits.
type requestValidator struct{}

func (requestValidator) Validate(msg proto.Message, opts ...protovalidate.ValidationOption) error {
	if req, ok := msg.(*runsv1.StartRunRequest); ok {
		req.Title = strings.TrimSpace(req.Title)
		req.Prompt = strings.TrimSpace(req.Prompt)
	}
	return protovalidate.Validate(msg, opts...)
}

func startInput(req *runsv1.StartRunRequest) runs.StartInput {
	return runs.StartInput{RunnerID: req.GetRunnerId(), ProviderAccountID: req.GetProviderAccountId(), Folder: req.GetFolder(), Title: req.GetTitle(), Prompt: req.GetPrompt()}
}

func runProblem(err error) error {
	var refusal *runs.Refusal
	if !errors.As(err, &refusal) {
		return err
	}
	switch refusal.Status {
	case http.StatusNotFound:
		return Problem(connect.CodeNotFound, refusal.Code)
	case http.StatusConflict:
		if message, ok := refusalMessages[refusal.RunnerCode]; ok {
			return Problem(connect.CodeAborted, refusal.Code, &domainv1.ApiIssue{Path: []string{"runner", refusal.RunnerCode}, Message: message})
		}
		return Problem(connect.CodeAborted, refusal.Code)
	case http.StatusBadGateway:
		return Problem(connect.CodeUnavailable, refusal.Code)
	default:
		return err
	}
}

func (s runRPC) control(ctx context.Context, id string, command func(context.Context, string) (*runs.Record, error)) (*domainv1.Run, error) {
	if _, err := installationCaller(ctx, s.service.Store.DB); err != nil {
		return nil, err
	}
	record, err := command(ctx, id)
	if err != nil {
		return nil, runProblem(err)
	}
	return record.Run, nil
}

func (s runRPC) PauseRun(ctx context.Context, req *runsv1.PauseRunRequest) (*runsv1.PauseRunResponse, error) {
	run, err := s.control(ctx, req.GetRunId(), s.service.Pause)
	if err != nil {
		return nil, err
	}
	return &runsv1.PauseRunResponse{Run: run}, nil
}

func (s runRPC) ResumeRun(ctx context.Context, req *runsv1.ResumeRunRequest) (*runsv1.ResumeRunResponse, error) {
	run, err := s.control(ctx, req.GetRunId(), s.service.Resume)
	if err != nil {
		return nil, err
	}
	return &runsv1.ResumeRunResponse{Run: run}, nil
}

func (s runRPC) StopRun(ctx context.Context, req *runsv1.StopRunRequest) (*runsv1.StopRunResponse, error) {
	run, err := s.control(ctx, req.GetRunId(), s.service.Stop)
	if err != nil {
		return nil, err
	}
	return &runsv1.StopRunResponse{Run: run}, nil
}

// Only known reasons cross the API boundary. A runner's text can contain local paths.
var refusalMessages = map[string]string{
	"at_capacity":            "validation.runRefusedAtCapacity",
	"authorization_required": "validation.runRefusedAuthorizationRequired",
	"unknown_adapter":        "validation.runRefusedUnknownAdapter",
	"unknown_run":            "validation.runRefusedUnknownRun",
	"invalid_run":            "validation.runRefusedInvalidRun",
	"worktree_failed":        "validation.runRefusedWorktreeFailed",
	"secret_missing":         "validation.runRefusedSecretMissing",
	"adapter_failed":         "validation.runRefusedAdapterFailed",
	"runner_failed":          "validation.runRefusedRunnerFailed",
	"run_not_ready":          "validation.runRefusedRunNotReady",
	"branch_exists":          "validation.runRefusedBranchExists",
	"git_unsupported":        "validation.runRefusedGitUnsupported",
}
