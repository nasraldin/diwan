package claudecode

import (
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"
	"unicode/utf8"
)

const runID = "0b5e5a52-0000-4000-8000-000000000000"

// folder is a new empty folder, with links resolved.
func folder(t *testing.T) string {
	t.Helper()
	path, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	return path
}

func write(t *testing.T, dir, name, text string) {
	t.Helper()
	path := filepath.Join(dir, name)
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(text), 0o600); err != nil {
		t.Fatal(err)
	}
}

func read(t *testing.T, path string) string {
	t.Helper()
	root, err := os.OpenRoot(filepath.Dir(path))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	text, err := root.ReadFile(filepath.Base(path))
	if err != nil {
		t.Fatal(err)
	}
	return string(text)
}

func instructions(t *testing.T, workdir string) Instructions {
	t.Helper()
	result, err := ProjectInstructions(workdir)
	if err != nil {
		t.Fatal(err)
	}
	return result
}

func mustContain(t *testing.T, text, want string) {
	t.Helper()
	if !strings.Contains(text, want) {
		t.Fatalf("%.200q does not contain %q", text, want)
	}
}

func mustNotContain(t *testing.T, text, unwanted string) {
	t.Helper()
	if strings.Contains(text, unwanted) {
		t.Fatalf("%.200q contains %q", text, unwanted)
	}
}

func mustEqual(t *testing.T, got, want []string) {
	t.Helper()
	if !slices.Equal(got, want) {
		t.Fatalf("got %q, want %q", got, want)
	}
}

func TestPrepareSessionUsesTheOwnersUserSettingsTheRunnersSettingsAndNoMCPServersFromOutsideTheWorktree(t *testing.T) {
	workdir := folder(t)
	session, err := PrepareSession(workdir, runID)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = session.Dispose() })
	mustEqual(t, session.Args, []string{
		"--setting-sources", "user",
		"--settings", filepath.Join(session.Folder, "settings.json"),
		"--strict-mcp-config",
		"--mcp-config", filepath.Join(session.Folder, "mcp.json"),
	})
	if strings.HasPrefix(session.Folder, workdir) {
		t.Fatalf("the session folder %s is inside the worktree %s", session.Folder, workdir)
	}
	info, err := os.Stat(session.Folder)
	if err != nil {
		t.Fatal(err)
	}
	if info.Mode().Perm() != 0o700 && !isWindows() {
		t.Fatalf("the session folder has mode %o, want 700", info.Mode().Perm())
	}
	if got := read(t, filepath.Join(session.Folder, "mcp.json")); strings.TrimSpace(got) != `{"mcpServers":{}}` {
		t.Fatalf("mcp.json is %q", got)
	}
	if len(session.Instructions) != 0 {
		t.Fatalf("instructions: %q", session.Instructions)
	}
	if err := session.Dispose(); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(session.Folder); !os.IsNotExist(err) {
		t.Fatalf("the session folder is still there: %v", err)
	}
}

func TestPrepareSessionPutsTheRepositorysCLAUDEmdIntoTheSystemPromptFromAFileOfItsOwn(t *testing.T) {
	workdir := folder(t)
	write(t, workdir, "CLAUDE.md", "Use British spelling.\n")
	session, err := PrepareSession(workdir, runID)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = session.Dispose() })
	at := slices.Index(session.Args, "--append-system-prompt-file")
	if at < 0 {
		t.Fatalf("no --append-system-prompt-file in %q", session.Args)
	}
	file := session.Args[at+1]
	if file != filepath.Join(session.Folder, "project-instructions.md") {
		t.Fatalf("the instructions file is %s", file)
	}
	mustContain(t, read(t, file), "## CLAUDE.md\n\nUse British spelling.")
	mustEqual(t, session.Instructions, []string{"CLAUDE.md"})
}

