package scan

import (
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"slices"
	"strings"
	"testing"
	"time"

	domainv1 "node/internal/gen/app/domain/v1"
)

// tool writes a stand-in command-line tool: a shell script that answers like the real one for the
// given arguments.
func tool(t *testing.T, bin, name string, cases map[string]answer) {
	t.Helper()
	var script strings.Builder
	script.WriteString("#!/bin/sh\ncase \"$*\" in\n")
	for args, a := range cases {
		script.WriteString("  \"" + args + "\") printf '%s\\n' '" + strings.ReplaceAll(a.out, "'", `'\''`) + "'; exit " + a.code + " ;;\n")
	}
	script.WriteString("  *) exit 2 ;;\nesac\n")
	if err := writeExecutable(filepath.Join(bin, name), script.String()); err != nil {
		t.Fatal(err)
	}
}

// writeExecutable writes a script only its owner may read, change or run.
func writeExecutable(path, text string) error {
	root, err := os.OpenRoot(filepath.Dir(path))
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	return root.WriteFile(filepath.Base(path), []byte(text), 0o700)
}

type answer struct{ out, code string }

func ok(out string) answer { return answer{out: out, code: "0"} }

func fails(out string) answer { return answer{out: out, code: "1"} }

func skipOnWindows(t *testing.T) {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("the stand-in tools are shell scripts")
	}
}

func str(s string) *string { return &s }

func byName(tools []*domainv1.RunnerTool) map[string]*domainv1.RunnerTool {
	m := map[string]*domainv1.RunnerTool{}
	for _, tool := range tools {
		m[tool.Name] = tool
	}
	return m
}

func wantTool(name, kind string, version *string, signedIn bool, status string) *domainv1.RunnerTool {
	return &domainv1.RunnerTool{Name: name, Kind: kind, Version: version, SignedIn: signedIn, Status: status}
}

func sameTool(a, b *domainv1.RunnerTool) bool {
	return a.Name == b.Name && a.Kind == b.Kind && a.SignedIn == b.SignedIn && a.Status == b.Status &&
		(a.Version == nil) == (b.Version == nil) && (a.Version == nil || *a.Version == *b.Version)
}

func describe(tool *domainv1.RunnerTool) string {
	version := "null"
	if tool.Version != nil {
		version = *tool.Version
	}
	return tool.Name + " " + tool.Kind + " " + version + " " + tool.Status
}

func TestReportsExactlyTheInstalledToolsTheirVersionsAndSignInState(t *testing.T) { // scan.test.ts, S14 C1 table
	skipOnWindows(t)
	bin, home := t.TempDir(), t.TempDir()
	tool(t, bin, "claude", map[string]answer{
		"--version":          ok("2.1.4 (Claude Code)"),
		"auth status --json": ok(`{"loggedIn": true, "email": "layla@example.com"}`),
	})
	tool(t, bin, "codex", map[string]answer{
		"--version":    ok("codex-cli 0.48.0"),
		"login status": fails("Not logged in"),
	})
	tool(t, bin, "opencode", map[string]answer{
		"--version": ok("opencode v2.2.6"),
		"auth list": ok("Anthropic         API key        stored"),
	})
	// Gemini CLI installed, signed in through the credentials file Google sign-in leaves.
	tool(t, bin, "gemini", map[string]answer{"--version": ok("0.12.0")})
	if err := os.MkdirAll(filepath.Join(home, ".gemini"), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(home, ".gemini", "oauth_creds.json"), []byte("{}"), 0o600); err != nil {
		t.Fatal(err)
	}
	tool(t, bin, "git", map[string]answer{"--version": ok("git version 2.47.1")})
	tool(t, bin, "gh", map[string]answer{"--version": ok("gh version 2.103.3 (2026-10-26)")})
	tool(t, bin, "python3", map[string]answer{"--version": ok("Python 3.15.2")})
	tool(t, bin, "swift", map[string]answer{"--version": ok("swift-driver version: 1.168.6 Apple Swift version 6.4.2 (swiftlang)")})

	got := Tools(t.Context(), Options{Env: []string{"PATH=" + bin}, Home: home, GOOS: "linux"})
	want := []*domainv1.RunnerTool{
		wantTool("claude-code", "agent", str("2.1.4"), true, "signed_in"),
		wantTool("codex", "agent", str("0.48.0"), false, "signed_out"),
		wantTool("opencode", "agent", str("2.2.6"), true, "signed_in"),
		wantTool("gemini-cli", "agent", str("0.12.0"), true, "signed_in"),
		wantTool("git", "git", str("2.47.1"), false, "ready"),
		wantTool("gh", "helper", str("2.103.3"), false, "ready"),
		wantTool("glab", "helper", nil, false, "missing"),
		wantTool("node", "runtime", nil, false, "missing"),
		wantTool("pnpm", "runtime", nil, false, "missing"),
		wantTool("python", "runtime", str("3.15.2"), false, "ready"),
		wantTool("dotnet", "runtime", nil, false, "missing"),
		wantTool("swift", "runtime", str("6.4.2"), false, "ready"),
	}
	if !slices.EqualFunc(got, want, sameTool) {
		t.Fatalf("got %s\nwant %s", describeAll(got), describeAll(want))
	}
}

func TestReportsGitAtTheCheckoutAttributeSourceBoundary(t *testing.T) { // scan.test.ts, 2.40.9 and 2.41.0
	skipOnWindows(t)
	for version, status := range map[string]string{"2.40.9": "outdated", "2.41.0": "ready"} {
		t.Run(version, func(t *testing.T) {
			bin := t.TempDir()
			tool(t, bin, "git", map[string]answer{"--version": ok("git version " + version)})
			git := byName(Tools(t.Context(), Options{Env: []string{"PATH=" + bin}, Home: bin, GOOS: "linux"}))["git"]
			if git.Version == nil || *git.Version != version || git.Status != status {
				t.Fatalf("got %s, want %s", describe(git), status)
			}
		})
	}
}

