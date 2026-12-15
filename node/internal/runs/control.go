package runs

import (
	"context"
	"errors"
	"path/filepath"
	"time"

	"github.com/google/uuid"

	"node/internal/events"
	"node/internal/runner/channel"
)

// Refusal is a run command the server will not carry out. Code is the API error code.
type Refusal struct {
	RunnerCode string
	Status     int
	Code       string
}

func (e *Refusal) Error() string { return e.Code }

func refuse(status int, code string) *Refusal { return &Refusal{Status: status, Code: code} }

// Dispatcher is the runner hub's run commands.
type Dispatcher interface {
	StartRun(ctx context.Context, runnerID string, spec *channel.RunSpec) error
	PauseRun(ctx context.Context, runID string) error
	StopRun(ctx context.Context, runID string) error
}

// Service starts, pauses, stops and continues runs, and keeps each run's row in step.
type Service struct {
	Store   *Store
	Runners *channel.Store
	Hub     Dispatcher
	Events  *events.Log
	Now     func() time.Time
}

// StartInput is a run on a local folder.
type StartInput struct {
	RunnerID          string
	ProviderAccountID string
	Title             string
	Folder            string
	Prompt            string
}

const (
	continuePaused = "This continues a paused run on the same branch: read HANDOFF.md and carry on from its checkpoint."
	continueFailed = "This retries a run that failed, on the same branch: read HANDOFF.md and the last run's errors, fix what made it fail, then carry on from its checkpoint."
)

// Start creates a run on a local folder and sends it to its machine. A refusal or an unreachable
// machine fails the run.
func (s *Service) Start(ctx context.Context, input StartInput) (*Record, error) {
	runner, err := s.Runners.Find(ctx, nil, input.RunnerID, false)
	if err != nil {
		return nil, err
	}
	account, err := s.Runners.GetAccount(ctx, input.ProviderAccountID)
	if err != nil {
		return nil, err
	}
	if runner == nil || account == nil || account.Account.GetKind() != "localCli" ||
		account.Account.GetRunnerId() != runner.Runner.GetId() || account.Tool == nil || account.Account.GetState() == "disabled" {
		return nil, refuse(404, "not_found")
	}
	var record *Record
	err = s.Store.InTx(ctx, func(tx events.Executor) error {
		created, err := s.Store.Create(ctx, tx, NewRun{
			ID: uuid.NewString(), RunnerID: runner.Runner.GetId(), ProviderAccountID: account.Account.GetId(),
			Adapter: *account.Tool, Title: input.Title, Slug: Slugify(input.Title, "run"),
			Workspace: "local", Project: Slugify(filepath.Base(input.Folder), "folder"),
			Folder: &input.Folder, Prompt: input.Prompt,
		})
		if err != nil {
			return err
		}
		record = created
		return Publish(ctx, s.Events, tx, created)
	})
	if err != nil {
		return nil, err
	}
	if err := s.dispatch(ctx, record, ""); err != nil {
		return nil, err
	}
	return s.reread(ctx, record)
}

// Pause asks the machine to stop at a safe point, and records the owner's pause.
func (s *Service) Pause(ctx context.Context, runID string) (*Record, error) {
	record, err := s.Store.Get(ctx, nil, runID, false)
	if err != nil {
		return nil, err
	}
	if record == nil {
		return nil, refuse(404, "not_found")
	}
	if IsEnded(record.Run.GetState()) {
		return nil, refuse(409, "run_not_active")
	}
	if record.Run.GetState() == "paused" {
		return nil, refuse(409, "run_already_paused")
	}
	if revoked, err := s.machineRevoked(ctx, record.Run.GetRunnerId()); err != nil {
		return nil, err
	} else if revoked {
		return s.updateActiveRun(ctx, record, "paused", nil, StateChange{PauseReason: strPtr("machine_revoked"), MachineDone: boolPtr(true)})
	}
	if err := s.Hub.PauseRun(ctx, record.Run.GetId()); err != nil {
		return s.pauseWhenHubFails(ctx, record, err)
	}
	return s.updateActiveRun(ctx, record, "paused", nil, StateChange{PauseReason: strPtr("requested")})
}

func (s *Service) pauseWhenHubFails(ctx context.Context, record *Record, err error) (*Record, error) {
	if machineLacks(err) {
		return s.updateActiveRun(ctx, record, "paused", nil, StateChange{PauseReason: strPtr("machine_lost"), MachineDone: boolPtr(true)})
	}
	if refusal := runnerFailure(err); refusal != nil {
		return nil, refusal
	}
	return nil, err
}

