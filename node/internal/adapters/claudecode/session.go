package claudecode

import (
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
	"unicode"
	"unicode/utf8"
)

// ProjectInstructionsMax is the largest project instructions file for one run's system prompt, in
// UTF-8 bytes (256 KiB), headings and notes included. Past it the rest is left out with a note,
// so a huge file can't crowd out the task.
const ProjectInstructionsMax = 256 * 1024

// frameReserve is the bytes kept back from the budget for the heading, the section headings and
// the note.
const frameReserve = 4 * 1024

// ProjectImportsMax is the most `@path` imports followed in all; further import lines stay as
// they are.
const ProjectImportsMax = 32

// Session is what Claude Code is configured from, for one run. Only the owner's own user settings
// (`--setting-sources user`) and files the runner writes here, in a private folder outside the
// worktree. Nothing in the repository can add hooks, permission rules, MCP servers, skills or
// plugins to the run (P4: an agent can never raise its own permissions; docs/14 §2), because
// repository content is something the agent itself, or whoever wrote the repository, controls.
type Session struct {
	// Folder is the private folder (mode 0700); removed when the run ends.
	Folder string
	// Args are extra arguments for `claude`.
	Args []string
	// Instructions says which repository instruction files went into the system prompt
	// (relative paths).
	Instructions []string
}

// Dispose removes the session's folder.
func (s *Session) Dispose() error { return os.RemoveAll(s.Folder) }

// The runner's own settings for the run (`--settings`). They take precedence over the owner's
// user settings. Empty for now: runner-side enforcement hooks (DIW-402) go here.
const runnerSettings = "{}\n"

// `--strict-mcp-config` with no servers: no MCP server from anywhere else connects.
const mcpConfig = `{"mcpServers":{}}` + "\n"

// PrepareSession writes the files of one run's session.
func PrepareSession(workdir, runID string) (*Session, error) {
	folder, err := os.MkdirTemp("", "app-claude-"+runID[:min(8, len(runID))]+"-")
	if err != nil {
		return nil, err
	}
	session, err := writeSession(folder, workdir)
	if err != nil {
		_ = os.RemoveAll(folder)
		return nil, err
	}
	return session, nil
}

func writeSession(folder, workdir string) (*Session, error) {
	settings := filepath.Join(folder, "settings.json")
	mcp := filepath.Join(folder, "mcp.json")
	if err := os.WriteFile(settings, []byte(runnerSettings), 0o600); err != nil {
		return nil, err
	}
	if err := os.WriteFile(mcp, []byte(mcpConfig), 0o600); err != nil {
		return nil, err
	}
	args := []string{
		// The owner's user settings only: never the repository's .claude/settings.json,
		// settings.local.json, .mcp.json, CLAUDE.md, rules, skills, commands or subagents.
		"--setting-sources", "user",
		"--settings", settings,
		"--strict-mcp-config",
		"--mcp-config", mcp,
	}
	project, err := ProjectInstructions(workdir)
	if err != nil {
		return nil, err
	}
	if project.Text != "" {
		path := filepath.Join(folder, "project-instructions.md")
		if err := os.WriteFile(path, []byte(project.Text), 0o600); err != nil {
			return nil, err
		}
		args = append(args, "--append-system-prompt-file", path)
	}
	return &Session{Folder: folder, Args: args, Instructions: project.Files}, nil
}

// Instructions are the repository's own instructions, as one text, and the files they came from.
type Instructions struct {
	Text  string
	Files []string
}

// ProjectInstructions reads the repository's own instructions, which `--setting-sources user`
// keeps Claude Code from loading: they are task content (docs/06 §4), not permissions. Like Claude
// Code's default (code.claude.com/docs/en/memory): CLAUDE.md and .claude/CLAUDE.md at the
// worktree root, or AGENTS.md when there is neither. A line that is only `@path` (an import) is
// replaced by that file, one level deep (imports inside imported files are left as text), each
// file at most once (checked before it is opened), at most ProjectImportsMax imports. Only
// regular files inside the worktree count, so a link can't pull in a file from elsewhere on the
// machine. Everything shares one budget of ProjectInstructionsMax: no file is read past what is
// left of it, a file that doesn't fit gives what does (its beginning), and once the budget is
// spent the rest is left out with a note. Rules (.claude/rules) and nested CLAUDE.md files are
// not loaded; the agent can still read them.
func ProjectInstructions(workdir string) (Instructions, error) {
	rootPath, err := filepath.EvalSymlinks(workdir)
	if err != nil {
		return Instructions{}, err
	}
	root, err := os.OpenRoot(rootPath)
	if err != nil {
		return Instructions{}, err
	}
	defer func() { _ = root.Close() }()
	r := &reader{root: root, path: rootPath, budget: budget{left: ProjectInstructionsMax - frameReserve}, seen: map[string]bool{}}

	var tops []section
	for _, name := range []string{"CLAUDE.md", ".claude/CLAUDE.md"} {
		if text, ok := r.read(name); ok {
			tops = append(tops, section{name, text})
		}
	}
	if len(tops) == 0 {
		if text, ok := r.read("AGENTS.md"); ok {
			tops = append(tops, section{"AGENTS.md", text})
		}
	}
	if len(tops) == 0 {
		return Instructions{Files: r.files}, nil
	}
	var sections []string
	for _, top := range tops {
		sections = append(sections, "## "+top.name+"\n\n"+strings.TrimSpace(r.withImports(top.text))+"\n")
	}
	text := "# Project instructions\n\nThe repository's own instructions, loaded by Moca Studio from the files below.\n\n" + strings.Join(sections, "\n")
	if r.budget.spent {
		text += "\n[Moca Studio left out the rest: the instructions are longer than 256 KiB. Read the files themselves for the rest.]\n"
	}
	return Instructions{Text: text, Files: r.files}, nil
}

