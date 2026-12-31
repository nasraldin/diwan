package home

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"

	"node/internal/runner/git"
)

const gitQuiet = "--quiet"
const gitVerify = "--verify"

// BranchExistsError says a new run's branch (or its sandbox) already exists in the main clone:
// another run used the same key, typically before the server's data was reset. It is refused
// rather than continuing its work.
type BranchExistsError struct {
	git.WorktreeError
	Branch string
}

func branchExists(branch string) *BranchExistsError {
	return &BranchExistsError{
		WorktreeError: git.WorktreeError{Message: fmt.Sprintf("The branch %s already exists in this repository from an earlier run", branch)},
		Branch:        branch,
	}
}

// Unwrap lets errors.As find the WorktreeError.
func (e *BranchExistsError) Unwrap() error { return &e.WorktreeError }

// PathGuardError says a folder outside the sandboxes was asked for (FR-54: agents never write
// elsewhere).
type PathGuardError struct{ Path string }

func (e *PathGuardError) Error() string {
	return e.Path + " is not a sandbox under .diwan/worktrees"
}

// WorktreeSpec is what a run needs of its sandbox.
type WorktreeSpec struct {
	Workspace, Project, TaskKey, Slug string
	// BaseBranch is where a new branch starts; "HEAD" for whatever a local folder has checked out.
	BaseBranch string
	// Folder is a local project folder (an absolute path) used as the main clone; empty for the
	// project's clone in the home folder.
	Folder string
	// ApprovedFolder pins the local directory selected by the authorizer.
	ApprovedFolder os.FileInfo
	// NewBranch refuses a branch that exists, so a run never picks up another run's work.
	NewBranch bool
}

// Worktree is a run's sandbox.
type Worktree struct {
	Path, Branch, MainClone string
	// Git is the only way to run Git in this sandbox (the sandbox is untrusted input to Git).
	Git *git.HardenedGit
}

// AssertSandbox fails unless path is inside a sandbox (`.diwan/worktrees/<project>/<KEY>-<slug>`),
// and returns it with its links resolved: a link cannot lead an agent into the main clone.
func (f *Folder) AssertSandbox(path string) (string, error) {
	resolvedPath, err := filepath.EvalSymlinks(path)
	if err != nil {
		return "", &PathGuardError{Path: path}
	}
	inside, err := filepath.Rel(f.Worktrees(), resolvedPath)
	if err != nil || inside == "." || filepath.IsAbs(inside) || len(strings.Split(inside, string(filepath.Separator))) < 2 || firstPart(inside) == ".." {
		return "", &PathGuardError{Path: path}
	}
	return resolvedPath, nil
}

func firstPart(path string) string {
	first, _, _ := strings.Cut(path, string(filepath.Separator))
	return first
}

// PrepareWorktree is the run's sandbox: a git worktree of the main clone on
// `diwan/<KEY>-<slug>`, created from the base branch when the branch is new and reused when it
// exists (a continued task; a run marked NewBranch is refused instead, so it never picks up
// another run's work). The main clone's working tree is never touched; only Git's worktree
// metadata in it changes.
func (f *Folder) PrepareWorktree(ctx context.Context, spec WorktreeSpec) (*Worktree, error) {
	// Before anything is created: older Git can't write the sandbox's files (docs/17 §5 C1).
	if _, err := git.RequireVersion(ctx); err != nil {
		return nil, err
	}
	mainClone := f.MainClone(spec.Workspace, spec.Project)
	missing := fmt.Sprintf("The main copy of %s is missing at %s; clone it there first", spec.Project, mainClone)
	if spec.Folder != "" {
		var err error
		if mainClone, err = f.localFolder(spec.Folder); err != nil {
			return nil, err
		}
		if spec.ApprovedFolder != nil {
			current, err := os.Stat(mainClone)
			if err != nil || mainClone != spec.Folder || !os.SameFile(spec.ApprovedFolder, current) {
				return nil, &git.WorktreeError{Message: "the authorized project directory changed"}
			}
		}
		missing = spec.Folder + " is not the top folder of a git repository"
	}
	branch := "diwan/" + spec.TaskKey + "-" + spec.Slug
	path := f.WorktreePath(spec.Project, spec.TaskKey, spec.Slug)
	// Before anything is written: no component on the way to the sandbox may be a link.
	if err := f.assertRealPath(path); err != nil {
		return nil, err
	}
	main, err := git.ForMainClone(mainClone, f.GitHome(), missing)
	if err != nil {
		return nil, err
	}
	listed, err := main.Run(ctx, []string{"worktree", "list", "--porcelain", "-z"}, git.Call{})
	if err != nil {
		return nil, err
	}
	registered, found := registeredBranch(listed, path)
	switch {
	case found && spec.NewBranch:
		return nil, branchExists(branch)
	case found:
		return f.reuseWorktree(ctx, registered, path, branch, mainClone, main)
	}
	return f.createWorktree(ctx, spec, path, branch, mainClone, main)
}

