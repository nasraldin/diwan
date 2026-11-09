import { lstat, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";

/**
 * Most project instructions put into one run's system prompt (256 KiB). Past it the rest is
 * left out with a note, so a huge file can't crowd out the task.
 */
export const PROJECT_INSTRUCTIONS_MAX_CHARS = 256 * 1024;

/**
 * What Claude Code is configured from, for one run. Only the owner's own user settings
 * (`--setting-sources user`) and files Diwan writes here, in a private folder outside the
 * worktree. Nothing in the repository can add hooks, permission rules, MCP servers, skills or
 * plugins to the run (P4: an agent can never raise its own permissions; docs/14 §2), because
 * repository content is something the agent itself, or whoever wrote the repository, controls.
 */
export interface ClaudeSession {
  /** The private folder (mode 0700); removed when the run ends. */
  folder: string;
  /** Extra arguments for `claude`. */
  args: string[];
  /** Which repository instruction files went into the system prompt (relative paths). */
  instructions: string[];
  dispose(): Promise<void>;
}

/**
 * Diwan's own settings for the run (`--settings`). They take precedence over the owner's user
 * settings. Empty for now: runner-side enforcement hooks (DIW-402) go here.
 */
const DIWAN_SETTINGS = {};

/** `--strict-mcp-config` with no servers: no MCP server from anywhere else connects. */
const MCP_CONFIG = { mcpServers: {} };

export async function prepareSession(workdir: string, runId: string): Promise<ClaudeSession> {
  const folder = await mkdtemp(join(tmpdir(), `diwan-claude-${runId.slice(0, 8)}-`));
  try {
    const settings = join(folder, "settings.json");
    const mcp = join(folder, "mcp.json");
    await writeFile(settings, `${JSON.stringify(DIWAN_SETTINGS)}\n`, { mode: 0o600 });
    await writeFile(mcp, `${JSON.stringify(MCP_CONFIG)}\n`, { mode: 0o600 });
    const args = [
      // The owner's user settings only: never the repository's .claude/settings.json,
      // settings.local.json, .mcp.json, CLAUDE.md, rules, skills, commands or subagents.
      "--setting-sources",
      "user",
      "--settings",
      settings,
      "--strict-mcp-config",
      "--mcp-config",
      mcp,
    ];
    const project = await projectInstructions(workdir);
    if (project.text !== "") {
      const path = join(folder, "project-instructions.md");
      await writeFile(path, project.text, { mode: 0o600 });
      args.push("--append-system-prompt-file", path);
    }
    return {
      folder,
      args,
      instructions: project.files,
      dispose: () => rm(folder, { recursive: true, force: true }),
    };
  } catch (error) {
    await rm(folder, { recursive: true, force: true });
    throw error;
  }
}

/**
 * The repository's own instructions, which `--setting-sources user` keeps Claude Code from
 * loading: they are task content (docs/06 §4), not permissions. Like Claude Code's default
 * (code.claude.com/docs/en/memory): `CLAUDE.md` and `.claude/CLAUDE.md` at the worktree root,
 * or `AGENTS.md` when there is neither. A line that is only `@path` (an import) is replaced by
 * that file, one level deep. Only regular files inside the worktree count, so a link can't pull
 * in a file from elsewhere on the machine. Rules (`.claude/rules`) and nested CLAUDE.md files are
 * not loaded; the agent can still read them.
 */
export async function projectInstructions(
  workdir: string,
): Promise<{ text: string; files: string[] }> {
  const root = await realpath(workdir);
  const files: string[] = [];
  const sections: string[] = [];
  const chosen: { name: string; text: string }[] = [];
  for (const name of ["CLAUDE.md", ".claude/CLAUDE.md"]) {
    const text = await readInside(root, name);
    if (text !== undefined) chosen.push({ name, text });
  }
  if (chosen.length === 0) {
    const agents = await readInside(root, "AGENTS.md");
    if (agents !== undefined) chosen.push({ name: "AGENTS.md", text: agents });
  }
  for (const { name, text } of chosen) {
    files.push(name);
    const lines: string[] = [];
    for (const line of text.split("\n")) {
      const match = /^@(\S+)\s*$/.exec(line.trim());
      const imported = match?.[1] === undefined ? undefined : await readInside(root, match[1]);
      if (imported !== undefined && match?.[1] !== undefined) {
        files.push(match[1]);
        lines.push(imported);
      } else {
        lines.push(line);
      }
    }
    sections.push(`## ${name}\n\n${lines.join("\n").trim()}\n`);
  }
  if (sections.length === 0) return { text: "", files };
  let text = `# Project instructions\n\nThe repository's own instructions, loaded by Diwan from the files below.\n\n${sections.join("\n")}`;
  if (text.length > PROJECT_INSTRUCTIONS_MAX_CHARS) {
    text = `${text.slice(0, PROJECT_INSTRUCTIONS_MAX_CHARS)}\n\n[Diwan left out the rest: the instructions are longer than ${String(PROJECT_INSTRUCTIONS_MAX_CHARS / 1024)} KiB. Read the files themselves for the rest.]\n`;
  }
  return { text, files };
}

/** A regular file at `name` inside `root` (links allowed only to files inside it), or undefined. */
async function readInside(root: string, name: string): Promise<string | undefined> {
  if (isAbsolute(name)) return undefined;
  const path = join(root, name);
  try {
    const target = await realpath(path);
    const inside = relative(root, target);
    if (inside === "" || inside.startsWith("..") || isAbsolute(inside)) return undefined;
    const info = await lstat(target);
    if (!info.isFile() || info.size > PROJECT_INSTRUCTIONS_MAX_CHARS) return undefined;
    return await readFile(target, "utf8");
  } catch {
    // Missing or unreadable: there is no such instruction file.
    return undefined;
  }
}
