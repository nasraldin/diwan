package git

import (
	"fmt"
	"strings"
)

// WorktreeError is why a run's sandbox could not be prepared, or Git could not be run in it. The
// message is written for the person who owns the machine.
type WorktreeError struct{ Message string }

func (e *WorktreeError) Error() string { return e.Message }

// UntrustedSandboxError says the sandbox's link to its Git repository is not the one the runner
// made, so the runner will not run Git there: Git would read settings the agent chose and could
// run its programs.
type UntrustedSandboxError struct {
	WorktreeError
	Path string
}

func untrusted(path, reason string) *UntrustedSandboxError {
	return &UntrustedSandboxError{
		WorktreeError: WorktreeError{Message: fmt.Sprintf(
			"Moca Studio won’t run Git in the sandbox at %s: %s. Delete that folder and start the task again. Its branch and commits are kept.", path, reason)},
		Path: path,
	}
}

// Unwrap lets errors.As find the WorktreeError.
func (e *UntrustedSandboxError) Unwrap() error { return &e.WorktreeError }

// FilterError says a change uses a Git filter (Git LFS, for example). The runner never runs
// filters, so committing it would store the wrong content.
type FilterError struct {
	WorktreeError
	// Path is the first path that has a filter, Filter its filter and Others how many more do.
	Path, Filter string
	Others       int
}

func newFilterError(path, filter string, others int) *FilterError {
	more := ""
	if others > 0 {
		more = fmt.Sprintf(" (and %d more)", others)
	}
	return &FilterError{
		WorktreeError: WorktreeError{Message: fmt.Sprintf(
			"Moca Studio didn’t save a checkpoint: %s%s uses the Git filter “%s”, and the runner doesn’t run Git filters. Commit these changes during the run instead.", path, more, filter)},
		Path: path, Filter: filter, Others: others,
	}
}

// Unwrap lets errors.As find the WorktreeError.
func (e *FilterError) Unwrap() error { return &e.WorktreeError }

// SettingsChangedError says the repository's settings or attributes changed while the runner was
// running Git in it. Git may have read the changed ones, so the runner stops instead of trusting
// what that call did.
type SettingsChangedError struct {
	WorktreeError
	Path string
}

func settingsChanged(path string) *SettingsChangedError {
	return &SettingsChangedError{
		WorktreeError: WorktreeError{Message: fmt.Sprintf(
			"Moca Studio stopped this run: the Git settings or attributes of the repository at %s changed while the runner was using Git there. Check the repository’s .git/config and .gitattributes files, then start the task again.", path)},
		Path: path,
	}
}

// Unwrap lets errors.As find the WorktreeError.
func (e *SettingsChangedError) Unwrap() error { return &e.WorktreeError }

// UnfinishedSandboxError says a sandbox an earlier start left unfinished (Git never wrote its
// files) holds files Git has no record of. The runner won't overwrite or delete them.
type UnfinishedSandboxError struct {
	WorktreeError
	Path string
}

// NewUnfinishedSandboxError is the error for the sandbox at path.
func NewUnfinishedSandboxError(path string) *UnfinishedSandboxError {
	return &UnfinishedSandboxError{
		WorktreeError: WorktreeError{Message: fmt.Sprintf(
			"Moca Studio didn’t reuse the sandbox at %s: an earlier start stopped before Git wrote its files, and the folder now holds files Git has no record of. Move anything you need out of that folder, delete it, and start the task again.", path)},
		Path: path,
	}
}

// Unwrap lets errors.As find the WorktreeError.
func (e *UnfinishedSandboxError) Unwrap() error { return &e.WorktreeError }

// VersionError says the Git on this machine is older than the least the runner works with, or
// there is no Git that works. The runner refuses before it creates or changes anything (no
// sandbox, no run files), since older Git can't run the hardened checkout (`--attr-source`, Git
// 2.41).
type VersionError struct {
	// Found is the version Git reported, or empty when no working Git was found.
	Found string
}

func (e *VersionError) Error() string {
	if e.Found == "" {
		return fmt.Sprintf("Moca Studio needs Git %s or later and couldn’t find a working Git on this machine. Install Git, then start the run again.", minGit())
	}
	return fmt.Sprintf("Moca Studio needs Git %s or later; this machine has %s. Update Git, then start the run again.", minGit(), e.Found)
}

// failure is Git's own message for a call that failed: the last line of what it printed.
func failure(command, stderr, stdout string) *WorktreeError {
	detail := strings.TrimSpace(stderr)
	if detail == "" {
		detail = strings.TrimSpace(stdout)
	}
	if i := strings.LastIndex(detail, "\n"); i >= 0 {
		detail = detail[i+1:]
	}
	return &WorktreeError{Message: fmt.Sprintf("git %s failed: %s", command, detail)}
}