// Lock the latest run state because a runner can finish after the control request
// starts and before it returns. The first recorded completion keeps its outcome.
func (s *Service) updateActiveRun(ctx context.Context, record *Record, state string, endedAt *time.Time, extra StateChange) (*Record, error) {
	var body *Record
	err := s.Store.InTx(ctx, func(tx events.Executor) error {
		current, err := s.Store.Get(ctx, tx, record.Run.GetId(), true)
		if err != nil {
			return err
		}
		if current == nil {
			body = record
			return nil
		}
		if IsEnded(current.Run.GetState()) || (state == "paused" && current.Run.GetState() == "paused") {
			body = current
			return nil
		}
		if current.Progress.MachineDone {
			extra.MachineDone = nil
		}
		updated, err := s.Store.SetState(ctx, tx, current.Run.GetId(), state, endedAt, extra)
		if err != nil {
			return err
		}
		body = updated
		return Publish(ctx, s.Events, tx, updated)
	})
	return body, err
}

// Stop ends a run. A paused run, a removed machine, or a machine that does not answer is ended
// here; a late finished event no longer changes the row.
func (s *Service) Stop(ctx context.Context, runID string) (*Record, error) {
	record, err := s.Store.Get(ctx, nil, runID, false)
	if err != nil {
		return nil, err
	}
	if record == nil {
		return nil, refuse(404, "not_found")
	}
	if IsEnded(record.Run.GetState()) {
		return nil, refuse(409, "run_not_active")
	}
	endHere := func(machineDone bool) (*Record, error) {
		return s.updateActiveRun(ctx, record, "cancelled", ptrTime(s.now()), StateChange{MachineDone: boolPtr(machineDone)})
	}
	if record.Run.GetState() == "paused" {
		return endHere(record.Progress.MachineDone)
	}
	if revoked, err := s.machineRevoked(ctx, record.Run.GetRunnerId()); err != nil {
		return nil, err
	} else if revoked {
		return endHere(true)
	}
	if err := s.Hub.StopRun(ctx, record.Run.GetId()); err != nil {
		if machineLacks(err) {
			return endHere(true)
		}
		if unreachable(err) {
			return endHere(false)
		}
		if refusal := runnerFailure(err); refusal != nil {
			return nil, refusal
		}
		return nil, err
	}
	return s.reread(ctx, record)
}

// Resume continues a paused run, or retries a failed one, on the same branch. The run it
// continues becomes handed_off.
func (s *Service) Resume(ctx context.Context, runID string) (*Record, error) {
	source, err := s.Store.Get(ctx, nil, runID, false)
	if err != nil {
		return nil, err
	}
	if source == nil {
		return nil, refuse(404, "not_found")
	}
	if refusal := resumable(source); refusal != nil {
		return nil, refusal
	}
	continues := "paused"
	if source.Run.GetState() == "failed" {
		continues = "failed"
	}
	continued, err := s.handOffForResume(ctx, source)
	if err != nil {
		return nil, err
	}
	if err := s.dispatch(ctx, continued, continues); err != nil {
		return nil, s.restoreAfterResumeFailure(ctx, source, err)
	}
	return s.reread(ctx, continued)
}

func (s *Service) handOffForResume(ctx context.Context, source *Record) (*Record, error) {
	var continued *Record
	err := s.Store.InTx(ctx, func(tx events.Executor) error {
		locked, err := s.Store.Get(ctx, tx, source.Run.GetId(), true)
		if err != nil {
			return err
		}
		if locked == nil {
			return refuse(404, "not_found")
		}
		if refusal := resumable(locked); refusal != nil {
			return refusal
		}
		created, err := s.Store.Create(ctx, tx, NewRun{
			ID: uuid.NewString(), RunnerID: locked.Run.GetRunnerId(), ProviderAccountID: locked.Run.GetProviderAccountId(),
			Adapter: locked.Run.GetAdapter(), TaskKey: strPtr(locked.Run.GetTaskKey()), Title: locked.Run.GetTitle(),
			Slug: locked.Slug, Workspace: locked.Workspace, Project: locked.Project,
			Folder: locked.Run.Folder, Prompt: locked.Prompt, HandoffFrom: strPtr(locked.Run.GetId()),
		})
		if err != nil {
			return err
		}
		handed, err := s.Store.SetState(ctx, tx, locked.Run.GetId(), "handed_off", ptrTime(s.now()), StateChange{})
		if err != nil {
			return err
		}
		continued = created
		return Publish(ctx, s.Events, tx, handed, created)
	})
	return continued, err
}

