package git

import (
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"

	"node/internal/runner/git/gittest"
)

const branch = "diwan/AJR-142-refund-rules"

// fixture is a main clone with one sandbox made by `git worktree add`, as the home folder makes
// them, and a program an attacker would want Git to run.
type fixture struct {
	t         *testing.T
	root      string
	gitHome   string
	mainClone string
	path      string
	dotGit    string
	adminDir  string
	git       *HardenedGit
	payload   string
	ran       string
}

func skipOnWindows(t *testing.T) {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("these tests use shell scripts")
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

// repoRoot is a temporary folder with every link resolved, as the home folder's is.
func repoRoot(t *testing.T) string {
	t.Helper()
	root, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	return root
}

func newMainClone(t *testing.T, root string) string {
	t.Helper()
	main := filepath.Join(root, "Diwan", "home", "ajrly")
	if err := os.MkdirAll(main, 0o700); err != nil {
		t.Fatal(err)
	}
	gittest.Git(t, main, "init", "--quiet")
	write(t, filepath.Join(main, "README.md"), "# Ajrly\n")
	write(t, filepath.Join(main, "HANDOFF.md"), "# Handoff\n")
	gittest.Git(t, main, "add", "--all")
	gittest.Git(t, main, "commit", "--quiet", "-m", "Initial commit")
	return main
}

func sandbox(t *testing.T) *fixture {
	t.Helper()
	skipOnWindows(t)
	root := repoRoot(t)
	f := &fixture{t: t, root: root, mainClone: newMainClone(t, root)}
	f.gitHome = filepath.Join(root, "Diwan", ".diwan", "cache", "git-home")
	if err := os.MkdirAll(f.gitHome, 0o700); err != nil {
		t.Fatal(err)
	}
	f.path = filepath.Join(root, "Diwan", ".diwan", "worktrees", "ajrly", "AJR-142-refund-rules")
	gittest.Git(t, f.mainClone, "worktree", "add", "--quiet", "-b", branch, f.path)
	f.dotGit = filepath.Join(f.path, ".git")
	f.adminDir = strings.TrimSpace(strings.TrimPrefix(read(t, f.dotGit), "gitdir: "))
	var err error
	if f.git, err = ForSandbox(SandboxOptions{Workdir: f.path, MainClone: f.mainClone, GitHome: f.gitHome}); err != nil {
		t.Fatal(err)
	}
	attacker := filepath.Join(root, "attacker")
	f.payload, f.ran = filepath.Join(attacker, "payload.sh"), filepath.Join(attacker, "ran")
	if err := os.MkdirAll(attacker, 0o700); err != nil {
		t.Fatal(err)
	}
	gittest.WriteExecutable(t, f.payload, "#!/bin/sh\necho \"$0 $*\" >> '"+f.ran+"'\ncat\n")
	return f
}

// marker is what the attacker's program wrote when Git ran it.
func (f *fixture) marker() string { return read(f.t, f.ran) }

func (f *fixture) run(args ...string) (string, error) {
	return f.git.Run(f.t.Context(), args, Call{})
}

func (f *fixture) mustRun(args ...string) string {
	f.t.Helper()
	out, err := f.run(args...)
	if err != nil {
		f.t.Fatal(err)
	}
	return out
}

func wantUntrusted(t *testing.T, err error, reason string) {
	t.Helper()
	var untrusted *UntrustedSandboxError
	if !errors.As(err, &untrusted) {
		t.Fatalf("got %v, want an UntrustedSandboxError", err)
	}
	var worktree *WorktreeError
	if !errors.As(err, &worktree) {
		t.Fatalf("%v is not a WorktreeError", err)
	}
	if reason != "" && !strings.Contains(err.Error(), reason) {
		t.Fatalf("got %q, want it to mention %q", err, reason)
	}
}

func TestNamesTheRepositoryFromTheMainClonesRecordsNotFromTheWorktree(t *testing.T) { // git.test.ts "HardenedGit (the worktree is untrusted input to Git)"
	f := sandbox(t)
	if f.git.GitDir != f.adminDir {
		t.Errorf("the git dir is %s, not %s", f.git.GitDir, f.adminDir)
	}
	if !strings.HasPrefix(f.adminDir, filepath.Join(f.mainClone, ".git", "worktrees")) {
		t.Errorf("%s is not in the main clone's records", f.adminDir)
	}
	if f.git.WorkTree != f.path {
		t.Errorf("the work tree is %s", f.git.WorkTree)
	}
	if got := strings.TrimSpace(f.mustRun("rev-parse", "--abbrev-ref", "HEAD")); got != branch {
		t.Errorf("on %s", got)
	}
}

func TestSandboxAcceptsTheLinkSpellingGitWrites(t *testing.T) {
	root := t.TempDir()
	workdir := filepath.Join(root, "worktree")
	common := filepath.Join(root, "main", ".git")
	admin := filepath.Join(common, "worktrees", "test")
	dotGit := filepath.Join(workdir, ".git")
	write(t, dotGit, "gitdir: "+filepath.ToSlash(admin)+"\n")
	write(t, filepath.Join(admin, "gitdir"), filepath.ToSlash(dotGit)+"\n")
	write(t, filepath.Join(admin, "commondir"), "../..\n")
	if err := checkSandbox(workdir, dotGit, common, admin); err != nil {
		t.Fatal(err)
	}
	write(t, dotGit, "gitdir: "+filepath.ToSlash(common)+"\n")
	wantUntrusted(t, checkSandbox(workdir, dotGit, common, admin), "points to another repository")
}

func TestRefusesAGitFileThatPointsAnywhereElse(t *testing.T) { // git.test.ts "HardenedGit (the worktree is untrusted input to Git)"
	f := sandbox(t)
	gittest.Git(t, f.root, "init", "--quiet", "evil")
	write(t, f.dotGit, "gitdir: "+filepath.Join(f.root, "evil", ".git")+"\n")
	_, err := f.run("status")
	wantUntrusted(t, err, "points to another repository")
}

func TestRefusesAGitThatIsALinkOrAFolder(t *testing.T) { // git.test.ts "HardenedGit (the worktree is untrusted input to Git)"
	f := sandbox(t)
	copiedGitFile := filepath.Join(f.path, "gitfile")
	write(t, copiedGitFile, "gitdir: "+f.adminDir+"\n")
	if err := os.Remove(f.dotGit); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(copiedGitFile, f.dotGit); err != nil {
		t.Fatal(err)
	}
	_, err := f.run("status")
	wantUntrusted(t, err, "")
	if err := os.Remove(f.dotGit); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(f.dotGit, 0o700); err != nil {
		t.Fatal(err)
	}
	_, err = f.run("status")
	wantUntrusted(t, err, "")
}

func TestRefusesWhenGitsRecordInTheMainCopyWasChanged(t *testing.T) { // git.test.ts "HardenedGit (the worktree is untrusted input to Git)"
	f := sandbox(t)
	gittest.Git(t, f.root, "init", "--quiet", "evil")
	write(t, filepath.Join(f.adminDir, "commondir"), filepath.Join(f.root, "evil", ".git")+"\n")
	_, err := f.run("status")
	wantUntrusted(t, err, "")
}

func TestAcceptsTheRelativeFormGitWritesWithWorktreeUseRelativePaths(t *testing.T) { // git.test.ts "HardenedGit (the worktree is untrusted input to Git)"
	f := sandbox(t)
	relative, err := filepath.Rel(f.path, f.adminDir)
	if err != nil {
		t.Fatal(err)
	}
	write(t, f.dotGit, "gitdir: "+relative+"\n")
	if out, err := f.run("status", "--porcelain"); err != nil || out != "" {
		t.Fatalf("got %q, %v", out, err)
	}
}

func TestFindsNoRecordForAFolderGitDidNotMakeAWorktree(t *testing.T) { // git.test.ts "HardenedGit (the worktree is untrusted input to Git)"
	f := sandbox(t)
	fake := filepath.Join(f.root, "Diwan", ".diwan", "worktrees", "ajrly", "AJR-9-fake")
	write(t, filepath.Join(fake, ".git"), "gitdir: "+filepath.Join(f.mainClone, ".git")+"\n")
	_, err := ForSandbox(SandboxOptions{Workdir: fake, MainClone: f.mainClone, GitHome: f.gitHome})
	wantUntrusted(t, err, "no record of it")
}

func TestTurnsOffEveryFilterDriverTheRepositoryDefinesByAnyName(t *testing.T) { // git.test.ts "HardenedGit (the worktree is untrusted input to Git)"
	f := sandbox(t)
	for _, role := range []string{"clean", "smudge", "process"} {
		gittest.Git(t, f.mainClone, "config", "filter.we=ird."+role, f.payload)
	}
	gittest.Git(t, f.mainClone, "config", "diff.evil.textconv", f.payload)
	write(t, filepath.Join(f.path, ".gitattributes"), "* filter=we=ird diff=evil\n")
	write(t, filepath.Join(f.path, "refund.ts"), "export {};\n")
	f.mustRun("add", "--all")
	f.mustRun("diff", "--cached", "--no-ext-diff", "--no-textconv")
	if got := f.marker(); got != "" {
		t.Fatalf("Git ran the attacker's program: %s", got)
	}
	// Without the filter the content is stored as it is.
	if got := strings.TrimSpace(f.mustRun("cat-file", "-p", ":refund.ts")); got != "export {};" {
		t.Errorf("stored %q", got)
	}
	err := f.git.RefuseFiltered(t.Context(), []string{"refund.ts", ".gitattributes"})
	var filtered *FilterError
	if !errors.As(err, &filtered) || filtered.Path != "refund.ts" || filtered.Filter != "we=ird" || filtered.Others != 1 {
		t.Fatalf("got %v", err)
	}
}

func TestPassesChangesWithNoFilterAttribute(t *testing.T) { // git.test.ts "HardenedGit (the worktree is untrusted input to Git)"
	f := sandbox(t)
	write(t, filepath.Join(f.path, ".gitattributes"), "*.png binary\n")
	if err := f.git.RefuseFiltered(t.Context(), []string{"a.png", "b.ts"}); err != nil {
		t.Fatal(err)
	}
}

func TestNeverRunsCoreFsmonitorHooksOrThePagerWhereverTheyAreSet(t *testing.T) { // git.test.ts "HardenedGit (the worktree is untrusted input to Git)"
	f := sandbox(t)
	gittest.Git(t, f.mainClone, "config", "core.fsmonitor", f.payload)
	gittest.Git(t, f.mainClone, "config", "core.pager", f.payload)
	gittest.Git(t, f.mainClone, "config", "core.repositoryformatversion", "1")
	gittest.Git(t, f.mainClone, "config", "extensions.worktreeConfig", "true")
	write(t, filepath.Join(f.adminDir, "config.worktree"), "[core]\n\tfsmonitor = "+f.payload+"\n")
	for _, hook := range []string{"post-checkout", "post-index-change", "reference-transaction"} {
		gittest.WriteExecutable(t, filepath.Join(f.mainClone, ".git", "hooks", hook), "#!/bin/sh\nexec '"+f.payload+"'\n")
	}
	write(t, filepath.Join(f.path, "refund.ts"), "export {};\n")
	f.mustRun("status")
	f.mustRun("add", "--all")
	f.mustRun("log", "-1")
	if got := f.marker(); got != "" {
		t.Fatalf("Git ran the attacker's program: %s", got)
	}
}

func TestReadsTheSettingsOfTheRepositoryOutsideCommandScope(t *testing.T) { // git.test.ts "HardenedGit (the worktree is untrusted input to Git)"
	f := sandbox(t)
	gittest.Git(t, f.mainClone, "config", "diwan.example", "kept")
	settings, err := f.git.Settings(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Contains(settings, Setting{"diwan.example", "kept"}) {
		t.Errorf("the settings lack diwan.example: %v", settings)
	}
	if slices.ContainsFunc(settings, func(s Setting) bool { return s[0] == "core.fsmonitor" }) {
		t.Errorf("the settings hold the runner's own: %v", settings)
	}
}

func TestIgnoresARepositorysAttrTreeSoGitAndTheRunnerReadTheSameAttributes(t *testing.T) { // git.test.ts "attribute sources"
	f := sandbox(t)
	blob := gittest.GitInput(t, f.mainClone, "*.ts filter=fromtree\n", "hash-object", "-w", "--stdin")
	tree := gittest.GitInput(t, f.mainClone, "100644 blob "+blob+"\t.gitattributes\n", "mktree")
	gittest.Git(t, f.mainClone, "config", "attr.tree", tree)
	// Plain Git would take the attributes from that tree.
	if got := gittest.Git(t, f.mainClone, "check-attr", "filter", "a.ts"); got != "a.ts: filter: fromtree" {
		t.Fatalf("plain Git reads %q", got)
	}
	if got := strings.TrimSpace(f.mustRun("check-attr", "filter", "a.ts")); got != "a.ts: filter: unspecified" {
		t.Errorf("HardenedGit reads %q", got)
	}
}

func TestGivesGitTheTreeACallReadsItsAttributesFrom(t *testing.T) { // git.test.ts "attribute sources"
	f := sandbox(t)
	write(t, filepath.Join(f.mainClone, ".gitattributes"), "*.ts diff=fromhead\n")
	gittest.Git(t, f.mainClone, "add", ".gitattributes")
	gittest.Git(t, f.mainClone, "commit", "--quiet", "-m", "Attributes")
	head := gittest.Git(t, f.mainClone, "rev-parse", "HEAD")
	write(t, filepath.Join(f.path, ".gitattributes"), "*.ts diff=fromworktree\n")
	out, err := f.git.Run(t.Context(), []string{"check-attr", "diff", "a.ts"}, Call{AttributesFrom: head})
	if err != nil || strings.TrimSpace(out) != "a.ts: diff: fromhead" {
		t.Errorf("from the tree: %q, %v", out, err)
	}
	if got := strings.TrimSpace(f.mustRun("check-attr", "diff", "a.ts")); got != "a.ts: diff: fromworktree" {
		t.Errorf("from the work tree: %q", got)
	}
}

func envValue(env []string, key string) (string, bool) {
	for _, entry := range env {
		if name, value, _ := strings.Cut(entry, "="); name == key {
			return value, true
		}
	}
	return "", false
}

// partialClone is a main clone that is a partial clone (`--filter=blob:none`) of a local upstream.
func partialClone(t *testing.T) (main *HardenedGit, blob string, present func() bool) {
	t.Helper()
	skipOnWindows(t)
	root := repoRoot(t)
	upstream := filepath.Join(root, "upstream")
	if err := os.MkdirAll(upstream, 0o700); err != nil {
		t.Fatal(err)
	}
	gittest.Git(t, upstream, "init", "--quiet")
	gittest.Git(t, upstream, "config", "uploadpack.allowFilter", "true")
	write(t, filepath.Join(upstream, "refund.ts"), "export {};\n")
	gittest.Git(t, upstream, "add", "--all")
	gittest.Git(t, upstream, "commit", "--quiet", "-m", "Add refund")
	blob = gittest.Git(t, upstream, "rev-parse", "HEAD:refund.ts")
	gitHome := filepath.Join(root, "git-home")
	if err := os.MkdirAll(gitHome, 0o700); err != nil {
		t.Fatal(err)
	}
	mainClone := filepath.Join(root, "Diwan", "home", "ajrly")
	if err := os.MkdirAll(filepath.Dir(mainClone), 0o700); err != nil {
		t.Fatal(err)
	}
	gittest.Git(t, filepath.Dir(mainClone), "clone", "--quiet", "--no-checkout", "--filter=blob:none", "file://"+upstream, "ajrly")
	// The repository asks for the transport itself; the runner's environment still wins.
	gittest.Git(t, mainClone, "config", "protocol.file.allow", "always")
	main, err := ForMainClone(mainClone, gitHome, "missing")
	if err != nil {
		t.Fatal(err)
	}
	// Plain Git, told not to fetch, says whether the clone holds the blob.
	present = func() bool { return gittest.GitOK(t, mainClone, "--no-lazy-fetch", "cat-file", "-e", blob) }
	return main, blob, present
}

func TestGivesGitAnEnvironmentThatAllowsNoTransportAndNoLazyFetch(t *testing.T) { // git.test.ts "transports"
	env := Environment("/home/runner-git", []Setting{{"core.fsmonitor", "false"}})
	for key, want := range map[string]string{
		"GIT_ALLOW_PROTOCOL": "", "GIT_NO_LAZY_FETCH": "1", "GIT_CONFIG_COUNT": "1",
		"GIT_CONFIG_KEY_0": "core.fsmonitor", "GIT_CONFIG_VALUE_0": "false", "HOME": "/home/runner-git",
	} {
		if got, ok := envValue(env, key); !ok || got != want {
			t.Errorf("%s is %q (set: %v), want %q", key, got, ok, want)
		}
	}
	// Nothing of the runner's own environment: the names are the fixed ones, and no more.
	for _, entry := range env {
		if name, _, _ := strings.Cut(entry, "="); strings.HasPrefix(name, "RUNNER") || name == "USER" {
			t.Errorf("the runner's own %s was passed on", name)
		}
	}
}

func TestDoesntFetchAnObjectMissingFromAPartialClone(t *testing.T) { // git.test.ts "transports"
	main, blob, present := partialClone(t)
	if present() {
		t.Fatal("the partial clone holds the blob already")
	}
	result, err := main.Exec(t.Context(), []string{"cat-file", "-p", blob}, Call{})
	if err != nil {
		t.Fatal(err)
	}
	if result.Code == 0 {
		t.Error("Git read an object the clone does not hold")
	}
	if present() {
		t.Error("Git fetched the object")
	}
}

func TestRefusesEveryTransportEvenOneTheRepositoryAllows(t *testing.T) { // git.test.ts "transports"
	main, _, _ := partialClone(t)
	result, err := main.Exec(t.Context(), []string{"fetch", "--quiet", "origin"}, Call{})
	if err != nil {
		t.Fatal(err)
	}
	if result.Code == 0 || !strings.Contains(result.Stderr, "transport 'file' not allowed") {
		t.Errorf("got code %d: %s", result.Code, result.Stderr)
	}
}

// changeAtTheCall makes `change` (a shell snippet) happen once, right after the
// runner has read the settings and attributes for a call and before Git runs it: what a process
// writing at that moment would do.
func changeAtTheCall(t *testing.T, change string) {
	t.Helper()
	gittest.PathFirst(t, gittest.BeforeCall(t, "add", change))
}

func TestTurnsOffADriverItsAttributesNameBeforeAnySettingDefinesIt(t *testing.T) { // git.test.ts "settings or attributes that change during a call"
	f := sandbox(t)
	write(t, filepath.Join(f.path, ".gitattributes"), "*.ts filter=late\n")
	write(t, filepath.Join(f.path, "refund.ts"), "export {};\n")
	changeAtTheCall(t, "'"+gittest.Real(t)+"' -C '"+f.mainClone+"' config filter.late.clean '"+f.payload+"'")
	_, err := f.git.Run(t.Context(), []string{"add", "--all"}, Call{AllPaths: true})
	var changed *SettingsChangedError
	if !errors.As(err, &changed) {
		t.Fatalf("got %v", err)
	}
	if got := f.marker(); got != "" {
		t.Fatalf("Git ran the attacker's program: %s", got)
	}
}

func TestFailsWhenTheAttributesChangeDuringTheCall(t *testing.T) { // git.test.ts "settings or attributes that change during a call"
	f := sandbox(t)
	write(t, filepath.Join(f.path, "refund.ts"), "export {};\n")
	changeAtTheCall(t, "printf '*.ts filter=late\\n' > '"+filepath.Join(f.path, ".gitattributes")+"'")
	_, err := f.git.Run(t.Context(), []string{"add", "refund.ts"}, Call{Paths: []string{"refund.ts"}})
	var changed *SettingsChangedError
	if !errors.As(err, &changed) {
		t.Fatalf("got %v", err)
	}
}

func TestFailsWhenAPathAppearsDuringTheCall(t *testing.T) { // git.test.ts "settings or attributes that change during a call"
	f := sandbox(t)
	write(t, filepath.Join(f.path, "refund.ts"), "export {};\n")
	rules := filepath.Join(f.path, "rules")
	changeAtTheCall(t, "mkdir '"+rules+"' && printf '*.ts filter=late\\n' > '"+filepath.Join(rules, ".gitattributes")+"'")
	_, err := f.git.Run(t.Context(), []string{"add", "--all"}, Call{AllPaths: true})
	var changed *SettingsChangedError
	if !errors.As(err, &changed) {
		t.Fatalf("got %v", err)
	}
}

func TestTurnsOffDriversNamedLikeGitsOwnStatesAndBuiltInDriversToo(t *testing.T) { // git.test.ts "settings or attributes that change during a call"
	f := sandbox(t)
	write(t, filepath.Join(f.path, ".gitattributes"), "*.c diff=cpp merge=union filter\n*.h -diff merge=text\n")
	snap, err := f.git.snapshot(t.Context(), Call{Paths: []string{"a.c", "a.h"}}, nil, false)
	if err != nil {
		t.Fatal(err)
	}
	for _, key := range []string{
		"diff.cpp.textconv", "diff.cpp.command", "merge.union.driver", "merge.text.driver",
		"filter.set.clean", "diff.unset.textconv", "filter.unspecified.smudge",
	} {
		if !slices.Contains(snap.drivers, key) {
			t.Errorf("%s is not turned off: %v", key, snap.drivers)
		}
	}
}

func TestPassesWhenNothingChanges(t *testing.T) { // git.test.ts "settings or attributes that change during a call"
	f := sandbox(t)
	write(t, filepath.Join(f.path, "refund.ts"), "export {};\n")
	if out, err := f.git.Run(t.Context(), []string{"add", "--all"}, Call{AllPaths: true}); err != nil || out != "" {
		t.Fatalf("got %q, %v", out, err)
	}
}

func TestKeepsAPassingGitPerBinaryAsksAgainAfterARefusalOrWhenTheBinaryOrItsPathChanges(t *testing.T) { // git.test.ts "requireGitVersion"
	skipOnWindows(t)
	first := gittest.NewFake(t, "2.41.0")
	gittest.PathFirst(t, first.Dir)
	for range 2 {
		if got, err := RequireVersion(t.Context()); err != nil || got != "2.41.0" {
			t.Fatalf("got %q, %v", got, err)
		}
	}
	wantCalls(t, first, "--version")

	// Replaced in place by an older Git: checked again, and refused.
	first.Report("2.40.10")
	_, err := RequireVersion(t.Context())
	var refused *VersionError
	if !errors.As(err, &refused) || refused.Found != "2.40.10" {
		t.Fatalf("got %v", err)
	}
	if want := "Diwan needs Git 2.41 or later; this machine has 2.40.10. Update Git, then start the run again."; err.Error() != want {
		t.Errorf("got %q", err)
	}
	wantCalls(t, first, "--version", "--version")
	// A refusal is not kept: the next start asks again.
	if _, err := RequireVersion(t.Context()); !errors.As(err, &refused) {
		t.Fatalf("got %v", err)
	}
	wantCalls(t, first, "--version", "--version", "--version")

	// Another Git first on PATH: checked again.
	second := gittest.NewFake(t, "2.45.2")
	gittest.PathFirst(t, second.Dir)
	if got, err := RequireVersion(t.Context()); err != nil || got != "2.45.2" {
		t.Fatalf("got %q, %v", got, err)
	}
	wantCalls(t, second, "--version")
}

func TestNeverKeepsAPassForAShimThatRunsAnotherGitMacOSUsrBinGit(t *testing.T) { // git.test.ts "requireGitVersion"
	skipOnWindows(t)
	shim := gittest.NewFake(t, "2.41.0")
	gittest.PathFirst(t, shim.Dir)
	shims := map[string]bool{filepath.Join(shim.Dir, "git"): true}
	if got, err := requireVersion(t.Context(), shims); err != nil || got != "2.41.0" {
		t.Fatalf("got %q, %v", got, err)
	}
	// `xcode-select -s` to an Xcode with Apple Git 2.39: the shim file itself is unchanged.
	shim.ReportBehindShim("2.39.5")
	if _, err := requireVersion(t.Context(), shims); err == nil || !strings.Contains(err.Error(), "this machine has 2.39.5") {
		t.Fatalf("got %v", err)
	}
	wantCalls(t, shim, "--version", "--version")
}

func TestRefusesWhenNoGitIsOnPATH(t *testing.T) { // git.test.ts "requireGitVersion"
	skipOnWindows(t)
	t.Setenv("PATH", t.TempDir())
	_, err := RequireVersion(t.Context())
	want := "Diwan needs Git 2.41 or later and couldn’t find a working Git on this machine. Install Git, then start the run again."
	var refused *VersionError
	if !errors.As(err, &refused) || refused.Found != "" || err.Error() != want {
		t.Fatalf("got %v", err)
	}
}

func TestRefusesACallThatNeedsAttrSourceOnGit240WithoutRunningIt(t *testing.T) { // git.test.ts "requireGitVersion"
	skipOnWindows(t)
	f := sandbox(t)
	fake := gittest.NewFake(t, "2.40.9")
	gittest.PathFirst(t, fake.Dir)
	_, err := f.git.Run(t.Context(), []string{"reset", "--hard", "--quiet"}, Call{AllPaths: true, AttributesFrom: "HEAD"})
	var refused *VersionError
	if !errors.As(err, &refused) {
		t.Fatalf("got %v", err)
	}
	wantCalls(t, fake, "--version")
}

func wantCalls(t *testing.T, fake *gittest.Fake, want ...string) {
	t.Helper()
	if got := fake.Calls(); !slices.Equal(got, want) {
		t.Fatalf("Git was called with %q, want %q", got, want)
	}
}

func TestEveryErrorOfTheWorktreeIsAWorktreeError(t *testing.T) {
	for _, err := range []error{
		untrusted("/p", "why"), newFilterError("a", "lfs", 2), settingsChanged("/p"), NewUnfinishedSandboxError("/p"),
	} {
		var worktree *WorktreeError
		if !errors.As(err, &worktree) || worktree.Message != err.Error() {
			t.Errorf("%T is not a WorktreeError", err)
		}
	}
	if got := newFilterError("a.bin", "lfs", 2).Error(); !strings.Contains(got, "a.bin (and 2 more) uses the Git filter “lfs”") {
		t.Errorf("got %q", got)
	}
	var worktree *WorktreeError
	if errors.As(&VersionError{}, &worktree) {
		t.Error("a VersionError is not about one sandbox")
	}
}

func TestOwnerDefaultsAreReadAsValues(t *testing.T) {
	skipOnWindows(t)
	root := repoRoot(t)
	config := filepath.Join(root, "global")
	write(t, config, "[user]\n\tname = Layla\n\temail = layla@example.com\n[core]\n\texcludesFile = ~/ignore-all\n")
	t.Setenv("GIT_CONFIG_GLOBAL", config)
	t.Setenv("HOME", root)
	gitHome := filepath.Join(root, "git-home")
	if err := os.MkdirAll(gitHome, 0o700); err != nil {
		t.Fatal(err)
	}
	got := ReadOwnerDefaults(t.Context(), gitHome)
	want := OwnerDefaults{Name: "Layla", Email: "layla@example.com", ExcludesFile: filepath.Join(root, "ignore-all")}
	if got != want {
		t.Fatalf("got %+v, want %+v", got, want)
	}

	// With none set, the global ignore file is Git's own default place for it.
	t.Setenv("GIT_CONFIG_GLOBAL", filepath.Join(root, "absent"))
	t.Setenv("XDG_CONFIG_HOME", filepath.Join(root, "xdg"))
	got = ReadOwnerDefaults(t.Context(), gitHome)
	if got.Name != "" || got.Email != "" || got.ExcludesFile != filepath.Join(root, "xdg", "git", "ignore") {
		t.Fatalf("got %+v", got)
	}
}

func TestApplyArchivePatchOutsideRepository(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "note")
	write(t, path, "first\n")
	const patch = "--- a/note\n+++ b/note\n@@ -1 +1 @@\n-first\n+second\n"
	if err := ApplyArchivePatch(t.Context(), dir, patch); err != nil {
		t.Fatal(err)
	}
	if got := read(t, path); got != "second\n" {
		t.Fatalf("patched file = %q", got)
	}
}
