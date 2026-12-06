// Package git is the only way the runner runs Git (docs/14 §2): a sandbox is untrusted input to
// Git, because an agent can write anything in its working tree, including the `.git` file that
// says where the repository is.
//
// A HardenedGit names the repository explicitly (`--git-dir`, `--work-tree`, from the runner's own
// records, never from the sandbox's `.git` file), checks before and after every call that the
// repository on disk is still the one the runner made, runs Git with a fixed environment, locks
// the settings that run programs and turns off every driver the repository defines. Nothing else
// in the runner starts `git`; the Semgrep rule `project.node-runner-no-raw-git` enforces it.
package git

import (
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"slices"
	"strings"
	"time"

	"node/internal/runner/program"
)

// Setting is one Git setting for a single call, a name and a value.
type Setting [2]string

// Call says how one Git call differs from the usual.
type Call struct {
	// Timeout is how long Git may run; 60 s when zero.
	Timeout time.Duration
	// Input is written to Git's standard input.
	Input string
	// Settings are extra settings for this call only (command scope).
	Settings map[string]string
	// Paths are the paths whose attributes can pick a driver during this call, so their drivers
	// are turned off too. AllPaths means every path in the index and the work tree (or in
	// AttributesFrom). Leave both out for calls that read no file content.
	Paths    []string
	AllPaths bool
	// AttributesFrom reads attributes and paths from this tree (a checkout of it) instead of the
	// work tree: Git gets `--attr-source`, the runner's `check-attr` gets `--source`.
	AttributesFrom string
}

// Common settings restrict external programs and configuration for every Git call.
// Command-scope settings outrank every file Git reads (system, global, the repository,
// `config.worktree`, and anything included), so nothing in the sandbox or the repository can
// turn these back on (git-config(1), git 2.56).
var commonSettings = []Setting{
	{"core.fsmonitor", "false"},
	{"core.hooksPath", os.DevNull},
	{"core.pager", "cat"},
	{"core.editor", "false"},
	{"core.attributesFile", os.DevNull},
	{"diff.external", ""},
	{"commit.gpgSign", "false"},
	{"gc.auto", "0"},
	{"maintenance.auto", "false"},
	{"submodule.recurse", "false"},
	{"diff.ignoreSubmodules", "all"},
	{"status.submoduleSummary", "false"},
	{"protocol.allow", "never"},
	{"color.ui", "false"},
	{"worktree.useRelativePaths", "false"},
}

// Worktrees also disable the default attribute tree. Git 2.43 tries to resolve attr.tree
// even when empty, so passing it for a repository-free archive would abort Git.
var lockedSettings = append(slices.Clone(commonSettings), Setting{"attr.tree", ""})

// driverKey matches the settings that name a program for a driver, under any name the
// repository chooses (`filter.<driver>.clean`, `diff.<driver>.textconv`, …). Each one Git would
// read is set to empty for the call, which turns that driver off.
var driverKey = regexp.MustCompile(`(?s)^(?:filter\..+\.(?:clean|smudge|process)|diff\..+\.(?:textconv|command)|merge\..+\.driver)$`)

// driverRoles are the keys that name a program for a driver an attribute selects
// (gitattributes(5)).
var driverRoles = map[string][]string{
	"filter": {"clean", "smudge", "process"},
	"diff":   {"textconv", "command"},
	"merge":  {"driver"},
}

const (
	// defaultTimeout is how long a Git call may run.
	defaultTimeout = 60 * time.Second
	// listingBuffer is the output limit for listing every path of a large repository and their
	// attributes.
	listingBuffer = 256 << 20
)

// Environment is the only variables Git gets, never the runner's own environment. HOME points at
// a folder the runner owns, and global and system settings and attributes are not read at all.
func Environment(gitHome string, settings []Setting) []string {
	env := []string{
		"PATH=" + os.Getenv("PATH"),
		"HOME=" + gitHome,
		"XDG_CONFIG_HOME=" + gitHome,
		"LANG=C",
		"LC_ALL=C",
		"GIT_CONFIG_NOSYSTEM=1",
		"GIT_CONFIG_GLOBAL=" + os.DevNull,
		"GIT_ATTR_NOSYSTEM=1",
		"GIT_TERMINAL_PROMPT=0",
		// An empty list: no transport at all, whatever any setting says (git(1),
		// GIT_ALLOW_PROTOCOL).
		"GIT_ALLOW_PROTOCOL=",
		// Git 2.45 and later; older Git ignores it, and the empty GIT_ALLOW_PROTOCOL covers them.
		"GIT_NO_LAZY_FETCH=1",
		"GIT_NO_REPLACE_OBJECTS=1",
		fmt.Sprintf("GIT_CONFIG_COUNT=%d", len(settings)),
	}
	if root := os.Getenv("SystemRoot"); runtime.GOOS == "windows" && root != "" {
		env = append(env, "SystemRoot="+root)
	}
	for i, setting := range settings {
		env = append(env, fmt.Sprintf("GIT_CONFIG_KEY_%d=%s", i, setting[0]), fmt.Sprintf("GIT_CONFIG_VALUE_%d=%s", i, setting[1]))
	}
	return env
}

