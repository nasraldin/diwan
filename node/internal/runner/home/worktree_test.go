package home

import (
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"

	"node/internal/runner/git"
	"node/internal/runner/git/gittest"
)

const taskBranch = "moca/AJR-142-refund-rules"

func skipOnWindows(t *testing.T) {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("these tests use shell scripts and links")
	}
}

func write(t testing.TB, path, text string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(text), 0o600); err != nil {
		t.Fatal(err)
	}
}

func read(t testing.TB, path string) string {
	t.Helper()
	text, err := os.ReadFile(filepath.Clean(path))
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		t.Fatal(err)
	}
	return string(text)
}

// repo is a temporary folder with a git repository in it holding one commit.
func repo(t *testing.T, path string) {
	t.Helper()
	if err := os.MkdirAll(path, 0o700); err != nil {
		t.Fatal(err)
	}
	gittest.Git(t, path, "init", "--quiet")
	write(t, filepath.Join(path, "README.md"), "# Ajrly\n")
	write(t, filepath.Join(path, "HANDOFF.md"), "# Handoff\n")
	gittest.Git(t, path, "add", "--all")
	gittest.Git(t, path, "commit", "--quiet", "-m", "Initial commit")
}

type fixture struct {
	home      *Folder
	mainClone string
	root      string
}

// homeWithMainClone is a temporary Moca Studio folder with a main clone of `home/ajrly` holding one
// commit.
func homeWithMainClone(t *testing.T) *fixture {
	t.Helper()
	skipOnWindows(t)
	root, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	folder, err := Open(filepath.Join(root, "Moca Studio"))
	if err != nil {
		t.Fatal(err)
	}
	f := &fixture{home: folder, mainClone: folder.MainClone("home", "ajrly"), root: root}
	repo(t, f.mainClone)
	return f
}

func spec() WorktreeSpec {
	return WorktreeSpec{Workspace: "home", Project: "ajrly", TaskKey: "AJR-142", Slug: "refund-rules", BaseBranch: "main"}
}

func (f *fixture) prepare(t *testing.T, s WorktreeSpec) (*Worktree, error) {
	t.Helper()
	return f.home.PrepareWorktree(t.Context(), s)
}

func (f *fixture) mustPrepare(t *testing.T, s WorktreeSpec) *Worktree {
	t.Helper()
	w, err := f.prepare(t, s)
	if err != nil {
		t.Fatal(err)
	}
	return w
}

// attacker is a program Git must never run, and the file it writes when it does.
func attacker(t *testing.T, root string) (payload string, marker func() string) {
	t.Helper()
	dir := filepath.Join(root, "attacker")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		t.Fatal(err)
	}
	ran := filepath.Join(dir, "ran")
	payload = filepath.Join(dir, "payload.sh")
	gittest.WriteExecutable(t, payload, "#!/bin/sh\necho \"$0 $*\" >> '"+ran+"'\ncat\n")
	return payload, func() string { return read(t, ran) }
}

func TestMakesEachTaskAWorktreeUnderDiwanWorktreesAndNeverTouchesTheMainCopy(t *testing.T) { // home.test.ts
	f := homeWithMainClone(t)
	headBefore := gittest.Git(t, f.mainClone, "rev-parse", "HEAD")
	s := spec()
	worktree := f.mustPrepare(t, s)
	if want := filepath.Join(f.home.Root, ".moca", "worktrees", "ajrly", "AJR-142-refund-rules"); worktree.Path != want {
		t.Errorf("the sandbox is at %s, want %s", worktree.Path, want)
	}
	if worktree.Branch != taskBranch || gittest.Git(t, worktree.Path, "branch", "--show-current") != taskBranch {
		t.Errorf("the sandbox is on %s", worktree.Branch)
	}

	// An agent works in the sandbox …
	write(t, filepath.Join(worktree.Path, "refund.ts"), "export {};\n")
	gittest.Git(t, worktree.Path, "add", "--all")
	gittest.Git(t, worktree.Path, "commit", "--quiet", "-m", "work")
	// … and the main copy stays on main, clean, at the same commit.
	if got := gittest.Git(t, f.mainClone, "branch", "--show-current"); got != "main" {
		t.Errorf("the main copy is on %s", got)
	}
	if got := gittest.Git(t, f.mainClone, "status", "--porcelain"); got != "" {
		t.Errorf("the main copy is not clean: %s", got)
	}
	if got := gittest.Git(t, f.mainClone, "rev-parse", "HEAD"); got != headBefore {
		t.Errorf("the main copy moved to %s", got)
	}

	// The same task again reuses its sandbox and branch.
	again := f.mustPrepare(t, s)
	if again.Path != worktree.Path {
		t.Errorf("a second sandbox at %s", again.Path)
	}
	if got := gittest.Git(t, again.Path, "log", "-1", "--format=%s"); got != "work" {
		t.Errorf("the reused sandbox is at %q", got)
	}
}