// registeredBranch is the branch `git worktree list --porcelain -z` says the sandbox at path is
// on (empty when detached), and whether Git lists it at all.
func registeredBranch(listed, path string) (branch string, found bool) {
	for block := range strings.SplitSeq(listed, "\x00\x00") {
		var entryPath, entryBranch string
		for line := range strings.SplitSeq(block, "\x00") {
			if rest, ok := strings.CutPrefix(line, "worktree "); ok && entryPath == "" {
				entryPath = rest
			}
			if rest, ok := strings.CutPrefix(line, "branch refs/heads/"); ok && entryBranch == "" {
				entryBranch = rest
			}
		}
		if entryPath != "" && filepath.Clean(entryPath) == path {
			return entryBranch, true
		}
	}
	return "", false
}

func (f *Folder) reuseWorktree(ctx context.Context, registered, path, branch, mainClone string, main *git.HardenedGit) (*Worktree, error) {
	if registered != branch {
		if registered == "" {
			registered = "detached"
		}
		return nil, &git.WorktreeError{Message: fmt.Sprintf("%s is a sandbox for another branch (%s)", path, registered)}
	}
	if _, err := f.AssertSandbox(path); err != nil {
		return nil, err
	}
	sandbox, err := f.sandboxGit(ctx, path, mainClone)
	if err != nil {
		return nil, err
	}
	// No index yet: an earlier start stopped between creating the sandbox and writing its files.
	if _, err := os.Lstat(filepath.Join(sandbox.GitDir, "index")); errors.Is(err, fs.ErrNotExist) {
		if err := fillUnfinished(ctx, main, sandbox, path); err != nil {
			return nil, err
		}
	} else if err != nil {
		return nil, err
	}
	return &Worktree{Path: path, Branch: branch, MainClone: mainClone, Git: sandbox}, nil
}

// fillUnfinished writes the files of a sandbox an earlier start left without them. Only an
// untouched folder is filled in; anything else in it is kept and the start refused.
func fillUnfinished(ctx context.Context, main, sandbox *git.HardenedGit, path string) error {
	entries, err := os.ReadDir(path)
	if err != nil {
		return err
	}
	for _, entry := range entries {
		if entry.Name() != ".git" {
			return git.NewUnfinishedSandboxError(path)
		}
	}
	return checkOut(ctx, main, sandbox, path)
}

func (f *Folder) createWorktree(ctx context.Context, spec WorktreeSpec, path, branch, mainClone string, main *git.HardenedGit) (*Worktree, error) {
	if _, err := main.Run(ctx, []string{"worktree", "prune"}, git.Call{}); err != nil {
		return nil, err
	}
	// One level at a time, so a link created meanwhile is not followed by a recursive mkdir.
	if err := os.Mkdir(filepath.Join(f.Worktrees(), spec.Project), 0o700); err != nil && !errors.Is(err, fs.ErrExist) {
		return nil, err
	}
	if err := f.assertRealPath(path); err != nil {
		return nil, err
	}
	exists, err := main.Exec(ctx, []string{"show-ref", gitVerify, gitQuiet, "refs/heads/" + branch}, git.Call{})
	if err != nil {
		return nil, err
	}
	// `--no-checkout`: Git would otherwise write the files in a child Git that reads settings
	// for the new branch (`includeIf "onbranch:…"`) the main clone's listing never saw. The files
	// are written below by the sandbox's own HardenedGit instead.
	switch {
	case exists.Code == 0 && spec.NewBranch:
		return nil, branchExists(branch)
	case exists.Code == 0:
		_, err = main.Run(ctx, []string{"worktree", "add", "--no-checkout", path, branch}, git.Call{})
	default:
		var base string
		if base, err = resolveBase(ctx, main, spec.BaseBranch); err == nil {
			// `--no-track`: the sandbox's branch gets no upstream, so creating it writes no settings.
			_, err = main.Run(ctx, []string{"worktree", "add", "--no-checkout", "--no-track", "-b", branch, path, base}, git.Call{})
		}
	}
	if err != nil {
		return nil, err
	}
	if _, err := f.AssertSandbox(path); err != nil {
		return nil, err
	}
	sandbox, err := f.sandboxGit(ctx, path, mainClone)
	if err != nil {
		return nil, err
	}
	if err := checkOut(ctx, main, sandbox, path); err != nil {
		return nil, err
	}
	return &Worktree{Path: path, Branch: branch, MainClone: mainClone, Git: sandbox}, nil
}