// parsedSetting is one setting as Git reads it: where it came from, its name (section and key
// lower-case) and its value.
type parsedSetting struct {
	scope, key string
	value      string
	hasValue   bool
}

// parseSettings reads `git config --list --show-scope -z`: NUL-terminated pieces that alternate
// between a setting's scope and the setting, which is its name, then `\n` and its value (a
// setting with no value has no `\n`).
func parseSettings(output string) []parsedSetting {
	pieces := strings.Split(output, "\x00")
	var settings []parsedSetting
	for i := 0; i+1 < len(pieces); i += 2 {
		key, value, hasValue := strings.Cut(pieces[i+1], "\n")
		settings = append(settings, parsedSetting{scope: pieces[i], key: key, value: value, hasValue: hasValue})
	}
	return settings
}

// lstatOrNil is the file's information without following a link, or nil when it is not there.
func lstatOrNil(path string) (fs.FileInfo, error) {
	info, err := os.Lstat(path)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil
	}
	return info, err
}

// readPlainFile is a small regular file (never a link), or "" and false.
func readPlainFile(path string) (string, bool) {
	info, err := os.Lstat(path)
	if err != nil || !info.Mode().IsRegular() || info.Size() > 4096 {
		return "", false
	}
	text, err := os.ReadFile(filepath.Clean(path))
	if err != nil {
		return "", false
	}
	return string(text), true
}

// isRealFolder reports whether info is a folder that is not a link.
func isRealFolder(info fs.FileInfo) bool {
	return info != nil && info.IsDir() && info.Mode()&fs.ModeSymlink == 0
}

// target is the repository one HardenedGit runs in.
type target struct {
	gitDir, workTree string
	// check fails unless the repository on disk is still the one the runner recorded.
	check func() error
	// settings are extra settings for every call on this target.
	settings []Setting
}

// HardenedGit runs Git in one repository, as the package comment says.
type HardenedGit struct {
	// GitDir and WorkTree are what every call names: the runner's own records.
	GitDir, WorkTree string
	target           target
	gitHome          string
}

func newHardened(t target, gitHome string) *HardenedGit {
	return &HardenedGit{GitDir: t.gitDir, WorkTree: t.workTree, target: t, gitHome: gitHome}
}

// ForMainClone is Git for a main clone: its `.git` must be a real folder. missing is the message
// when it is not.
func ForMainClone(mainClone, gitHome, missing string) (*HardenedGit, error) {
	dotGit := filepath.Join(mainClone, ".git")
	check := func() error {
		info, err := lstatOrNil(dotGit)
		if err != nil {
			return err
		}
		if !isRealFolder(info) {
			return &WorktreeError{Message: missing}
		}
		return nil
	}
	if err := check(); err != nil {
		return nil, err
	}
	return newHardened(target{gitDir: dotGit, workTree: mainClone, check: check}, gitHome), nil
}

// SandboxOptions say which sandbox ForSandbox is for.
type SandboxOptions struct {
	// Workdir is the sandbox, and MainClone the repository it was made from by `git worktree add`.
	Workdir, MainClone, GitHome string
	// ExcludesFile is the owner's global ignore file, read by the runner (Git does not read
	// global settings).
	ExcludesFile string
}

// ForSandbox is Git for a sandbox made by `git worktree add` from the main clone. Its admin
// folder (`<mainClone>/.git/worktrees/<name>`) is found from the main clone's own records, the
// one whose `gitdir` file points back at this sandbox.
func ForSandbox(o SandboxOptions) (*HardenedGit, error) {
	mainGit := filepath.Join(o.MainClone, ".git")
	info, err := lstatOrNil(mainGit)
	if err != nil {
		return nil, err
	}
	if !isRealFolder(info) {
		return nil, untrusted(o.Workdir, "the main copy’s .git folder is missing or is a link")
	}
	commonDir, err := filepath.EvalSymlinks(mainGit)
	if err != nil {
		return nil, err
	}
	dotGit := filepath.Join(o.Workdir, ".git")
	admin, err := findAdminDir(commonDir, o.Workdir, dotGit)
	if err != nil {
		return nil, err
	}
	check := func() error { return checkSandbox(o.Workdir, dotGit, commonDir, admin) }
	if err := check(); err != nil {
		return nil, err
	}
	var settings []Setting
	if o.ExcludesFile != "" {
		settings = append(settings, Setting{"core.excludesFile", o.ExcludesFile})
	}
	return newHardened(target{gitDir: admin, workTree: o.Workdir, check: check, settings: settings}, o.GitHome), nil
}