type section struct{ name, text string }

// reader reads instruction files within one budget.
type reader struct {
	root    *os.Root
	path    string
	budget  budget
	seen    map[string]bool
	files   []string
	imports int
}

// read is the file's text within the budget (spending it), or false: missing, outside, seen.
func (r *reader) read(name string) (string, bool) {
	inside, ok := resolveInside(r.path, name)
	if !ok || r.seen[inside] {
		return "", false
	}
	r.seen[inside] = true
	if r.budget.spent {
		return "", false
	}
	text, whole, ok := readPrefix(r.root, inside, r.budget.left)
	if !ok {
		return "", false
	}
	r.files = append(r.files, name)
	return r.budget.take(text, whole), true
}

// withImports is text with each line that is only `@path` replaced by that file.
func (r *reader) withImports(text string) string {
	lines := strings.Split(text, "\n")
	for i, line := range lines {
		target := importTarget(line)
		if target == "" || r.imports >= ProjectImportsMax || r.budget.spent {
			continue
		}
		r.imports++
		if imported, ok := r.read(target); ok {
			lines[i] = imported
		}
	}
	return strings.Join(lines, "\n")
}

// importTarget is the path of a line that is only `@path`, or "".
func importTarget(line string) string {
	target, found := strings.CutPrefix(strings.TrimSpace(line), "@")
	if !found || target == "" || strings.IndexFunc(target, unicode.IsSpace) >= 0 {
		return ""
	}
	return target
}

// budget is what is left of the instructions' budget, in UTF-8 bytes.
type budget struct {
	left  int
	spent bool
}

// take takes as much of text as fits and returns it. whole is false when the file was longer than
// what was read: then the budget is spent after this file.
func (b *budget) take(text string, whole bool) string {
	if len(text) <= b.left && whole {
		b.left -= len(text)
		return text
	}
	// Cut on a character boundary: a split character is dropped, and so is a replacement
	// character the cut left at the end.
	part := text[:min(b.left, len(text))]
	for !utf8.ValidString(part) {
		part = part[:len(part)-1]
	}
	part = strings.TrimRight(part, "\uFFFD")
	b.left, b.spent = 0, true
	return part
}

// resolveInside is the real path of name, relative to root, when it is a regular file inside root
// (links included).
func resolveInside(root, name string) (string, bool) {
	if filepath.IsAbs(name) {
		return "", false
	}
	resolved, err := filepath.EvalSymlinks(filepath.Join(root, name))
	if err != nil {
		// Missing or unreadable: there is no such instruction file.
		return "", false
	}
	inside, err := filepath.Rel(root, resolved)
	if err != nil || inside == "." || inside == ".." || strings.HasPrefix(inside, ".."+string(filepath.Separator)) || filepath.IsAbs(inside) {
		return "", false
	}
	info, err := os.Lstat(resolved)
	if err != nil || !info.Mode().IsRegular() {
		return "", false
	}
	return inside, true
}

// readPrefix is the first limit bytes of a file inside root, and whether that was all of it. It
// is false when the file is gone or unreadable.
func readPrefix(root *os.Root, name string, limit int) (text string, whole, ok bool) {
	f, err := root.Open(name)
	if err != nil {
		return "", false, false
	}
	defer func() { _ = f.Close() }()
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() {
		return "", false, false
	}
	buf := make([]byte, min(info.Size(), int64(limit)))
	n, err := io.ReadFull(f, buf)
	if err != nil && !errors.Is(err, io.ErrUnexpectedEOF) {
		// A file that shrank since it was measured still gives what it has.
		return "", false, false
	}
	return strings.ToValidUTF8(string(buf[:n]), "\uFFFD"), info.Size() <= int64(limit), true
}