func TestContinuesAnExistingTaskBranchWhoseSandboxWasRemoved(t *testing.T) { // home.test.ts
	f := homeWithMainClone(t)
	gittest.Git(t, f.mainClone, "branch", taskBranch)
	worktree := f.mustPrepare(t, spec())
	if got := gittest.Git(t, worktree.Path, "branch", "--show-current"); got != taskBranch {
		t.Errorf("on %s", got)
	}
}

func TestExplainsAMissingMainCopyOrBaseBranch(t *testing.T) { // home.test.ts
	f := homeWithMainClone(t)
	missing := spec()
	missing.Project = "auvra"
	_, err := f.prepare(t, missing)
	var worktree *git.WorktreeError
	if !errors.As(err, &worktree) || !strings.Contains(err.Error(), "The main copy of auvra is missing at ") {
		t.Fatalf("got %v", err)
	}
	develop := spec()
	develop.BaseBranch = "develop"
	if _, err := f.prepare(t, develop); err == nil || !strings.Contains(err.Error(), "develop does not exist") {
		t.Fatalf("got %v", err)
	}
}

func TestGuardsPathsOnlySandboxesPassLinksIntoTheMainCopyDoNot(t *testing.T) { // home.test.ts
	f := homeWithMainClone(t)
	worktree := f.mustPrepare(t, spec())
	if got, err := f.home.AssertSandbox(worktree.Path); err != nil || got != worktree.Path {
		t.Fatalf("got %q, %v", got, err)
	}
	if got, err := f.home.AssertSandbox(filepath.Join(worktree.Path, "README.md")); err != nil || !strings.Contains(got, "AJR-142") {
		t.Fatalf("got %q, %v", got, err)
	}
	for _, outside := range []string{f.mainClone, f.home.Root, f.home.Worktrees(), filepath.Join(f.home.Worktrees(), "ajrly"), filepath.Join(f.root, "nothing")} {
		var guard *PathGuardError
		if _, err := f.home.AssertSandbox(outside); !errors.As(err, &guard) {
			t.Errorf("%s: got %v", outside, err)
		}
	}
	link := filepath.Join(f.home.Worktrees(), "ajrly", "AJR-9-sneaky")
	if err := os.Symlink(f.mainClone, link); err != nil {
		t.Fatal(err)
	}
	var guard *PathGuardError
	if _, err := f.home.AssertSandbox(link); !errors.As(err, &guard) {
		t.Errorf("a link into the main copy: got %v", err)
	}
}

func entries(t *testing.T, dir string) []string {
	t.Helper()
	list, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, e := range list {
		names = append(names, e.Name())
	}
	return names
}

func TestR4NeverWritesThroughASymlinkedProjectFolderIntoTheMainCopy(t *testing.T) { // home.test.ts
	f := homeWithMainClone(t)
	before := entries(t, f.mainClone)
	worktreesBefore := gittest.Git(t, f.mainClone, "worktree", "list", "--porcelain")
	if err := os.Symlink(f.mainClone, filepath.Join(f.home.Worktrees(), "ajrly")); err != nil {
		t.Fatal(err)
	}
	var guard *PathGuardError
	if _, err := f.prepare(t, spec()); !errors.As(err, &guard) {
		t.Fatalf("got %v", err)
	}
	if got := entries(t, f.mainClone); !slices.Equal(got, before) {
		t.Errorf("the main copy holds %v, was %v", got, before)
	}
	if got := gittest.Git(t, f.mainClone, "worktree", "list", "--porcelain"); got != worktreesBefore {
		t.Errorf("the worktree list changed: %s", got)
	}
	if got := gittest.Git(t, f.mainClone, "status", "--porcelain"); got != "" {
		t.Errorf("the main copy is not clean: %s", got)
	}
}

