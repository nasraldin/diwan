package runmgr

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"strconv"
	"strings"

	"node/internal/adapters"
	"node/internal/runner/git"
)

const gitUserEmail = "user.email"
const gitUserName = "user.name"

var nonSlug = regexp.MustCompile(`[^a-z0-9]+`)

func (m *Manager) checkpointAndHandoff(run *active, read consumed, notes *[]failure, paused bool) {
	head, err := m.checkpoint(run)
	if err != nil {
		*notes = append(*notes, gitFailure(run, err))
		return
	}
	if head != run.baseline {
		m.record(run, adapters.Checkpoint{SHA: head})
	}
	if read.finished != "succeeded" && !paused {
		return
	}
	updated, err := m.handoffUpdated(run, head)
	if err != nil {
		*notes = append(*notes, gitFailure(run, err))
		return
	}
	if !updated {
		*notes = append(*notes, failure{code: "HANDOFF_MISSING", message: handoffMissing, retryable: paused})
	}
}

func gitFailure(run *active, err error) failure {
	code, retryable := "CHECKPOINT_FAILED", true
	var refused *git.UntrustedSandboxError
	var changed *git.SettingsChangedError
	switch {
	case errors.As(err, &refused):
		code, retryable = "GIT_REFUSED", false
	case errors.As(err, &changed):
		code, retryable = "GIT_CHANGED", false
	}
	return failure{code: code, message: run.redactor.Text(err.Error()), retryable: retryable}
}

func (m *Manager) checkpoint(run *active) (string, error) {
	ctx := context.Background()
	status, err := run.git.Run(ctx, []string{"status", "--porcelain=v1", "-z", "--untracked-files=all", "--ignore-submodules=all"}, git.Call{AllPaths: true})
	if err != nil {
		return "", err
	}
	if status != "" {
		if err := run.git.RefuseFiltered(ctx, changedPaths(status)); err != nil {
			return "", err
		}
		identity, err := m.identity(ctx, run)
		if err != nil {
			return "", err
		}
		if _, err := run.git.Run(ctx, []string{"add", "--all"}, git.Call{Settings: identity, AllPaths: true}); err != nil {
			return "", err
		}
		message := fmt.Sprintf("chore(%s): checkpoint\n\nRun %s", run.spec.TaskKey, run.spec.RunID)
		if _, err := run.git.Run(ctx, []string{"commit", "--no-verify", "--no-gpg-sign", "--quiet", "-m", message}, git.Call{Settings: identity, AllPaths: true}); err != nil {
			return "", err
		}
	}
	head, err := run.git.Run(ctx, []string{"rev-parse", "HEAD"}, git.Call{})
	if err != nil {
		return "", err
	}
	return strings.TrimSpace(head), nil
}

func (m *Manager) identity(ctx context.Context, run *active) (map[string]string, error) {
	settings, err := run.git.Settings(ctx)
	if err != nil {
		return nil, err
	}
	local := map[string]string{}
	present := map[string]bool{}
	for _, setting := range settings {
		local[setting[0]] = setting[1]
		present[setting[0]] = true
	}
	owner := git.ReadOwnerDefaults(ctx, m.home.GitHome())
	email := owner.Email
	if present[gitUserEmail] {
		email = local[gitUserEmail]
	}
	if email == "" {
		return map[string]string{
			gitUserName:  "Diwan runner",
			gitUserEmail: "runner@" + m.machineSlug() + ".diwan.invalid",
		}, nil
	}
	out := map[string]string{}
	if !present[gitUserEmail] {
		out[gitUserEmail] = email
	}
	name := owner.Name
	if present[gitUserName] {
		name = local[gitUserName]
	}
	if !present[gitUserName] && name != "" {
		out[gitUserName] = name
	}
	return out, nil
}

func (m *Manager) handoffUpdated(run *active, head string) (bool, error) {
	if head == run.baseline {
		return false, nil
	}
	ctx := context.Background()
	size, err := run.git.Exec(ctx, []string{"cat-file", "-s", head + ":HANDOFF.md"}, git.Call{})
	if err != nil {
		return false, err
	}
	bytes, convErr := strconv.Atoi(strings.TrimSpace(size.Stdout))
	if size.Code != 0 || convErr != nil || bytes <= 0 {
		return false, nil
	}
	diff, err := run.git.Exec(ctx, []string{
		"diff", "--quiet", "--no-ext-diff", "--no-textconv", "--ignore-submodules=all",
		run.baseline, head, "--", "HANDOFF.md",
	}, git.Call{Paths: []string{"HANDOFF.md"}})
	if err != nil {
		return false, err
	}
	if diff.Code != 0 && diff.Code != 1 {
		detail := strings.TrimSpace(diff.Stderr)
		if detail == "" {
			detail = strings.TrimSpace(diff.Stdout)
		}
		if i := strings.LastIndex(detail, "\n"); i >= 0 {
			detail = detail[i+1:]
		}
		return false, &git.WorktreeError{Message: "git diff failed: " + detail}
	}
	return diff.Code == 1, nil
}

func (m *Manager) machineSlug() string {
	slug := strings.Trim(nonSlug.ReplaceAllString(strings.ToLower(m.machine), "-"), "-")
	if slug == "" {
		return "machine"
	}
	return slug
}

// changedPaths are the paths porcelain v1 -z lists that Git will store content for.
func changedPaths(status string) []string {
	fields := strings.Split(status, "\x00")
	var paths []string
	for i := 0; i < len(fields); i++ {
		field := fields[i]
		if len(field) < 4 {
			continue
		}
		x, y := field[0], field[1]
		if x == 'R' || x == 'C' {
			i++
		}
		if x != 'D' && y != 'D' {
			paths = append(paths, field[3:])
		}
	}
	return paths
}
