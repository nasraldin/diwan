import { lstat, readFile, readdir, realpath } from "node:fs/promises";
import { devNull, homedir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

import { type ProgramResult, runProgram } from "./program.js";

/** Why a run's sandbox could not be prepared, or Git could not be run in it. */
export class WorktreeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WorktreeError";
  }
}

/**
 * The sandbox's link to its Git repository is not the one the runner made, so the runner will
 * not run Git there: Git would read settings the agent chose and could run its programs.
 */
export class UntrustedSandboxError extends WorktreeError {
  readonly path: string;

  constructor(path: string, reason: string) {
    super(
      `Diwan won’t run Git in the sandbox at ${path}: ${reason}. Delete that folder and start the task again. Its branch and commits are kept.`,
    );
    this.name = "UntrustedSandboxError";
    this.path = path;
  }
}

/**
 * A change uses a Git filter (Git LFS, for example). The runner never runs filters, so
 * committing it would store the wrong content.
 */
export class GitFilterError extends WorktreeError {
  constructor(path: string, filter: string, others: number) {
    const more = others > 0 ? ` (and ${String(others)} more)` : "";
    super(
      `Diwan didn’t save a checkpoint: ${path}${more} uses the Git filter “${filter}”, and the runner doesn’t run Git filters. Commit these changes during the run instead.`,
    );
    this.name = "GitFilterError";
  }
}

/** One setting as Git reads it: where it came from, its name (section and key lower-case), value. */
export interface GitSetting {
  scope: string;
  key: string;
  value: string | undefined;
}

export interface GitCall {
  timeoutMs?: number;
  /** Written to Git's standard input. */
  input?: string;
  /** Extra settings for this call only (command scope). */
  settings?: Readonly<Record<string, string>>;
}

/**
 * Settings that make Git run a program, set for every call. Command-scope settings outrank every
 * file Git reads (system, global, the repository, `config.worktree`, and anything included), so
 * nothing in the sandbox or the repository can turn these back on (git-config(1), git 2.56).
 */
const LOCKED_SETTINGS: readonly (readonly [string, string])[] = [
  ["core.fsmonitor", "false"],
  ["core.hooksPath", devNull],
  ["core.pager", "cat"],
  ["core.editor", "false"],
  ["core.attributesFile", devNull],
  ["diff.external", ""],
  ["commit.gpgSign", "false"],
  ["gc.auto", "0"],
  ["maintenance.auto", "false"],
  ["submodule.recurse", "false"],
  ["diff.ignoreSubmodules", "all"],
  ["status.submoduleSummary", "false"],
  ["protocol.allow", "never"],
  ["color.ui", "false"],
  ["worktree.useRelativePaths", "false"],
];

/**
 * Driver settings name a program per driver, under any name the repository chooses
 * (`filter.<driver>.clean`, `diff.<driver>.textconv`, …). Each one Git would read is set to empty
 * for the call, which turns that driver off.
 */
const DRIVER_KEY =
  /^(?:filter\..+\.(?:clean|smudge|process)|diff\..+\.(?:textconv|command)|merge\..+\.driver)$/su;

/**
 * The only variables Git gets: never the runner's own environment. HOME points at a folder the
 * runner owns, and global and system settings and attributes are not read at all.
 */
export function gitEnvironment(
  gitHome: string,
  settings: readonly (readonly [string, string])[],
): Record<string, string> {
  const env: Record<string, string> = {
    PATH: process.env["PATH"] ?? "",
    HOME: gitHome,
    XDG_CONFIG_HOME: gitHome,
    LANG: "C",
    LC_ALL: "C",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: devNull,
    GIT_ATTR_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
    // An empty list: no transport at all, whatever any setting says (git(1), GIT_ALLOW_PROTOCOL).
    GIT_ALLOW_PROTOCOL: "",
    GIT_NO_LAZY_FETCH: "1",
    GIT_NO_REPLACE_OBJECTS: "1",
    GIT_CONFIG_COUNT: String(settings.length),
  };
  const systemRoot = process.env["SystemRoot"];
  if (process.platform === "win32" && systemRoot !== undefined) env["SystemRoot"] = systemRoot;
  settings.forEach(([key, value], index) => {
    env[`GIT_CONFIG_KEY_${String(index)}`] = key;
    env[`GIT_CONFIG_VALUE_${String(index)}`] = value;
  });
  return env;
}

/** `git config --list --show-scope -z`: entries end in NUL, `scope<TAB>key`, then `\n` and value. */
function parseSettings(output: string): GitSetting[] {
  const settings: GitSetting[] = [];
  for (const entry of output.split("\0")) {
    if (entry === "") continue;
    const tab = entry.indexOf("\t");
    const newline = entry.indexOf("\n", tab + 1);
    settings.push({
      scope: entry.slice(0, tab),
      key: newline === -1 ? entry.slice(tab + 1) : entry.slice(tab + 1, newline),
      value: newline === -1 ? undefined : entry.slice(newline + 1),
    });
  }
  return settings;
}