func (s *Service) restoreAfterResumeFailure(ctx context.Context, source *Record, err error) error {
	reason := source.Progress.PauseReason
	extra := StateChange{MachineDone: boolPtr(true)}
	if source.Run.GetState() == "paused" && reason != "" {
		extra.PauseReason = &reason
	}
	var ended *time.Time
	if source.Run.GetState() == "failed" {
		ended = ptrTime(s.now())
	}
	if _, restoreErr := s.publish(ctx, source.Run.GetId(), source.Run.GetState(), ended, extra); restoreErr != nil {
		return errors.Join(err, restoreErr)
	}
	return err
}

func (s *Service) dispatch(ctx context.Context, record *Record, continues string) error {
	err := s.Hub.StartRun(ctx, record.Run.GetRunnerId(), specFor(record, continues))
	if err == nil {
		return nil
	}
	if _, failErr := s.publish(ctx, record.Run.GetId(), "failed", ptrTime(s.now()), StateChange{MachineDone: boolPtr(true)}); failErr != nil {
		return errors.Join(err, failErr)
	}
	if refusal := runnerFailure(err); refusal != nil {
		return refusal
	}
	return err
}

func (s *Service) publish(ctx context.Context, id, state string, endedAt *time.Time, extra StateChange) (*Record, error) {
	var record *Record
	err := s.Store.InTx(ctx, func(tx events.Executor) error {
		updated, err := s.Store.SetState(ctx, tx, id, state, endedAt, extra)
		if err != nil {
			return err
		}
		record = updated
		return Publish(ctx, s.Events, tx, updated)
	})
	return record, err
}

func (s *Service) reread(ctx context.Context, record *Record) (*Record, error) {
	current, err := s.Store.Get(ctx, nil, record.Run.GetId(), false)
	if err != nil || current == nil {
		return record, err
	}
	return current, nil
}

func (s *Service) machineRevoked(ctx context.Context, runnerID string) (bool, error) {
	runner, err := s.Runners.Find(ctx, nil, runnerID, false)
	if err != nil || runner == nil {
		return false, err
	}
	return runner.RevokedAt != nil, nil
}

func (s *Service) now() time.Time {
	if s.Now != nil {
		return s.Now()
	}
	return time.Now().UTC()
}

func resumable(record *Record) *Refusal {
	state := record.Run.GetState()
	if state != "paused" && state != "failed" {
		if IsEnded(state) {
			return refuse(409, "run_not_active")
		}
		return refuse(409, "run_not_paused")
	}
	if record.Progress.PauseReason == "machine_revoked" {
		return refuse(409, "run_machine_removed")
	}
	if !record.Progress.MachineDone {
		return refuse(409, "run_still_stopping")
	}
	return nil
}

func specFor(record *Record, continues string) *channel.RunSpec {
	prompt := record.Prompt
	switch continues {
	case "paused":
		prompt += "\n\n" + continuePaused
	case "failed":
		prompt += "\n\n" + continueFailed
	}
	newBranch := continues == ""
	return &channel.RunSpec{
		RunID: record.Run.GetId(), Adapter: record.Run.GetAdapter(), ProviderAccountID: record.Run.GetProviderAccountId(),
		Workspace: record.Workspace, Project: record.Project, TaskKey: record.Run.GetTaskKey(), Slug: record.Slug,
		BaseBranch: "HEAD", Prompt: prompt, Secrets: []channel.RunSecret{}, Folder: record.Run.Folder, NewBranch: &newBranch,
	}
}

func machineLacks(err error) bool {
	var failed *channel.RunnerCommandFailedError
	if errors.As(err, &failed) && failed.ErrorDetail.Code == "unknown_run" {
		return true
	}
	var ownership *channel.RunOwnershipError
	return errors.As(err, &ownership)
}

func unreachable(err error) bool {
	var unavailable *channel.RunnerUnavailableError
	var timeout *channel.RunnerCommandTimeoutError
	return errors.As(err, &unavailable) || errors.As(err, &timeout)
}

func runnerFailure(err error) *Refusal {
	var failed *channel.RunnerCommandFailedError
	if errors.As(err, &failed) {
		return &Refusal{Status: 409, Code: "run_refused", RunnerCode: failed.ErrorDetail.Code}
	}
	var ownership *channel.RunOwnershipError
	if unreachable(err) || errors.As(err, &ownership) {
		return refuse(502, "runner_unavailable")
	}
	return nil
}

func strPtr(value string) *string { return &value }

func ptrTime(value time.Time) *time.Time { return &value }