// resolveFrom is p as an absolute path, taken from base when it is relative.
func resolveFrom(base, p string) string {
	if filepath.IsAbs(p) {
		return filepath.Clean(p)
	}
	return filepath.Join(base, p)
}

// findAdminDir is the main clone's record of the sandbox: the one folder in `worktrees` whose
// `gitdir` file points back at the sandbox's `.git`.
func findAdminDir(commonDir, workdir, dotGit string) (string, error) {
	registry := filepath.Join(commonDir, "worktrees")
	entries, _ := os.ReadDir(registry) // no registry is no record
	var matches []string
	for _, entry := range entries {
		candidate := filepath.Join(registry, entry.Name())
		if back, ok := readPlainFile(filepath.Join(candidate, "gitdir")); ok && resolveFrom(candidate, strings.TrimSpace(back)) == dotGit {
			matches = append(matches, candidate)
		}
	}
	switch len(matches) {
	case 0:
		return "", untrusted(workdir, "the main copy has no record of it")
	case 1:
		return matches[0], nil
	}
	return "", untrusted(workdir, "the main copy has two records of it")
}

// checkSandbox fails unless the sandbox's link to the main clone is still the one the runner
// found.
func checkSandbox(workdir, dotGit, commonDir, admin string) error {
	for _, folder := range []string{commonDir, admin} {
		info, err := lstatOrNil(folder)
		if err != nil {
			return err
		}
		if !isRealFolder(info) {
			return untrusted(workdir, "Git’s record of it in the main copy was changed")
		}
	}
	link, ok := readPlainFile(dotGit)
	if !ok {
		return untrusted(workdir, "its .git file is missing, or was replaced by a folder or a link")
	}
	relative, _ := filepath.Rel(workdir, admin)
	// Git for Windows writes slash-separated paths even when filepath uses backslashes.
	const prefix = "gitdir: "
	if link != prefix+admin+"\n" && link != prefix+relative+"\n" &&
		link != prefix+filepath.ToSlash(admin)+"\n" && link != prefix+filepath.ToSlash(relative)+"\n" {
		return untrusted(workdir, "its .git file points to another repository")
	}
	back, backOK := readPlainFile(filepath.Join(admin, "gitdir"))
	common, commonOK := readPlainFile(filepath.Join(admin, "commondir"))
	if !backOK || resolveFrom(admin, strings.TrimSpace(back)) != dotGit ||
		!commonOK || resolveFrom(admin, strings.TrimSpace(common)) != commonDir {
		return untrusted(workdir, "Git’s record of it in the main copy was changed")
	}
	return nil
}

// Run runs Git and returns its output, or a *WorktreeError with Git's own message when it fails.
func (g *HardenedGit) Run(ctx context.Context, args []string, call Call) (string, error) {
	result, err := g.Exec(ctx, args, call)
	if err != nil {
		return "", err
	}
	if result.Code != 0 {
		return "", failedCall(args, result)
	}
	return result.Stdout, nil
}

func failedCall(args []string, result program.Result) *WorktreeError {
	command := ""
	if len(args) > 0 {
		command = args[0]
	}
	if result.TimedOut {
		return &WorktreeError{Message: fmt.Sprintf("git %s took too long and was stopped", command)}
	}
	return failure(command, result.Stderr, result.Stdout)
}