async function lstatOrNull(path: string) {
  return lstat(path).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  });
}

/** A small regular file (never a link), or null. */
async function readPlainFile(path: string): Promise<string | null> {
  const info = await lstatOrNull(path);
  if (info === null || !info.isFile() || info.size > 4096) return null;
  return readFile(path, "utf8");
}

interface Target {
  gitDir: string;
  workTree: string;
  /** Throws unless the repository on disk is still the one the runner recorded. */
  check: () => Promise<void>;
  /** Extra settings for every call on this target. */
  settings: readonly (readonly [string, string])[];
}

/**
 * The only way the runner runs Git (docs/14 §2): the worktree is untrusted input. Every call
 * names the repository explicitly (`--git-dir`, `--work-tree`, from the runner's own records,
 * never from the worktree's `.git` file), checks first that the repository on disk is still the
 * one the runner made, runs with a fixed environment, locks the settings that run programs and
 * turns off every driver the repository defines.
 */
export class HardenedGit {
  readonly gitDir: string;
  readonly workTree: string;
  private readonly target: Target;
  private readonly gitHome: string;

  private constructor(target: Target, gitHome: string) {
    this.target = target;
    this.gitDir = target.gitDir;
    this.workTree = target.workTree;
    this.gitHome = gitHome;
  }

  /** Git for a main clone: its `.git` must be a real folder. */
  static async forMainClone(
    mainClone: string,
    gitHome: string,
    missing: string,
  ): Promise<HardenedGit> {
    const dotGit = join(mainClone, ".git");
    const check = async () => {
      const info = await lstatOrNull(dotGit);
      if (info === null || info.isSymbolicLink() || !info.isDirectory()) {
        throw new WorktreeError(missing);
      }
    };
    await check();
    return new HardenedGit({ gitDir: dotGit, workTree: mainClone, check, settings: [] }, gitHome);
  }

  /**
   * Git for a sandbox made by `git worktree add` from `mainClone`. Its admin folder
   * (`<mainClone>/.git/worktrees/<name>`) is found from the main clone's own records, the one
   * whose `gitdir` file points back at this sandbox.
   */
  static async forSandbox(options: {
    workdir: string;
    mainClone: string;
    gitHome: string;
    /** The owner's global ignore file, read by the runner (Git does not read global settings). */
    excludesFile?: string;
  }): Promise<HardenedGit> {
    const { workdir, mainClone, gitHome } = options;
    const refuse = (reason: string) => new UntrustedSandboxError(workdir, reason);
    const mainGit = join(mainClone, ".git");
    const mainInfo = await lstatOrNull(mainGit);
    if (mainInfo === null || mainInfo.isSymbolicLink() || !mainInfo.isDirectory()) {
      throw refuse("the main copy’s .git folder is missing or is a link");
    }
    const commonDir = await realpath(mainGit);
    const dotGit = join(workdir, ".git");
    const registry = join(commonDir, "worktrees");
    const names = await readdir(registry).catch(() => [] as string[]);
    let adminDir: string | undefined;
    for (const name of names) {
      const candidate = join(registry, name);
      const back = await readPlainFile(join(candidate, "gitdir"));
      if (back !== null && resolve(candidate, back.trim()) === dotGit) {
        if (adminDir !== undefined) throw refuse("the main copy has two records of it");
        adminDir = candidate;
      }
    }
    if (adminDir === undefined) throw refuse("the main copy has no record of it");
    const admin = adminDir;

    const check = async () => {
      for (const folder of [commonDir, admin]) {
        const info = await lstatOrNull(folder);
        if (info === null || info.isSymbolicLink() || !info.isDirectory()) {
          throw refuse("Git’s record of it in the main copy was changed");
        }
      }
      const link = await readPlainFile(dotGit);
      if (link === null)
        throw refuse("its .git file is missing, or was replaced by a folder or a link");
      if (link !== `gitdir: ${admin}\n` && link !== `gitdir: ${relative(workdir, admin)}\n`) {
        throw refuse("its .git file points to another repository");
      }
      const back = await readPlainFile(join(admin, "gitdir"));
      const common = await readPlainFile(join(admin, "commondir"));
      if (
        back === null ||
        resolve(admin, back.trim()) !== dotGit ||
        common === null ||
        resolve(admin, common.trim()) !== commonDir
      ) {
        throw refuse("Git’s record of it in the main copy was changed");
      }
    };
    await check();
    const settings: (readonly [string, string])[] = [];
    if (options.excludesFile !== undefined)
      settings.push(["core.excludesFile", options.excludesFile]);
    return new HardenedGit({ gitDir: admin, workTree: workdir, check, settings }, gitHome);
  }

