// Package gittest holds what the runner's tests need to work with real Git repositories: Git with
// a fixed identity, so tests never depend on the developer's settings, and a Git that reports
// the version a test asks for. Only tests import it.
package gittest

import (
	"bytes"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

// realGit is the first `git` on PATH when this package loads, before any test puts a fake one
// first. Tests run this Git by path, so they use the same Git as the runner (CI's can differ from
// /usr/bin/git, which can be an older one, or a shim on macOS). Relative PATH entries are skipped:
// they depend on the working directory.
var realGit = find()

func find() string {
	for _, dir := range filepath.SplitList(os.Getenv("PATH")) {
		if !filepath.IsAbs(dir) {
			continue
		}
		if candidate, err := exec.LookPath(filepath.Join(dir, "git")); err == nil {
			return candidate
		}
	}
	return ""
}

// Real is the path of the real Git; the test fails when there is none.
func Real(t testing.TB) string {
	t.Helper()
	if realGit == "" {
		t.Fatal("no git on PATH: the runner tests need Git installed")
	}
	return realGit
}

// Git runs Git in dir with a fixed identity and none of the developer's settings, and returns
// what it printed, trimmed. It fails the test when Git does.
func Git(t testing.TB, dir string, args ...string) string {
	t.Helper()
	return GitInput(t, dir, "", args...)
}

// GitInput is Git with input on its standard input.
func GitInput(t testing.TB, dir, input string, args ...string) string {
	t.Helper()
	full := append([]string{"-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "init.defaultBranch=main"}, args...)
	cmd := command(t, Real(t), dir, full)
	cmd.Stdin = strings.NewReader(input)
	var stdout, stderr bytes.Buffer
	cmd.Stdout, cmd.Stderr = &stdout, &stderr
	if err := cmd.Run(); err != nil {
		t.Fatalf("git %s: %v\n%s", strings.Join(args, " "), err, stderr.String())
	}
	return strings.TrimSpace(stdout.String())
}

// GitOK is whether Git run as Git does succeeds, for the tests that ask a yes or no question of a
// repository.
func GitOK(t testing.TB, dir string, args ...string) bool {
	t.Helper()
	return command(t, Real(t), dir, args).Run() == nil
}

// command is Git (the program at git) in dir, without the developer's global and system settings.
func command(t testing.TB, git, dir string, args []string) *exec.Cmd {
	t.Helper()
	// The test names the program; its arguments are added after.
	cmd := exec.CommandContext(t.Context(), git)
	cmd.Args = append(cmd.Args, args...)
	cmd.Dir = dir
	cmd.Env = append(os.Environ(), "GIT_CONFIG_GLOBAL="+os.DevNull, "GIT_CONFIG_NOSYSTEM=1")
	return cmd
}

// WriteExecutable writes a script only its owner may read, change or run.
func WriteExecutable(t testing.TB, path, text string) {
	t.Helper()
	root, err := os.OpenRoot(filepath.Dir(path))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	if err := root.WriteFile(filepath.Base(path), []byte(text), 0o700); err != nil {
		t.Fatal(err)
	}
}

// PathFirst puts dir first on this process's PATH until the test ends. A test that does it cannot
// run in parallel.
func PathFirst(t testing.TB, dir string) {
	t.Helper()
	t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
}

// Fake is a `git` that reports a version for `git --version` and passes every other call to the
// real Git, logging each call's arguments. Only for tests of the runner's Git version check. It
// is a shell script, so tests that use it skip on Windows.
type Fake struct {
	// Dir holds the fake `git`; put it first on PATH with PathFirst.
	Dir string

	t       testing.TB
	log     string
	script  string
	version string
}

// NewFake makes a fake Git reporting version.
func NewFake(t testing.TB, version string) *Fake {
	t.Helper()
	dir := t.TempDir()
	f := &Fake{Dir: dir, t: t, log: filepath.Join(dir, "calls.log"), script: filepath.Join(dir, "git"), version: filepath.Join(dir, "version")}
	f.Report(version)
	return f
}

// Report rewrites the fake so `git --version` reports version from now on (the file changes).
func (f *Fake) Report(version string) {
	f.t.Helper()
	f.ReportBehindShim(version)
	f.writeScript("# reports " + version + "\n")
}

// ReportBehindShim makes `git --version` report version without changing the fake itself, like a
// shim that runs another Git (macOS's /usr/bin/git after `xcode-select -s`).
func (f *Fake) ReportBehindShim(version string) {
	f.t.Helper()
	if err := os.WriteFile(f.version, []byte(version+"\n"), 0o600); err != nil {
		f.t.Fatal(err)
	}
}

func (f *Fake) writeScript(comment string) {
	f.t.Helper()
	WriteExecutable(f.t, f.script, strings.Join([]string{
		"#!/bin/sh",
		strings.TrimSuffix(comment, "\n"),
		`echo "$*" >> '` + f.log + `'`,
		`if [ "$1" = "--version" ]; then echo "git version $(cat '` + f.version + `')"; exit 0; fi`,
		`exec '` + Real(f.t) + `' "$@"`,
		"",
	}, "\n"))
}

// Calls is every call's arguments, one entry per call, in order.
func (f *Fake) Calls() []string {
	f.t.Helper()
	text, err := os.ReadFile(f.log)
	if err != nil {
		return nil
	}
	var calls []string
	for line := range strings.SplitSeq(string(text), "\n") {
		if line != "" {
			calls = append(calls, line)
		}
	}
	return calls
}

// BeforeCall makes a `git` that runs `change` (a shell snippet) once, right before the first
// call whose arguments include command, then passes every call to the real Git. It is what a
// process writing at that moment would do, which no test can otherwise time exactly.
func BeforeCall(t testing.TB, command, change string) (dir string) {
	t.Helper()
	dir = t.TempDir()
	done := filepath.Join(dir, "done")
	WriteExecutable(t, filepath.Join(dir, "git"), strings.Join([]string{
		"#!/bin/sh",
		`for arg in "$@"; do`,
		`  if [ "$arg" = '` + command + `' ] && [ ! -e '` + done + `' ]; then`,
		`    : > '` + done + `'`,
		`    ` + change,
		`  fi`,
		`done`,
		`exec '` + Real(t) + `' "$@"`,
		"",
	}, "\n"))
	return dir
}