func TestProjectInstructionsReadsCLAUDEmdAndDotClaudeCLAUDEmdAndAGENTSmdOnlyWhenThereIsNeither(t *testing.T) {
	workdir := folder(t)
	write(t, workdir, "AGENTS.md", "Agents file.")
	mustEqual(t, instructions(t, workdir).Files, []string{"AGENTS.md"})
	write(t, workdir, ".claude/CLAUDE.md", "Inner.")
	write(t, workdir, "CLAUDE.md", "Outer.")
	both := instructions(t, workdir)
	mustEqual(t, both.Files, []string{"CLAUDE.md", ".claude/CLAUDE.md"})
	mustContain(t, both.Text, "Outer.")
	mustContain(t, both.Text, "Inner.")
	mustNotContain(t, both.Text, "Agents file.")
}

func TestProjectInstructionsReplacesAnImportLineWithTheImportedFileOneLevelDeep(t *testing.T) {
	workdir := folder(t)
	write(t, workdir, "AGENTS.md", "Shared rules.\n@NESTED.md\n")
	write(t, workdir, "NESTED.md", "Nested rules.")
	write(t, workdir, "CLAUDE.md", "# Rules\n@AGENTS.md\n@missing.md\n")
	result := instructions(t, workdir)
	mustEqual(t, result.Files, []string{"CLAUDE.md", "AGENTS.md"})
	mustContain(t, result.Text, "Shared rules.\n@NESTED.md")
	mustNotContain(t, result.Text, "Nested rules.")
	mustContain(t, result.Text, "@missing.md")
}

func TestProjectInstructionsNeverReadsAFileOutsideTheWorktreeThroughALinkOrAnImport(t *testing.T) {
	workdir, outside := folder(t), folder(t)
	write(t, outside, "secret.txt", "TOP SECRET")
	if err := os.Symlink(filepath.Join(outside, "secret.txt"), filepath.Join(workdir, "CLAUDE.md")); err != nil {
		t.Skipf("no links here: %v", err)
	}
	if got := instructions(t, workdir); got.Text != "" || len(got.Files) != 0 {
		t.Fatalf("got %+v, want nothing", got)
	}
	if err := os.Remove(filepath.Join(workdir, "CLAUDE.md")); err != nil {
		t.Fatal(err)
	}
	write(t, workdir, "CLAUDE.md", "@"+filepath.Join(outside, "secret.txt")+"\n@../"+filepath.Base(outside)+"/secret.txt\n")
	mustNotContain(t, instructions(t, workdir).Text, "TOP SECRET")
}

func TestProjectInstructionsFollowsALinkToAFileInsideTheWorktree(t *testing.T) {
	workdir := folder(t)
	write(t, workdir, "AGENTS.md", "Linked rules.")
	if err := os.Symlink("AGENTS.md", filepath.Join(workdir, "CLAUDE.md")); err != nil {
		t.Skipf("no links here: %v", err)
	}
	mustContain(t, instructions(t, workdir).Text, "Linked rules.")
}

func TestProjectInstructionsIgnoresAFolderCalledCLAUDEmd(t *testing.T) {
	workdir := folder(t)
	if err := os.MkdirAll(filepath.Join(workdir, "CLAUDE.md"), 0o700); err != nil {
		t.Fatal(err)
	}
	if got := instructions(t, workdir); got.Text != "" || len(got.Files) != 0 {
		t.Fatalf("got %+v, want nothing", got)
	}
}

func TestProjectInstructionsCapsTheInstructionsAtTheirLimit(t *testing.T) {
	workdir := folder(t)
	write(t, workdir, "CLAUDE.md", strings.Repeat("x", ProjectInstructionsMax*4))
	text := instructions(t, workdir).Text
	if len(text) > ProjectInstructionsMax {
		t.Fatalf("%d bytes, over the limit of %d", len(text), ProjectInstructionsMax)
	}
	mustContain(t, text, "Moca Studio left out the rest")
}

func TestProjectInstructionsReadsEachImportedFileOnceHoweverOftenItIsImported(t *testing.T) {
	workdir := folder(t)
	big := strings.Repeat("B", 100_000)
	write(t, workdir, "big.md", big)
	write(t, workdir, "CLAUDE.md", strings.Repeat("@big.md\n", 5_000))
	result := instructions(t, workdir)
	mustEqual(t, result.Files, []string{"CLAUDE.md", "big.md"})
	if count := strings.Count(result.Text, big); count != 1 {
		t.Fatalf("the file is in the text %d times", count)
	}
	if len(result.Text) > ProjectInstructionsMax {
		t.Fatalf("%d bytes, over the limit", len(result.Text))
	}
}