  /** Runs Git; returns stdout, or throws a {@link WorktreeError} with Git's own message. */
  async run(args: readonly string[], call: GitCall = {}): Promise<string> {
    const result = await this.exec(args, call);
    if (result.code !== 0) {
      const detail = (result.stderr || result.stdout).trim().split("\n").at(-1) ?? "";
      throw new WorktreeError(`git ${args[0] ?? ""} failed: ${detail}`);
    }
    return result.stdout;
  }

  /** Runs Git and returns its result whatever the exit code (`diff --quiet`, `cat-file`). */
  async exec(args: readonly string[], call: GitCall = {}): Promise<ProgramResult> {
    await this.target.check();
    const drivers = (await this.read()).filter(
      (setting) => setting.scope !== "command" && DRIVER_KEY.test(setting.key),
    );
    const settings: (readonly [string, string])[] = [
      ...LOCKED_SETTINGS,
      ...this.target.settings,
      ...drivers.map((setting) => [setting.key, ""] as const),
      ...Object.entries(call.settings ?? {}),
    ];
    return this.spawn(args, settings, call);
  }

  /** Every setting Git reads for this repository, includes followed, outside command scope. */
  async settings(): Promise<GitSetting[]> {
    await this.target.check();
    return (await this.read()).filter((setting) => setting.scope !== "command");
  }

  /**
   * Throws {@link GitFilterError} when any of `paths` has a `filter` attribute: Git would need
   * that filter to store it correctly, and the runner never runs one.
   */
  async refuseFiltered(paths: readonly string[]): Promise<void> {
    if (paths.length === 0) return;
    const output = await this.run(["check-attr", "-z", "--stdin", "filter"], {
      input: `${paths.join("\0")}\0`,
    });
    const fields = output.split("\0");
    const filtered: { path: string; filter: string }[] = [];
    for (let index = 0; index + 2 < fields.length; index += 3) {
      const value = fields[index + 2] ?? "unspecified";
      if (value !== "unspecified" && value !== "unset") {
        filtered.push({ path: fields[index] ?? "", filter: value });
      }
    }
    const first = filtered[0];
    if (first !== undefined)
      throw new GitFilterError(first.path, first.filter, filtered.length - 1);
  }

  private async read(): Promise<GitSetting[]> {
    const result = await this.spawn(
      ["config", "--list", "--show-scope", "--includes", "-z"],
      [...LOCKED_SETTINGS, ...this.target.settings],
      {},
    );
    if (result.code !== 0) {
      const detail = (result.stderr || result.stdout).trim().split("\n").at(-1) ?? "";
      throw new WorktreeError(`git config failed: ${detail}`);
    }
    return parseSettings(result.stdout);
  }

  private async spawn(
    args: readonly string[],
    settings: readonly (readonly [string, string])[],
    call: GitCall,
  ): Promise<ProgramResult> {
    const result = await runProgram(
      "git",
      ["--no-pager", `--git-dir=${this.gitDir}`, `--work-tree=${this.workTree}`, ...args],
      {
        cwd: this.workTree,
        timeoutMs: call.timeoutMs ?? 60_000,
        env: gitEnvironment(this.gitHome, settings),
        ...(call.input === undefined ? {} : { input: call.input }),
      },
    );
    if (result.missing) throw new WorktreeError("Git is not installed on this machine");
    return result;
  }
}

/** The owner's identity and global ignore file, read as values (nothing is run). */
export interface OwnerGitDefaults {
  name?: string;
  email?: string;
  excludesFile: string;
}

/**
 * Reads `user.name`, `user.email` and `core.excludesFile` from the owner's global settings. Only
 * `git config --get` runs here, which never starts another program; outside any repository.
 */
export async function ownerGitDefaults(gitHome: string): Promise<OwnerGitDefaults> {
  const home = homedir();
  const env: Record<string, string> = {
    PATH: process.env["PATH"] ?? "",
    HOME: home,
    LANG: "C",
    LC_ALL: "C",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CEILING_DIRECTORIES: dirname(gitHome),
    GIT_TERMINAL_PROMPT: "0",
  };
  for (const name of ["XDG_CONFIG_HOME", "GIT_CONFIG_GLOBAL"]) {
    const value = process.env[name];
    if (value !== undefined) env[name] = value;
  }
  const get = async (...args: string[]) => {
    const result = await runProgram("git", ["config", "--global", "--includes", ...args], {
      cwd: gitHome,
      env,
    });
    const value = result.code === 0 ? result.stdout.trim() : "";
    return value === "" ? undefined : value;
  };
  const name = await get("--get", "user.name");
  const email = await get("--get", "user.email");
  const configured = await get("--path", "--get", "core.excludesFile");
  const xdg = env["XDG_CONFIG_HOME"] ?? join(home, ".config");
  return {
    ...(name === undefined ? {} : { name }),
    ...(email === undefined ? {} : { email }),
    excludesFile: configured ?? join(xdg, "git", "ignore"),
  };
}