func TestMarksGitBefore241AsOutdatedAndACLIThatFailsOrHangsAsMissingOrSignedOut(t *testing.T) { // scan.test.ts
	skipOnWindows(t)
	bin, home := t.TempDir(), t.TempDir()
	tool(t, bin, "git", map[string]answer{"--version": ok("git version 2.39.5")})
	// Installed, but `--version` fails: not usable, so missing.
	tool(t, bin, "codex", map[string]answer{"--version": fails("boom")})
	// Signed-in probe hangs: counts as signed out once the timeout passes.
	script := "#!/bin/sh\nif [ \"$1\" = \"--version\" ]; then echo \"2.1.4\"; exit 0; fi\nsleep 30\n"
	if err := writeExecutable(filepath.Join(bin, "claude"), script); err != nil {
		t.Fatal(err)
	}
	tools := byName(Tools(t.Context(), Options{Env: []string{"PATH=" + bin}, Home: home, GOOS: "linux", Timeout: 2 * time.Second}))
	for name, want := range map[string]string{
		"git":         "git git 2.39.5 outdated",
		"codex":       "codex agent null missing",
		"claude-code": "claude-code agent 2.1.4 signed_out",
		"gemini-cli":  "gemini-cli agent null missing",
	} {
		if got := describe(tools[name]); got != want {
			t.Errorf("%s: got %q, want %q", name, got, want)
		}
	}
}

func TestDoesNotWaitForAProbeThatIgnoresSIGTERM(t *testing.T) { // scan.test.ts
	skipOnWindows(t)
	bin := t.TempDir()
	if err := writeExecutable(filepath.Join(bin, "git"), "#!/bin/sh\ntrap '' TERM\nsleep 30\n"); err != nil {
		t.Fatal(err)
	}
	started := time.Now()
	tools := Tools(t.Context(), Options{Env: []string{"PATH=" + bin}, Home: bin, GOOS: "linux", Timeout: 300 * time.Millisecond})
	if took := time.Since(started); took > 5*time.Second {
		t.Errorf("the scan took %s", took)
	}
	if git := byName(tools)["git"]; git.Status != "missing" {
		t.Errorf("got %s", describe(git))
	}
}

func TestMatchesTheToolsReallyInstalledOnThisMachine(t *testing.T) { // scan.test.ts, git and node
	tools := byName(Tools(t.Context(), Options{}))
	out, err := exec.CommandContext(t.Context(), "git", "--version").Output()
	if err != nil {
		t.Fatal(err)
	}
	want := regexp.MustCompile(`(\d+\.\d+(?:\.\d+)?)`).FindString(string(out))
	if git := tools["git"]; git.Version == nil || *git.Version != want || git.Status != "ready" {
		t.Errorf("git: got %s, want version %s ready", describe(git), want)
	}
	// The TypeScript runner needs Node; this program does not, so it is compared only when there is one.
	node := tools["node"]
	if _, err := exec.LookPath("node"); err == nil {
		out, err := exec.CommandContext(t.Context(), "node", "--version").Output()
		if err != nil {
			t.Fatal(err)
		}
		if node.Version == nil || "v"+*node.Version != strings.TrimSpace(string(out)) {
			t.Errorf("node: got %s, want %s", describe(node), out)
		}
	} else if node.Status != "missing" {
		t.Errorf("node is not installed but the scan says %s", describe(node))
	}
	if len(tools) != 12 {
		t.Errorf("got %d tools", len(tools))
	}
}

func describeAll(tools []*domainv1.RunnerTool) string {
	var lines []string
	for _, tool := range tools {
		lines = append(lines, describe(tool)+" signedIn="+map[bool]string{true: "yes", false: "no"}[tool.SignedIn])
	}
	return strings.Join(lines, "\n  ")
}

func TestAtLeast(t *testing.T) {
	for _, c := range []struct {
		version string
		want    bool
	}{{"2.41", true}, {"2.41.0", true}, {"2.40.9", false}, {"3", true}, {"2", false}, {"2.56.1", true}, {"x.y", false}} {
		if got := AtLeast(c.version, MinGitVersion); got != c.want {
			t.Errorf("AtLeast(%q): got %v", c.version, got)
		}
	}
}

func TestWhichFindsAnExecutableOnThePathInOrder(t *testing.T) {
	skipOnWindows(t)
	first, second := t.TempDir(), t.TempDir()
	if err := os.WriteFile(filepath.Join(first, "plain"), []byte("#!/bin/sh\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	for _, dir := range []string{first, second} {
		if err := writeExecutable(filepath.Join(dir, "tool"), "#!/bin/sh\n"); err != nil {
			t.Fatal(err)
		}
	}
	if err := writeExecutable(filepath.Join(second, "plain"), "#!/bin/sh\n"); err != nil {
		t.Fatal(err)
	}
	env := []string{"PATH=" + first + string(os.PathListSeparator) + "" + string(os.PathListSeparator) + second}
	if got := Which("tool", env, "linux"); got != filepath.Join(first, "tool") {
		t.Errorf("tool: got %q", got)
	}
	// A file without the execute bit is passed over.
	if got := Which("plain", env, "linux"); got != filepath.Join(second, "plain") {
		t.Errorf("plain: got %q", got)
	}
	if got := Which("absent", env, "linux"); got != "" {
		t.Errorf("absent: got %q", got)
	}
}