// Exec runs Git and returns its result whatever the exit code (`diff --quiet`, `cat-file`).
//
// Right before the call, every driver named in the settings Git reads or in the attributes of the
// call's paths is turned off for it. Right after, the settings and those attributes are read
// again: if they changed during the call, the error is a *SettingsChangedError.
func (g *HardenedGit) Exec(ctx context.Context, args []string, call Call) (program.Result, error) {
	// `--attr-source` needs Git 2.41: refuse plainly, before any Git runs, instead of failing
	// with Git's usage text.
	if call.AttributesFrom != "" {
		if _, err := RequireVersion(ctx); err != nil {
			return program.Result{}, err
		}
	}
	if err := g.target.check(); err != nil {
		return program.Result{}, err
	}
	before, err := g.snapshot(ctx, call, nil, false)
	if err != nil {
		return program.Result{}, err
	}
	settings := slices.Concat(lockedSettings, g.target.settings)
	for _, key := range before.drivers {
		settings = append(settings, Setting{key, ""})
	}
	for _, key := range slices.Sorted(maps.Keys(call.Settings)) {
		settings = append(settings, Setting{key, call.Settings[key]})
	}
	result, err := g.spawn(ctx, args, settings, call, 0)
	if err != nil {
		return result, err
	}
	if err := g.target.check(); err != nil {
		return result, err
	}
	after, err := g.snapshot(ctx, call, before.paths, true)
	if err != nil {
		return result, err
	}
	if after.fingerprint != before.fingerprint {
		return result, settingsChanged(g.WorkTree)
	}
	return result, nil
}

// Settings is every setting Git reads for this repository, includes followed, outside command
// scope: its name (section and key lower-case) and its value, empty when it has none.
func (g *HardenedGit) Settings(ctx context.Context) ([]Setting, error) {
	if err := g.target.check(); err != nil {
		return nil, err
	}
	all, err := g.read(ctx)
	if err != nil {
		return nil, err
	}
	var settings []Setting
	for _, s := range all {
		if s.scope != "command" {
			settings = append(settings, Setting{s.key, s.value})
		}
	}
	return settings, nil
}

// RefuseFiltered returns a *FilterError when any of paths has a `filter` attribute: Git would
// need that filter to store it correctly, and the runner never runs one.
func (g *HardenedGit) RefuseFiltered(ctx context.Context, paths []string) error {
	if len(paths) == 0 {
		return nil
	}
	output, err := g.Run(ctx, []string{"check-attr", "-z", "--stdin", "filter"}, Call{Input: strings.Join(paths, "\x00") + "\x00"})
	if err != nil {
		return err
	}
	type filtered struct{ path, filter string }
	var found []filtered
	fields := strings.Split(output, "\x00")
	for i := 0; i+2 < len(fields); i += 3 {
		if value := fields[i+2]; value != "unspecified" && value != "unset" {
			found = append(found, filtered{fields[i], value})
		}
	}
	if len(found) == 0 {
		return nil
	}
	return newFilterError(found[0].path, found[0].filter, len(found)-1)
}

type snapshot struct {
	// drivers are the keys to turn off for the call.
	drivers []string
	// fingerprint covers everything they came from.
	fingerprint string
	paths       []string
}

// snapshot is the driver keys to turn off for a call, and a fingerprint of everything they came
// from: the settings outside command scope, and the `filter`, `diff` and `merge` attributes of
// its paths. known is the paths of an earlier snapshot of the same call, taken before it ran.
func (g *HardenedGit) snapshot(ctx context.Context, call Call, known []string, haveKnown bool) (snapshot, error) {
	hash := sha256.New()
	drivers := map[string]bool{}
	if err := g.hashSettings(ctx, hash, drivers); err != nil {
		return snapshot{}, err
	}
	paths, err := g.paths(ctx, call)
	if err != nil {
		return snapshot{}, err
	}
	checked := paths
	if haveKnown {
		// A path that appeared during the call (a new .gitattributes, say) counts as a change.
		if slices.ContainsFunc(paths, func(p string) bool { return !slices.Contains(known, p) }) {
			_, _ = hash.Write([]byte("\x00new path\x00"))
		}
		checked = known
	}
	if len(checked) > 0 {
		if err := g.hashAttributes(ctx, call, checked, hash, drivers); err != nil {
			return snapshot{}, err
		}
	}
	return snapshot{drivers: slices.Sorted(maps.Keys(drivers)), fingerprint: fmt.Sprintf("%x", hash.Sum(nil)), paths: checked}, nil
}

// hashAttributes adds the `filter`, `diff` and `merge` attributes of paths to the fingerprint and
// their drivers to the set to turn off. One call over standard input, however many paths.
func (g *HardenedGit) hashAttributes(ctx context.Context, call Call, paths []string, hash io.Writer, drivers map[string]bool) error {
	args := []string{"check-attr"}
	if call.AttributesFrom != "" {
		args = append(args, "--source="+call.AttributesFrom)
	}
	args = append(args, "-z", "--stdin", "filter", "diff", "merge")
	output, err := g.internal(ctx, args, strings.Join(paths, "\x00")+"\x00")
	if err != nil {
		return err
	}
	_, _ = hash.Write([]byte(output))
	fields := strings.Split(output, "\x00")
	for i := 0; i+2 < len(fields); i += 3 {
		attribute, name := fields[i+1], fields[i+2]
		// Every value, with no exceptions: a configured driver named like a built-in state or
		// driver (`set`, `text`, `union`, …) takes priority over it, and turning off a key
		// nothing uses changes nothing.
		for _, role := range driverRoles[attribute] {
			drivers[attribute+"."+name+"."+role] = true
		}
	}
	return nil
}