// checkOut writes the files of a sandbox that holds none yet (only its `.git` file) with its own
// HardenedGit: the same settings, driver turn-off and checks as every other call. Attributes come
// from HEAD for both the runner's check and Git (`--attr-source`). A sandbox whose files could
// not be written held nothing but what Git just wrote, so it is removed and the next run does not
// reuse a half-written one.
func checkOut(ctx context.Context, main, sandbox *git.HardenedGit, path string) error {
	_, err := sandbox.Run(ctx, []string{"reset", "--hard", gitQuiet, "--no-recurse-submodules"}, git.Call{AllPaths: true, AttributesFrom: "HEAD"})
	if err == nil {
		return nil
	}
	if removed, rerr := main.Exec(ctx, []string{"worktree", "remove", "--force", path}, git.Call{}); rerr == nil && removed.Code == 0 {
		return err
	}
	return &git.WorktreeError{Message: fmt.Sprintf("%s. Diwan couldn’t remove the unfinished sandbox at %s; delete that folder and start the task again.", err, path)}
}

func (f *Folder) sandboxGit(ctx context.Context, workdir, mainClone string) (*git.HardenedGit, error) {
	owner := git.ReadOwnerDefaults(ctx, f.GitHome())
	return git.ForSandbox(git.SandboxOptions{Workdir: workdir, MainClone: mainClone, GitHome: f.GitHome(), ExcludesFile: owner.ExcludesFile})
}

// assertRealPath fails unless every existing component from the home folder down to path is a
// real folder (or the missing tail): `lstat`, never following a link. The home folder itself was
// resolved when it was opened. Checked again right after each folder is created.
func (f *Folder) assertRealPath(path string) error {
	inside, err := filepath.Rel(f.Root, path)
	if err != nil || inside == "." || filepath.IsAbs(inside) || firstPart(inside) == ".." {
		return &PathGuardError{Path: path}
	}
	current := f.Root
	for part := range strings.SplitSeq(inside, string(filepath.Separator)) {
		current = filepath.Join(current, part)
		info, err := os.Lstat(current)
		if errors.Is(err, fs.ErrNotExist) {
			return nil
		}
		if err != nil {
			return err
		}
		if info.Mode()&fs.ModeSymlink != 0 || !info.IsDir() {
			return &PathGuardError{Path: path}
		}
	}
	return nil
}

// localFolder is the main clone of a run on a local folder: an existing git repository's
// top-level folder, outside Diwan's own `.diwan` folder. The folder itself is only read; the run's
// sandbox is a worktree under `.diwan/worktrees`, like any other.
func (f *Folder) localFolder(folder string) (string, error) {
	if !filepath.IsAbs(folder) {
		return "", &git.WorktreeError{Message: folder + " is not an absolute path"}
	}
	resolvedPath, err := filepath.EvalSymlinks(folder)
	if err != nil {
		return "", &git.WorktreeError{Message: fmt.Sprintf("The folder %s doesn’t exist on this machine", folder)}
	}
	// Path semantics, not string prefixes: a folder named "..x" is inside, "../x" is not.
	inside, err := filepath.Rel(f.Internal(), resolvedPath)
	if err == nil && !filepath.IsAbs(inside) && firstPart(inside) != ".." {
		return "", &git.WorktreeError{Message: folder + " is inside Diwan’s own folder; choose a project folder"}
	}
	// That it is a repository's top folder (a real `.git` folder in it) is checked when its
	// HardenedGit is made: Git itself is never run in the owner's folder before that.
	return resolvedPath, nil
}

func resolveBase(ctx context.Context, main *git.HardenedGit, baseBranch string) (string, error) {
	// A run on a local folder starts from whatever the folder has checked out.
	if baseBranch == "HEAD" {
		out, err := main.Run(ctx, []string{"rev-parse", gitVerify, "HEAD^{commit}"}, git.Call{})
		return strings.TrimSpace(out), err
	}
	for _, ref := range []string{"refs/heads/" + baseBranch, "refs/remotes/origin/" + baseBranch} {
		result, err := main.Exec(ctx, []string{"show-ref", gitVerify, gitQuiet, ref}, git.Call{})
		if err != nil {
			return "", err
		}
		if result.Code == 0 {
			return ref, nil
		}
	}
	return "", &git.WorktreeError{Message: fmt.Sprintf("Branch %s does not exist in the main copy", baseBranch)}
}
