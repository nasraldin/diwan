import { lstat, mkdtemp, open, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";

/**
 * Largest project instructions file for one run's system prompt, in UTF-8 bytes (256 KiB),
 * headings and notes included. Past it the rest is left out with a note, so a huge file can't
 * crowd out the task.
 */
export const PROJECT_INSTRUCTIONS_MAX_BYTES = 256 * 1024;

/** Bytes kept back from the budget for the heading, the section headings and the note. */
const FRAME_RESERVE_BYTES = 4 * 1024;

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
 * once (checked before it is opened), at most {@link PROJECT_IMPORTS_MAX} imports. Only regular
 * files inside the worktree count, so a link can't pull in a file from elsewhere on the
 * machine. Everything shares one budget of {@link PROJECT_INSTRUCTIONS_MAX_BYTES}: no file is
 * read past what is left of it, a file that doesn't fit gives what does (its beginning), and
 * once the budget is spent the rest is left out with a note. Rules (`.claude/rules`) and nested
 * CLAUDE.md files are not loaded; the agent can still read them.
 */
export async function projectInstructions(
  workdir: string,
): Promise<{ text: string; files: string[] }> {
  const root = await realpath(workdir);
  const budget = new Budget(PROJECT_INSTRUCTIONS_MAX_BYTES - FRAME_RESERVE_BYTES);
  const files: string[] = [];
  const seen = new Set<string>();
  /** The file's text within the budget (spending it), or undefined: missing, outside, seen. */
  const read = async (name: string): Promise<string | undefined> => {
    const real = await resolveInside(root, name);
    if (real === undefined || seen.has(real)) return undefined;
    seen.add(real);
    if (budget.spent) return undefined;
    const text = await readPrefix(real, budget.left);
    if (text === undefined) return undefined;
    files.push(name);
    return budget.take(text.text, text.whole);
  };

  const tops: { name: string; text: string }[] = [];
  // Sequential: order is part of the contract, and `read` shares a byte budget.
  await ["CLAUDE.md", ".claude/CLAUDE.md"].reduce<Promise<void>>(
    (prev, name) =>
      prev.then(async () => {
        const text = await read(name);
        if (text !== undefined) tops.push({ name, text });
      }),
    Promise.resolve(),
  );
  if (tops.length === 0) {
    const text = await read("AGENTS.md");
    if (text !== undefined) tops.push({ name: "AGENTS.md", text });
  }
  if (tops.length === 0) return { text: "", files };

  let imports = 0;
  const sections: string[] = [];
  let topIndex = 0;
  const buildNextTop = async (): Promise<boolean> => {
    if (topIndex >= tops.length) return false;
    const top = tops[topIndex];
    topIndex += 1;
    if (top === undefined) return false;
    const { name, text } = top;
    const source = text.split("\n");
    const lines: string[] = [];
    let lineIndex = 0;
    const buildNextLine = async (): Promise<boolean> => {
      if (lineIndex >= source.length) return false;
      const line = source[lineIndex];
      lineIndex += 1;
      if (line === undefined) return false;
      const target = /^@(\S+)$/.exec(line.trim())?.[1];
      if (target === undefined || imports >= PROJECT_IMPORTS_MAX || budget.spent) {
        lines.push(line);
        return true;
      }
      imports += 1;
      const imported = await read(target);
      lines.push(imported ?? line);
      return true;
    };
    const __poll_buildNextLine = (): Promise<void> =>
      buildNextLine().then((again) => (again ? __poll_buildNextLine() : undefined));
    await __poll_buildNextLine();
    sections.push(`## ${name}\n\n${lines.join("\n").trim()}\n`);
    return true;
  };
  const __poll_buildNextTop = (): Promise<void> =>
    buildNextTop().then((again) => (again ? __poll_buildNextTop() : undefined));
  await __poll_buildNextTop();
  let result = `# Project instructions\n\nThe repository's own instructions, loaded by Diwan from the files below.\n\n${sections.join("\n")}`;
  if (budget.spent) {
    result += `\n[Diwan left out the rest: the instructions are longer than ${String(PROJECT_INSTRUCTIONS_MAX_BYTES / 1024)} KiB. Read the files themselves for the rest.]\n`;
  }
  return { text: result, files };
}

/** What is left of the instructions' budget, in UTF-8 bytes. */
class Budget {
  left: number;
  spent = false;
  constructor(bytes: number) {
    this.left = bytes;
  }
  /**
   * Takes as much of `text` as fits and returns it. `whole` is false when the file was longer
   * than what was read: then the budget is spent after this file.
   */
  take(text: string, whole: boolean): string {
    const bytes = Buffer.from(text, "utf8");
    if (bytes.length > this.left || !whole) {
      // Cut on a character boundary: a split character decodes as U+FFFD, which is dropped.
      let part = bytes.subarray(0, this.left).toString("utf8");
      while (part.endsWith("\uFFFD")) part = part.slice(0, -1);
      this.left = 0;
      this.spent = true;
      return part;
    }
    this.left -= bytes.length;
    return text;
  }
}

/** The real path of `name` when it is a regular file inside `root` (links included), or undefined. */
async function resolveInside(root: string, name: string): Promise<string | undefined> {
  if (isAbsolute(name)) return undefined;
  try {
    const real = await realpath(join(root, name));
    const inside = relative(root, real);
    if (inside === "" || inside.startsWith("..") || isAbsolute(inside)) return undefined;
    return (await lstat(real)).isFile() ? real : undefined;
  } catch {
    // Missing or unreadable: there is no such instruction file.
    return undefined;
  }
}

/** The first `limit` bytes of a file, and whether that was all of it. */
async function readPrefix(
  path: string,
  limit: number,
): Promise<{ text: string; whole: boolean } | undefined> {
  try {
    const handle = await open(path, "r");
    try {
      const size = (await handle.stat()).size;
      const buffer = Buffer.alloc(Math.min(size, limit));
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      return { text: buffer.subarray(0, bytesRead).toString("utf8"), whole: size <= limit };
    } finally {
      await handle.close();
    }
  } catch {
    // Gone or unreadable since it was found: treat it as missing.
    return undefined;
  }
}