func (g *HardenedGit) hashSettings(ctx context.Context, hash io.Writer, drivers map[string]bool) error {
	all, err := g.read(ctx)
	if err != nil {
		return err
	}
	for _, s := range all {
		if s.scope == "command" {
			continue
		}
		value := s.value
		if !s.hasValue {
			value = "\x01"
		}
		_, _ = hash.Write([]byte(s.scope + "\x00" + s.key + "\x00" + value + "\x00"))
		if driverKey.MatchString(s.key) {
			drivers[s.key] = true
		}
	}
	_, _ = hash.Write([]byte("\x00\x00"))
	return nil
}

// paths are the paths a call names; for AllPaths, every path in the index and work tree (or the
// tree).
func (g *HardenedGit) paths(ctx context.Context, call Call) ([]string, error) {
	if !call.AllPaths {
		return call.Paths, nil
	}
	args := []string{"ls-files", "-z", "--cached", "--others", "--exclude-standard"}
	if call.AttributesFrom != "" {
		args = []string{"ls-tree", "-r", "-z", "--name-only", "--full-tree", call.AttributesFrom}
	}
	output, err := g.internal(ctx, args, "")
	if err != nil {
		return nil, err
	}
	var paths []string
	seen := map[string]bool{}
	for path := range strings.SplitSeq(output, "\x00") {
		if path != "" && !seen[path] {
			seen[path] = true
			paths = append(paths, path)
		}
	}
	return paths, nil
}

// internal is a read-only Git call the runner makes for itself: no driver can run in it.
func (g *HardenedGit) internal(ctx context.Context, args []string, input string) (string, error) {
	result, err := g.spawn(ctx, args, slices.Concat(lockedSettings, g.target.settings), Call{Input: input}, listingBuffer)
	if err != nil {
		return "", err
	}
	if result.Code != 0 {
		return "", failedCall(args, result)
	}
	return result.Stdout, nil
}

func (g *HardenedGit) read(ctx context.Context) ([]parsedSetting, error) {
	result, err := g.spawn(ctx, []string{"config", "--list", "--show-scope", "--includes", "-z"},
		slices.Concat(lockedSettings, g.target.settings), Call{}, 0)
	if err != nil {
		return nil, err
	}
	if result.Code != 0 {
		return nil, failedCall([]string{"config"}, result)
	}
	return parseSettings(result.Stdout), nil
}

// spawn starts Git. maxOutput is the most each output stream may hold; the program package's
// default when zero.
func (g *HardenedGit) spawn(ctx context.Context, args []string, settings []Setting, call Call, maxOutput int) (program.Result, error) {
	full := []string{"--no-pager", "--git-dir=" + g.GitDir, "--work-tree=" + g.WorkTree}
	if call.AttributesFrom != "" {
		// The same attributes the runner read for this call (`check-attr --source`).
		full = append(full, "--attr-source="+call.AttributesFrom)
	}
	timeout := call.Timeout
	if timeout <= 0 {
		timeout = defaultTimeout
	}
	result := program.Run(ctx, "git", append(full, args...), program.Options{
		Dir: g.WorkTree, Timeout: timeout, Env: Environment(g.gitHome, settings), Input: call.Input, MaxOutput: maxOutput,
	})
	if result.Missing {
		return result, &WorktreeError{Message: "Git is not installed on this machine"}
	}
	return result, nil
}

// ApplyArchivePatch applies a build-time patch to a private, freshly extracted module.
// An archive has no repository or index. Pin Git's discovery ceiling and ignore inherited
// configuration just as the runner does for its worktrees.
func ApplyArchivePatch(ctx context.Context, dir, patch string) error {
	env := append(Environment(dir, commonSettings), "GIT_CEILING_DIRECTORIES="+filepath.Dir(dir))
	res := program.Run(ctx, "git", []string{"apply", "--no-index", "--unidiff-zero", "--whitespace=error", "-"}, program.Options{Dir: dir, Env: env, Input: patch})
	if res.Code != 0 {
		return fmt.Errorf("applying archive patch: %s", res.Stderr)
	}
	return nil
}