func TestR4RefusesASymlinkedDiwanWorktreesToo(t *testing.T) { // home.test.ts
	f := homeWithMainClone(t)
	elsewhere := filepath.Join(f.home.Root, "elsewhere")
	if err := os.Mkdir(elsewhere, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.Remove(f.home.Worktrees()); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(elsewhere, f.home.Worktrees()); err != nil {
		t.Fatal(err)
	}
	var guard *PathGuardError
	if _, err := f.prepare(t, spec()); !errors.As(err, &guard) {
		t.Fatalf("got %v", err)
	}
	if got := entries(t, elsewhere); len(got) != 0 {
		t.Errorf("something was written through the link: %v", got)
	}
	if got := gittest.Git(t, f.mainClone, "status", "--porcelain"); got != "" {
		t.Errorf("the main copy is not clean: %s", got)
	}
}

// localRepo is a git repository in a folder with a space in its name, outside the home folder.
func localRepo(t *testing.T) string {
	t.Helper()
	root, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	folder := filepath.Join(root, "my project")
	repo(t, folder)
	return folder
}

func localSpec(folder string) WorktreeSpec {
	s := spec()
	s.Workspace, s.Project, s.Folder, s.BaseBranch = "local", "my-project", folder, "HEAD"
	return s
}

func TestARunOnALocalFolderUsesTheFolderAsTheMainCloneAndWorksInASandboxNeverInTheFolder(t *testing.T) { // home.test.ts
	f := homeWithMainClone(t)
	folder := localRepo(t)
	headBefore := gittest.Git(t, folder, "rev-parse", "HEAD")
	worktree := f.mustPrepare(t, localSpec(folder))
	if worktree.MainClone != folder {
		t.Errorf("the main clone is %s, want %s", worktree.MainClone, folder)
	}
	if want := filepath.Join(f.home.Worktrees(), "my-project", "AJR-142-refund-rules"); worktree.Path != want {
		t.Errorf("the sandbox is at %s, want %s", worktree.Path, want)
	}
	if got := gittest.Git(t, worktree.Path, "rev-parse", "--abbrev-ref", "HEAD"); got != taskBranch {
		t.Errorf("on %s", got)
	}
	if got := gittest.Git(t, folder, "rev-parse", "HEAD"); got != headBefore {
		t.Errorf("the folder moved to %s", got)
	}
	if got := gittest.Git(t, folder, "status", "--porcelain"); got != "" {
		t.Errorf("the folder is not clean: %s", got)
	}
}

func TestARunOnALocalFolderRefusesAFolderThatIsMissingNotARepositorysTopOrInsideDiwan(t *testing.T) { // home.test.ts
	f := homeWithMainClone(t)
	folder := localRepo(t)
	if err := os.Mkdir(filepath.Join(folder, "sub"), 0o700); err != nil {
		t.Fatal(err)
	}
	plain, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	for path, want := range map[string]string{
		filepath.Join(folder, "nope"): "doesn’t exist on this machine",
		filepath.Join(folder, "sub"):  "top folder of a git repository",
		f.home.Worktrees():            "inside Moca Studio",
		plain:                         "git repository",
		"relative/folder":             "is not an absolute path",
	} {
		s := localSpec(path)
		s.Project = "p"
		_, err := f.prepare(t, s)
		var worktree *git.WorktreeError
		if !errors.As(err, &worktree) || !strings.Contains(err.Error(), want) {
			t.Errorf("%s: got %v, want %q", path, err, want)
		}
	}
}

func TestARunOnALocalFolderTreatsAFolderNamedDotDotXInsideDiwanAsInside(t *testing.T) { // home.test.ts
	f := homeWithMainClone(t)
	sneaky := filepath.Join(f.home.Internal(), "..x")
	repo(t, sneaky)
	s := localSpec(sneaky)
	s.Project = "p"
	if _, err := f.prepare(t, s); err == nil || !strings.Contains(err.Error(), "inside Moca Studio") {
		t.Fatalf("got %v", err)
	}
}

func TestARunOnALocalFolderRefusesANewRunWhoseBranchAlreadyExistsInsteadOfContinuingIt(t *testing.T) { // home.test.ts
	f := homeWithMainClone(t)
	folder := localRepo(t)
	// An earlier run with the same key (the server's data was reset since).
	gittest.Git(t, folder, "branch", taskBranch)
	s := localSpec(folder)
	s.Project = "p"
	fresh := s
	fresh.NewBranch = true
	var exists *BranchExistsError
	if _, err := f.prepare(t, fresh); !errors.As(err, &exists) || exists.Branch != taskBranch {
		t.Fatalf("got %v", err)
	}
	// A continuation of the task still picks its branch up.
	worktree := f.mustPrepare(t, s)
	if got := gittest.Git(t, worktree.Path, "branch", "--show-current"); got != taskBranch {
		t.Errorf("on %s", got)
	}
	// And a new run never reuses the sandbox either.
	if _, err := f.prepare(t, fresh); !errors.As(err, &exists) {
		t.Fatalf("got %v", err)
	}
}

func TestPrepareWorktreeRefusesARegisteredSandboxWhoseGitWasChanged(t *testing.T) { // git.test.ts
	f := homeWithMainClone(t)
	worktree := f.mustPrepare(t, spec())
	gittest.Git(t, f.root, "init", "--quiet", "evil")
	write(t, filepath.Join(worktree.Path, ".git"), "gitdir: "+filepath.Join(f.root, "evil", ".git")+"\n")
	var untrusted *git.UntrustedSandboxError
	if _, err := f.prepare(t, spec()); !errors.As(err, &untrusted) {
		t.Fatalf("got %v", err)
	}
}

func TestWritesTheSandboxsFilesThroughTheSandboxsHardenedGit(t *testing.T) { // git.test.ts "sandbox creation"
	f := homeWithMainClone(t)
	// A Git that calls through and logs every call: it records which repository ran each command.
	fake := gittest.NewFake(t, "2.56.0")
	gittest.PathFirst(t, fake.Dir)
	worktree := f.mustPrepare(t, spec())
	var add, reset string
	for _, call := range fake.Calls() {
		switch {
		case strings.Contains(call, " worktree add "):
			add = call
		case strings.Contains(call, " reset "):
			reset = call
		}
	}
	if !strings.Contains(add, "--git-dir="+filepath.Join(f.mainClone, ".git")+" ") || !strings.Contains(add, " --no-checkout ") {
		t.Errorf("the sandbox was added with %q", add)
	}
	if !strings.Contains(reset, "--git-dir="+worktree.Git.GitDir+" ") || !strings.HasSuffix(reset, " reset --hard --quiet --no-recurse-submodules") || !strings.Contains(reset, " --attr-source=HEAD ") {
		t.Errorf("the files were written with %q, want the sandbox's own %s", reset, worktree.Git.GitDir)
	}
	if got := read(t, filepath.Join(worktree.Path, "README.md")); got != "# Ajrly\n" {
		t.Errorf("README.md is %q", got)
	}
	if out, err := worktree.Git.Run(t.Context(), []string{"status", "--porcelain"}, git.Call{}); err != nil || out != "" {
		t.Errorf("status: %q, %v", out, err)
	}
}

func TestWritesTheFilesOfASandboxAnEarlierStartLeftWithoutThem(t *testing.T) { // git.test.ts "sandbox creation"
	f := homeWithMainClone(t)
	path := f.home.WorktreePath("ajrly", "AJR-142", "refund-rules")
	gittest.Git(t, f.mainClone, "worktree", "add", "--quiet", "--no-checkout", "-b", taskBranch, path)
	worktree := f.mustPrepare(t, spec())
	if got := read(t, filepath.Join(worktree.Path, "README.md")); got != "# Ajrly\n" {
		t.Errorf("README.md is %q", got)
	}
}

func TestKeepsFilesInASandboxAnEarlierStartLeftWithoutGitsFilesAndRefusesIt(t *testing.T) { // git.test.ts "sandbox creation"
	f := homeWithMainClone(t)
	path := f.home.WorktreePath("ajrly", "AJR-142", "refund-rules")
	gittest.Git(t, f.mainClone, "worktree", "add", "--quiet", "--no-checkout", "-b", taskBranch, path)
	write(t, filepath.Join(path, "notes.md"), "keep me\n")
	write(t, filepath.Join(path, ".gitattributes"), "* filter=late\n")
	var unfinished *git.UnfinishedSandboxError
	if _, err := f.prepare(t, spec()); !errors.As(err, &unfinished) || unfinished.Path != path {
		t.Fatalf("got %v", err)
	}
	if got := read(t, filepath.Join(path, "notes.md")); got != "keep me\n" {
		t.Errorf("notes.md is %q", got)
	}
	if got := gittest.Git(t, f.mainClone, "worktree", "list", "--porcelain"); !strings.Contains(got, path) {
		t.Errorf("the sandbox is no longer listed: %s", got)
	}
}

func TestNeverRunsAFilterDriverIncludedOnlyForTheSandboxsBranch(t *testing.T) { // git.test.ts "sandbox creation"
	f := homeWithMainClone(t)
	payload, marker := attacker(t, f.root)
	write(t, filepath.Join(f.mainClone, ".gitattributes"), "*.ts filter=branchonly\n")
	write(t, filepath.Join(f.mainClone, "refund.ts"), "export {};\n")
	gittest.Git(t, f.mainClone, "add", "--all")
	gittest.Git(t, f.mainClone, "commit", "--quiet", "-m", "Add refund")
	write(t, filepath.Join(f.mainClone, ".git", "branch-only.cfg"), "[filter \"branchonly\"]\n\tsmudge = "+payload+"\n\tclean = "+payload+"\n")
	gittest.Git(t, f.mainClone, "config", "includeIf.onbranch:moca/**.path", "branch-only.cfg")
	worktree := f.mustPrepare(t, spec())
	if got := marker(); got != "" {
		t.Fatalf("Git ran the attacker's program: %s", got)
	}
	if got := read(t, filepath.Join(worktree.Path, "refund.ts")); got != "export {};\n" {
		t.Errorf("refund.ts is %q", got)
	}
}
