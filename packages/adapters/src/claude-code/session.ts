import { lstat, mkdtemp, open, realpath, rm, writeFile } from "node:fs/promises";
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

/** Most `@path` imports followed in all; further import lines stay as they are. */
export const PROJECT_IMPORTS_MAX = 32;

/**
 * The repository's own instructions, which `--setting-sources user` keeps Claude Code from
 * loading: they are task content (docs/06 §4), not permissions. Like Claude Code's default
 * (code.claude.com/docs/en/memory): `CLAUDE.md` and `.claude/CLAUDE.md` at the worktree root,
 * or `AGENTS.md` when there is neither. A line that is only `@path` (an import) is replaced by
 * that file, one level deep (imports inside imported files are left as text), each file at most
 * once, at most {@link PROJECT_IMPORTS_MAX} imports. Only regular files inside the worktree
 * count, so a link can't pull in a file from elsewhere on the machine. Everything shares one
 * budget of {@link PROJECT_INSTRUCTIONS_MAX_CHARS}: no file is read past what is left of it, and
 * once it is spent the rest is left out with a note. Rules (`.claude/rules`) and nested
 * CLAUDE.md files are not loaded; the agent can still read them.
 */
export async function projectInstructions(
  workdir: string,
): Promise<{ text: string; files: string[] }> {
  const root = await realpath(workdir);
  const budget = new Budget(PROJECT_INSTRUCTIONS_MAX_CHARS);
  const files: string[] = [];
  const seen = new Set<string>();
  const read = async (name: string) => {
    const file = await readInside(root, name, budget.left);
    if (file === undefined || seen.has(file.real)) return undefined;
    seen.add(file.real);
    files.push(name);
    if (file.truncated) budget.exhaust();
    return file.text;
  };

  const tops: { name: string; text: string }[] = [];
  for (const name of ["CLAUDE.md", ".claude/CLAUDE.md"]) {
    const text = await read(name);
    if (text !== undefined) tops.push({ name, text: budget.take(text) });
  }
  if (tops.length === 0) {
    const text = await read("AGENTS.md");
    if (text !== undefined) tops.push({ name: "AGENTS.md", text: budget.take(text) });
  }
  if (tops.length === 0) return { text: "", files };

  let imports = 0;
  const sections: string[] = [];
  for (const { name, text } of tops) {
    const lines: string[] = [];
    for (const line of text.split("\n")) {
      const target = /^@(\S+)$/.exec(line.trim())?.[1];
      if (target === undefined || imports >= PROJECT_IMPORTS_MAX || budget.spent) {
        lines.push(line);
        continue;
      }
      imports += 1;
      const imported = await read(target);
      lines.push(imported === undefined ? line : budget.take(imported));
    }
    sections.push(`## ${name}\n\n${lines.join("\n").trim()}\n`);
  }
  let result = `# Project instructions\n\nThe repository's own instructions, loaded by Diwan from the files below.\n\n${sections.join("\n")}`;
  if (budget.spent) {
    result += `\n[Diwan left out the rest: the instructions are longer than ${String(PROJECT_INSTRUCTIONS_MAX_CHARS / 1024)} KiB. Read the files themselves for the rest.]\n`;
  }
  return { text: result, files };
}

/** What is left of the instructions' size budget. */
class Budget {
  left: number;
  spent = false;
  constructor(size: number) {
    this.left = size;
  }
  /** Takes as much of `text` as the budget allows. */
  take(text: string): string {
    if (text.length >= this.left) {
      const part = text.slice(0, this.left);
      this.exhaust();
      return part;
    }
    this.left -= text.length;
    return text;
  }
  exhaust(): void {
    this.left = 0;
    this.spent = true;
  }
}

/**
 * A regular file at `name` inside `root` (links allowed only to files inside it), read up to
 * `limit` bytes, or undefined. `real` is its resolved path, so a file is read only once.
 */
async function readInside(
  root: string,
  name: string,
  limit: number,
): Promise<{ text: string; real: string; truncated: boolean } | undefined> {
  if (isAbsolute(name) || limit <= 0) return undefined;
  try {
    const real = await realpath(join(root, name));
    const inside = relative(root, real);
    if (inside === "" || inside.startsWith("..") || isAbsolute(inside)) return undefined;
    const info = await lstat(real);
    if (!info.isFile()) return undefined;
    const handle = await open(real, "r");
    try {
      const buffer = Buffer.alloc(Math.min(info.size, limit));
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      return {
        text: buffer.subarray(0, bytesRead).toString("utf8"),
        real,
        truncated: info.size > limit,
      };
    } finally {
      await handle.close();
    }
  } catch {
    // Missing or unreadable: there is no such instruction file.
    return undefined;
  }
}
