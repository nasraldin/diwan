package runmgr

import (
	"fmt"
	"os"
	"strings"

	"node/internal/adapters"
	"node/internal/adapters/process"
	"node/internal/runner/channel"
	"node/internal/runner/git"
	"node/internal/runner/home"
)

// prepare is the part of a start that can fail before the agent runs. A stop during any step
// is invalid_run, checked before the error of that step is classified, so a cancel during a
// keychain read is not reported as a keychain failure.
func (m *Manager) prepare(res *reservation, adapter adapters.Adapter) (*channel.RunnerCommandError, error) {
	spec := res.spec
	if m.outbox.Ended(spec.RunID) {
		return refusal("invalid_run", fmt.Sprintf("Run %s already ended on this machine", spec.RunID)), nil
	}
	identity, err := m.authorize.Check(res.ctx, spec)
	if stopped(res) {
		return refusal("invalid_run", stoppedEarly), nil
	}
	if err != nil {
		return refusal("authorization_required", "The machine did not authorize this account for this run."), nil
	}
	res.folder = identity
	if refusal, err := m.requireGit(res); refusal != nil || err != nil {
		return refusal, err
	}
	injected, values, refusal, err := m.loadSecrets(res)
	if refusal != nil || err != nil {
		return refusal, err
	}
	env := adapters.AgentEnvironment(m.environ(), adapter.EnvAllowlist(), injected)
	tree, baseline, refusal, err := m.prepareTree(res)
	if refusal != nil || err != nil {
		return refusal, err
	}
	return m.startAgent(res, adapter, env, values, tree, baseline)
}

func (m *Manager) requireGit(res *reservation) (*channel.RunnerCommandError, error) {
	if _, err := git.RequireVersion(res.ctx); err != nil {
		if stopped(res) {
			return refusal("invalid_run", stoppedEarly), nil
		}
		return nil, err
	}
	if stopped(res) {
		return refusal("invalid_run", stoppedEarly), nil
	}
	return nil, nil
}

func (m *Manager) loadSecrets(res *reservation) (map[string]string, []string, *channel.RunnerCommandError, error) {
	injected := map[string]string{}
	var values []string
	for _, secret := range res.spec.Secrets {
		value, ok, err := m.secrets.Get(res.ctx, secret.Ref)
		if stopped(res) {
			return nil, nil, refusal("invalid_run", stoppedEarly), nil
		}
		if err != nil {
			return nil, nil, nil, err
		}
		if !ok {
			return nil, nil, refusal("secret_missing", fmt.Sprintf("%s is not in this machine’s keychain", secret.Ref)), nil
		}
		m.registry.Add(value)
		injected[secret.Env] = value
		values = append(values, value)
	}
	return injected, values, nil, nil
}

func (m *Manager) prepareTree(res *reservation) (*home.Worktree, string, *channel.RunnerCommandError, error) {
	spec := res.spec
	tree, err := m.home.PrepareWorktree(res.ctx, home.WorktreeSpec{
		Workspace: spec.Workspace, Project: spec.Project, TaskKey: spec.TaskKey, Slug: spec.Slug,
		BaseBranch: spec.BaseBranch, Folder: folderOf(spec), ApprovedFolder: res.folder, NewBranch: spec.NewBranch != nil && *spec.NewBranch,
	})
	if stopped(res) {
		return nil, "", refusal("invalid_run", stoppedEarly), nil
	}
	if err != nil {
		return nil, "", nil, err
	}
	baseline, err := tree.Git.Run(res.ctx, []string{"rev-parse", "HEAD"}, git.Call{})
	if stopped(res) {
		return nil, "", refusal("invalid_run", stoppedEarly), nil
	}
	if err != nil {
		return nil, "", nil, err
	}
	if stopped(res) {
		return nil, "", refusal("invalid_run", stoppedEarly), nil
	}
	return tree, strings.TrimSpace(baseline), nil, nil
}

func (m *Manager) startAgent(res *reservation, adapter adapters.Adapter, env map[string]string, values []string, tree *home.Worktree, baseline string) (*channel.RunnerCommandError, error) {
	spec := res.spec
	if res.folder != nil {
		current, err := os.Stat(tree.MainClone)
		if err != nil || !os.SameFile(res.folder, current) {
			return refusal("authorization_required", "The authorized project directory changed."), nil
		}
	}
	box, err := m.outbox.Create(spec.RunID, spec.Project)
	if err != nil {
		return nil, err
	}
	run := &active{
		spec: spec, adapter: adapter, box: box, workdir: tree.Path, git: tree.Git,
		baseline: baseline, cancel: res.cancel, ctx: res.ctx, done: make(chan struct{}),
	}
	run.redactor = redactFor(values)
	opened, err := openLog(m.home.LogFile(spec.Project, spec.RunID), m.logMax, func(error) {
		res.cancel()
		_ = adapter.Stop(spec.RunID)
	})
	if err != nil {
		_ = m.outbox.Remove(spec.RunID)
		return nil, err
	}
	run.log = opened
	if stopped(res) {
		_ = run.log.end()
		_ = m.outbox.Remove(spec.RunID)
		return refusal("invalid_run", stoppedEarly), nil
	}
	stream, err := adapter.Start(res.ctx, adapters.RunSpec{RunID: spec.RunID, Prompt: spec.Prompt}, m.context(run, env))
	if err != nil {
		_ = run.log.end()
		_ = m.outbox.Remove(spec.RunID)
		return refusal("adapter_failed", err.Error()), nil
	}
	m.mu.Lock()
	res.run = run
	m.mu.Unlock()
	go func() {
		defer close(run.done)
		defer run.cancel()
		m.execute(run, stream)
	}()
	m.log.Info("run started", "runId", spec.RunID, "taskKey", spec.TaskKey, "adapter", adapter.ID())
	return nil, nil
}

func (m *Manager) context(run *active, env map[string]string) adapters.RunContext {
	return adapters.RunContext{
		Workdir: run.workdir,
		Env:     env,
		Output: func(stream process.Stream, line string) error {
			run.log.write(m.now().UTC().Format(stamp) + " " + string(stream) + " " + run.redactor.Text(line) + "\n")
			return nil
		},
		Redact: run.redactor.Text,
		Register: func(agent adapters.Stoppable) {
			run.procMu.Lock()
			run.procs = append(run.procs, agent)
			run.procMu.Unlock()
		},
	}
}

func stopped(res *reservation) bool { return res.ctx.Err() != nil }

func folderOf(spec *channel.RunSpec) string {
	if spec.Folder == nil {
		return ""
	}
	return *spec.Folder
}
