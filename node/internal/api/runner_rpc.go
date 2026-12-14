package api

import (
	"context"
	"errors"
	"strings"
	"time"

	"connectrpc.com/connect/v2"
	"github.com/google/uuid"

	"node/internal/auth"
	"node/internal/events"
	domainv1 "node/internal/gen/app/domain/v1"
	runnersv1 "node/internal/gen/app/runners/v1"
	"node/internal/runner/channel"
)

type runnerRPC struct{ server *RunnerServer }

func (s runnerRPC) CreateRunnerEnrollment(ctx context.Context, _ *runnersv1.CreateRunnerEnrollmentRequest) (*runnersv1.CreateRunnerEnrollmentResponse, error) {
	c, err := installationCaller(ctx, s.server.Store.DB)
	if err != nil {
		return nil, err
	}
	return s.server.issueEnrollment(ctx, c.Session.DeviceID)
}

func (s *RunnerServer) issueEnrollment(ctx context.Context, deviceID string) (*runnersv1.CreateRunnerEnrollmentResponse, error) {
	now := s.now()
	token := auth.NewToken(auth.EnrollmentToken)
	expires := now.Add(channel.RunnerEnrollmentMinutes * time.Minute)
	err := s.Store.WithTx(ctx, nil, func(tx channel.Executor) error {
		return s.Store.InsertEnrollment(ctx, tx, uuid.NewString(), auth.HashToken(token), expires, deviceID, now)
	})
	if err != nil {
		return nil, err
	}
	return &runnersv1.CreateRunnerEnrollmentResponse{Token: token, ExpiresAt: timestamp(expires)}, nil
}

func (s runnerRPC) EnrollRunner(ctx context.Context, req *runnersv1.EnrollRunnerRequest) (*runnersv1.EnrollRunnerResponse, error) {
	name := strings.TrimSpace(req.GetName())
	if name == "" {
		return nil, Problem(connect.CodeInvalidArgument, CodeBadRequest)
	}
	if !channel.IsEd25519PublicKey(req.GetPublicKey()) {
		return nil, Problem(connect.CodeInvalidArgument, CodeBadRequest, &domainv1.ApiIssue{Path: []string{"body", "publicKey"}, Message: "validation.runnerPublicKey"})
	}
	view, err := s.server.registerRunner(ctx, req.GetToken(), name, req.GetOs(), req.GetPublicKey())
	if err != nil {
		return nil, err
	}
	return &runnersv1.EnrollRunnerResponse{Runner: view}, nil
}

// Consume the one-use token and publish the runner in the same transaction on both transports.
func (s *RunnerServer) registerRunner(ctx context.Context, token, name, platform, publicKey string) (*domainv1.Runner, error) {
	var view *domainv1.Runner
	err := s.Store.WithTx(ctx, nil, func(tx channel.Executor) error {
		record, err := s.Store.Enroll(ctx, tx, auth.HashToken(token), s.now(), name, platform, publicKey)
		if err != nil || record == nil {
			return err
		}
		view = channel.ToRunner(record)
		if s.EventLog != nil {
			_, err = s.EventLog.Append(ctx, tx, events.Event{Type: "runner.updated", Payload: view})
		}
		return err
	})
	if err != nil {
		return nil, err
	}
	if view == nil {
		return nil, Problem(connect.CodeUnauthenticated, CodeEnrollmentInvalid)
	}
	return view, nil
}

func (s runnerRPC) ListRunners(ctx context.Context, _ *runnersv1.ListRunnersRequest) (*runnersv1.ListRunnersResponse, error) {
	if _, err := installationCaller(ctx, s.server.Store.DB); err != nil {
		return nil, err
	}
	list, err := s.server.runnerViews(ctx)
	if err != nil {
		return nil, err
	}
	return &runnersv1.ListRunnersResponse{Runners: list}, nil
}

func (s *RunnerServer) runnerViews(ctx context.Context) ([]*domainv1.Runner, error) {
	list, err := s.Store.List(ctx)
	if err != nil {
		return nil, err
	}
	views := make([]*domainv1.Runner, len(list))
	for i, r := range list {
		views[i] = channel.ToRunner(r)
	}
	return views, nil
}

func (s runnerRPC) RevokeRunner(ctx context.Context, req *runnersv1.RevokeRunnerRequest) (*runnersv1.RevokeRunnerResponse, error) {
	if _, err := installationCaller(ctx, s.server.Store.DB); err != nil {
		return nil, err
	}
	view, err := s.server.revoke(ctx, req.GetRunnerId())
	if err != nil {
		return nil, err
	}
	return &runnersv1.RevokeRunnerResponse{Runner: view}, nil
}

func (s *RunnerServer) revoke(ctx context.Context, id string) (*domainv1.Runner, error) {
	var updated *channel.RunnerRecord
	err := s.Store.WithTx(ctx, nil, func(tx channel.Executor) error {
		var txErr error
		updated, txErr = s.revokeRunnerTx(ctx, tx, id, s.now())
		return txErr
	})
	if errors.Is(err, errNotFound) {
		return nil, Problem(connect.CodeNotFound, CodeNotFound)
	}
	if err != nil {
		return nil, err
	}
	if s.Hub != nil {
		s.Hub.Revoked(updated.Runner.Id)
	}
	return channel.ToRunner(updated), nil
}

func (s runnerRPC) ListProviderAccounts(ctx context.Context, _ *runnersv1.ListProviderAccountsRequest) (*runnersv1.ListProviderAccountsResponse, error) {
	if _, err := installationCaller(ctx, s.server.Store.DB); err != nil {
		return nil, err
	}
	accounts, err := s.server.Store.ListAccounts(ctx)
	if err != nil {
		return nil, err
	}
	return &runnersv1.ListProviderAccountsResponse{Accounts: accounts}, nil
}