func TestProjectInstructionsFollowsAtMostAFixedNumberOfImports(t *testing.T) {
	workdir := folder(t)
	var names, imports []string
	for index := range ProjectImportsMax + 10 {
		name := "r" + string(rune('a'+index/26)) + string(rune('a'+index%26)) + ".md"
		names = append(names, name)
		imports = append(imports, "@"+name)
		write(t, workdir, name, "rule "+name)
	}
	write(t, workdir, "CLAUDE.md", strings.Join(imports, "\n"))
	result := instructions(t, workdir)
	if len(result.Files) != 1+ProjectImportsMax {
		t.Fatalf("%d files, want %d", len(result.Files), 1+ProjectImportsMax)
	}
	mustContain(t, result.Text, "@"+names[len(names)-1])
}

func TestProjectInstructionsNeverReadsMoreOfAHugeImportedFileThanTheBudgetLeft(t *testing.T) {
	workdir := folder(t)
	write(t, workdir, "huge.md", strings.Repeat("H", ProjectInstructionsMax*8))
	write(t, workdir, "CLAUDE.md", "Intro.\n@huge.md\n@other.md\n")
	write(t, workdir, "other.md", "Never reached.")
	result := instructions(t, workdir)
	mustEqual(t, result.Files, []string{"CLAUDE.md", "huge.md"})
	if len(result.Text) > ProjectInstructionsMax {
		t.Fatalf("%d bytes, over the limit", len(result.Text))
	}
	mustNotContain(t, result.Text, "Never reached.")
	mustContain(t, result.Text, "Moca Studio left out the rest")
}

func TestProjectInstructionsAFileLongerThanTheBudgetStillGivesItsBeginning(t *testing.T) {
	workdir := folder(t)
	write(t, workdir, "CLAUDE.md", "Rule 1: never push to main.\n"+strings.Repeat("filler ", ProjectInstructionsMax))
	result := instructions(t, workdir)
	mustEqual(t, result.Files, []string{"CLAUDE.md"})
	mustContain(t, result.Text, "Rule 1: never push to main.")
	mustContain(t, result.Text, "Moca Studio left out the rest")
}

func TestProjectInstructionsAnImportedFileLongerThanWhatIsLeftGivesItsBeginningToo(t *testing.T) {
	workdir := folder(t)
	write(t, workdir, "big.md", "Imported rule A.\n"+strings.Repeat("z", ProjectInstructionsMax))
	write(t, workdir, "CLAUDE.md", "Top rule.\n@big.md\n")
	text := instructions(t, workdir).Text
	mustContain(t, text, "Top rule.")
	mustContain(t, text, "Imported rule A.")
	if len(text) > ProjectInstructionsMax {
		t.Fatalf("%d bytes, over the limit", len(text))
	}
}

func TestProjectInstructionsCountsTheBudgetInUTF8BytesAndNeverSplitsACharacter(t *testing.T) {
	workdir := folder(t)
	write(t, workdir, "CLAUDE.md", strings.Repeat("قاعدة ", ProjectInstructionsMax))
	text := instructions(t, workdir).Text
	if len(text) > ProjectInstructionsMax {
		t.Fatalf("%d bytes, over the limit", len(text))
	}
	if !utf8.ValidString(text) || strings.ContainsRune(text, utf8.RuneError) {
		t.Fatal("the text has a split character")
	}
	mustContain(t, text, "قاعدة")
}

func TestProjectInstructionsOfAFolderThatIsGoneFails(t *testing.T) {
	if _, err := ProjectInstructions(filepath.Join(folder(t), "missing")); err == nil {
		t.Fatal("no error for a missing worktree")
	}
}

func isWindows() bool { return runtime.GOOS == "windows" }
