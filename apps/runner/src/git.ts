import { createHash } from "node:crypto";
import { lstat, readFile, readdir, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

import { type ProgramResult, runProgram } from "./program.js";
import { MIN_GIT_VERSION, XCODE_STUBS, atLeast, which } from "./scan.js";

// Git for Windows recognises /dev/null and rejects Node's Windows device path.
const GIT_NULL_DEVICE = "/dev/null";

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

/**
 * The repository's settings or attributes changed while the runner was running Git in it. Git may
 * have read the changed ones, so the runner stops instead of trusting what that call did.
 */
export class GitSettingsChangedError extends WorktreeError {
  readonly path: string;

  constructor(path: string) {
    super(
      `Diwan stopped this run: the Git settings or attributes of the repository at ${path} changed while the runner was using Git there. Check the repository’s .git/config and .gitattributes files, then start the task again.`,
    );
    this.name = "GitSettingsChangedError";
    this.path = path;
  }
}

/**
 * A sandbox an earlier start left unfinished (Git never wrote its files) holds files Git has no
 * record of. The runner won't overwrite or delete them.
 */
export class UnfinishedSandboxError extends WorktreeError {
  readonly path: string;

  constructor(path: string) {
    super(
      `Diwan didn’t reuse the sandbox at ${path}: an earlier start stopped before Git wrote its files, and the folder now holds files Git has no record of. Move anything you need out of that folder, delete it, and start the task again.`,
    );
    this.name = "UnfinishedSandboxError";
    this.path = path;
  }
}

const MIN_GIT = MIN_GIT_VERSION.join(".");

/**
 * The Git on this machine is older than {@link MIN_GIT_VERSION}, or there is no Git that works.
 * The runner refuses before it creates or changes anything (no sandbox, no run files), since
 * older Git can't run the hardened checkout (`--attr-source`, Git 2.41).
 */
export class GitVersionError extends Error {
  /** The version Git reported, or null when no working Git was found. */
  readonly found: string | null;

  constructor(found: string | null) {
    super(
      found === null
        ? `Diwan needs Git ${MIN_GIT} or later and couldn’t find a working Git on this machine. Install Git, then start the run again.`
        : `Diwan needs Git ${MIN_GIT} or later; this machine has ${found}. Update Git, then start the run again.`,
    );
    this.name = "GitVersionError";
    this.found = found;
  }
}

/** The last Git checked: which binary (path and file identity) and the version it reported. */
let checkedGit: { key: string; version: Promise<string | null> } | undefined;

/**
 * The version of the Git the runner runs (the first `git` on this process's PATH, as every
 * {@link HardenedGit} call finds it), or a {@link GitVersionError} if it is older than
 * {@link MIN_GIT_VERSION} or missing. Asked once per binary: checked again only when PATH finds
 * another file or the file itself changed (Git updated in place). Only a Git that passed is kept,
 * and never for a shim (`shims`, macOS's /usr/bin/git by default): it runs whichever Git the
 * developer tools or `xcode-select -s` point at, which changes without the file changing, so it is
 * asked on every start.
 */
export async function requireGitVersion(shims: ReadonlySet<string> = XCODE_STUBS): Promise<string> {
  const path = await which("git", process.env, process.platform);
  if (path === null) throw new GitVersionError(null);
  const real = await realpath(path).catch(() => path);
  const info = await stat(real).catch(() => null);
  if (info === null) throw new GitVersionError(null);
  const key = [path, real, info.dev, info.ino, info.size, info.mtimeMs, info.ctimeMs].join("\0");
  if (checkedGit?.key !== key) {
    const version = probeGitVersion(path);
    checkedGit = { key, version };
  }
  const entry = checkedGit;
  const found = await entry.version;
  const passed = found !== null && atLeast(found, MIN_GIT_VERSION);
  // A refusal is not kept, so updating Git is enough; nor is anything a shim reported.
  if ((!passed || shims.has(path)) && checkedGit === entry) checkedGit = undefined;
  if (!passed) throw new GitVersionError(found);
  return found;
}

/**
 * `git --version`, outside any repository and never with the runner's own environment; null when
 * it can't be run or read.
 */
async function probeGitVersion(path: string): Promise<string | null> {
  const env: Record<string, string> = {
    PATH: process.env["PATH"] ?? "",
    LANG: "C",
    LC_ALL: "C",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: GIT_NULL_DEVICE,
  };
  const systemRoot = process.env["SystemRoot"];
  if (process.platform === "win32" && systemRoot !== undefined) env["SystemRoot"] = systemRoot;
  // On macOS, /usr/bin/git without developer tools opens an install dialog instead of running.
  if (process.platform === "darwin" && XCODE_STUBS.has(path)) {
    const tools = await runProgram("xcode-select", ["-p"], { env });
    if (tools.code !== 0) return null;
  }
  const result = await runProgram(path, ["--version"], { env });
  if (result.code !== 0) return null;
  return /^git version (\d+\.\d+(?:\.\d+)?)/mu.exec(result.stdout)?.[1] ?? null;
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
  /**
   * The paths whose attributes can pick a driver during this call, so their drivers are turned
   * off too: a list, or `"all"` for every path in the index and the work tree (or in
   * `attributesFrom`). Leave it out for calls that read no file content.
   */
  paths?: readonly string[] | "all";
  /**
   * Read attributes and paths from this tree (a checkout of it) instead of the work tree: Git
   * gets `--attr-source`, the runner's `check-attr` gets `--source`.
   */
  attributesFrom?: string;
}

/**
 * Settings that make Git run a program, set for every call. Command-scope settings outrank every
 * file Git reads (system, global, the repository, `config.worktree`, and anything included), so
 * nothing in the sandbox or the repository can turn these back on (git-config(1), git 2.56).
 */
const LOCKED_SETTINGS: readonly (readonly [string, string])[] = [
  ["core.fsmonitor", "false"],
  ["core.hooksPath", GIT_NULL_DEVICE],
  ["core.pager", "cat"],
  ["core.editor", "false"],
  ["core.attributesFile", GIT_NULL_DEVICE],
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
  // No default tree for attributes (git 2.43+; an unusable value is ignored, checked with 2.56):
  // attributes come from the work tree and index, or from the tree a call names, and the
  // runner's own `check-attr` reads the same ones.
  ["attr.tree", ""],
];

/**
 * Driver settings name a program per driver, under any name the repository chooses
 * (`filter.<driver>.clean`, `diff.<driver>.textconv`, …). Each one Git would read is set to empty
 * for the call, which turns that driver off.
 */
const DRIVER_KEY =
  /^(?:filter\..+\.(?:clean|smudge|process)|diff\..+\.(?:textconv|command)|merge\..+\.driver)$/su;

/** Which keys name a program for a driver an attribute selects (gitattributes(5)). */
const DRIVER_KEYS: Readonly<Record<string, readonly string[]>> = {
  filter: ["clean", "smudge", "process"],
  diff: ["textconv", "command"],
  merge: ["driver"],
};

/** Output limit for listing every path of a large repository and their attributes. */
const LISTING_BUFFER = 256 * 1024 * 1024;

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
    GIT_CONFIG_GLOBAL: GIT_NULL_DEVICE,
    GIT_ATTR_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
    // An empty list: no transport at all, whatever any setting says (git(1), GIT_ALLOW_PROTOCOL).
    GIT_ALLOW_PROTOCOL: "",
    // Git 2.45 and later; older Git ignores it, and the empty GIT_ALLOW_PROTOCOL covers them.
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

function lstatOrNull(path: string) {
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
    const matches = (
      await Promise.all(
        names.map(async (name) => {
          const candidate = join(registry, name);
          const back = await readPlainFile(join(candidate, "gitdir"));
          return back !== null && resolve(candidate, back.trim()) === dotGit ? candidate : null;
        }),
      )
    ).filter((candidate): candidate is string => candidate !== null);
    if (matches.length > 1) throw refuse("the main copy has two records of it");
    const adminDir = matches[0];
    if (adminDir === undefined) throw refuse("the main copy has no record of it");
    const admin = adminDir;
    const linkPaths = [admin, relative(workdir, admin)];
    if (process.platform === "win32") {
      // Git writes forward slashes even when Node's paths use backslashes.
      linkPaths.push(...linkPaths.map((path) => path.replaceAll("\\", "/")));
    }

    const check = async () => {
      const infos = await Promise.all([commonDir, admin].map((folder) => lstatOrNull(folder)));
      for (const info of infos) {
        if (info === null || info.isSymbolicLink() || !info.isDirectory()) {
          throw refuse("Git’s record of it in the main copy was changed");
        }
      }
      const link = await readPlainFile(dotGit);
      if (link === null)
        throw refuse("its .git file is missing, or was replaced by a folder or a link");
      if (!linkPaths.some((path) => link === `gitdir: ${path}\n`)) {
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

  /**
   * Runs Git and returns its result whatever the exit code (`diff --quiet`, `cat-file`).
   *
   * Right before the call, every driver named in the settings Git reads or in the attributes of
   * the call's paths is turned off for it. Right after, the settings and those attributes are read
   * again: if they changed during the call, {@link GitSettingsChangedError}.
   */
  async exec(args: readonly string[], call: GitCall = {}): Promise<ProgramResult> {
    // `--attr-source` needs Git 2.41: refuse plainly, before any Git runs, instead of failing
    // with Git's usage text.
    if (call.attributesFrom !== undefined) await requireGitVersion();
    await this.target.check();
    const before = await this.snapshot(call);
    const settings: (readonly [string, string])[] = [
      ...LOCKED_SETTINGS,
      ...this.target.settings,
      ...[...before.drivers].map((key) => [key, ""] as const),
      ...Object.entries(call.settings ?? {}),
    ];
    const result = await this.spawn(args, settings, call);
    await this.target.check();
    const after = await this.snapshot(call, before.paths);
    if (after.fingerprint !== before.fingerprint) {
      throw new GitSettingsChangedError(this.workTree);
    }
    return result;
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

  private async hashSettings(
    hash: { update: (data: string) => void },
    drivers: Set<string>,
  ): Promise<void> {
    for (const setting of await this.read()) {
      if (setting.scope === "command") continue;
      hash.update(`${setting.scope}\0${setting.key}\0${setting.value ?? "\u0001"}\0`);
      if (DRIVER_KEY.test(setting.key)) drivers.add(setting.key);
    }
    hash.update("\0\0");
  }

  /**
   * The driver keys to turn off for a call, and a fingerprint of everything they came from: the
   * settings outside command scope, and the `filter`, `diff` and `merge` attributes of its paths.
   */
  private async snapshot(
    call: GitCall,
    known?: readonly string[],
  ): Promise<{ drivers: Set<string>; fingerprint: string; paths: readonly string[] }> {
    const hash = createHash("sha256");
    const drivers = new Set<string>();
    await this.hashSettings(hash, drivers);
    const paths = await this.paths(call);
    if (known !== undefined) {
      // A path that appeared during the call (a new .gitattributes, say) counts as a change.
      const before = new Set(known);
      if (paths.some((path) => !before.has(path))) hash.update("\0new path\0");
    }
    const checked = known ?? paths;
    if (checked.length > 0) {
      // One call over standard input, however many paths.
      const output = await this.internal(
        [
          "check-attr",
          ...(call.attributesFrom === undefined ? [] : [`--source=${call.attributesFrom}`]),
          "-z",
          "--stdin",
          "filter",
          "diff",
          "merge",
        ],
        `${checked.join("\0")}\0`,
      );
      hash.update(output);
      const fields = output.split("\0");
      for (let index = 0; index + 2 < fields.length; index += 3) {
        const attribute = fields[index + 1] ?? "";
        const name = fields[index + 2] ?? "";
        // Every value, with no exceptions: a configured driver named like a built-in state or
        // driver (`set`, `text`, `union`, …) takes priority over it, and turning off a key
        // nothing uses changes nothing.
        for (const role of DRIVER_KEYS[attribute] ?? [])
          drivers.add(`${attribute}.${name}.${role}`);
      }
    }
    return { drivers, fingerprint: hash.digest("hex"), paths: checked };
  }

  /** The paths a call names; for `"all"`, every path in the index and work tree (or the tree). */
  private async paths(call: GitCall): Promise<readonly string[]> {
    if (call.paths === undefined) return [];
    if (call.paths !== "all") return call.paths;
    const args =
      call.attributesFrom === undefined
        ? ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]
        : ["ls-tree", "-r", "-z", "--name-only", "--full-tree", call.attributesFrom];
    const output = await this.internal(args);
    return [...new Set(output.split("\0").filter((path) => path !== ""))];
  }

  /** A read-only Git call the runner makes for itself: no driver can run in it. */
  private async internal(args: readonly string[], input?: string): Promise<string> {
    const result = await this.spawn(args, [...LOCKED_SETTINGS, ...this.target.settings], {
      ...(input === undefined ? {} : { input }),
      maxBuffer: LISTING_BUFFER,
    });
    if (result.code !== 0) {
      const detail = (result.stderr || result.stdout).trim().split("\n").at(-1) ?? "";
      throw new WorktreeError(`git ${args[0] ?? ""} failed: ${detail}`);
    }
    return result.stdout;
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
    call: GitCall & { maxBuffer?: number },
  ): Promise<ProgramResult> {
    const result = await runProgram(
      "git",
      [
        "--no-pager",
        `--git-dir=${this.gitDir}`,
        `--work-tree=${this.workTree}`,
        // The same attributes the runner read for this call (`check-attr --source`).
        ...(call.attributesFrom === undefined ? [] : [`--attr-source=${call.attributesFrom}`]),
        ...args,
      ],
      {
        cwd: this.workTree,
        timeoutMs: call.timeoutMs ?? 60_000,
        env: gitEnvironment(this.gitHome, settings),
        ...(call.input === undefined ? {} : { input: call.input }),
        ...(call.maxBuffer === undefined ? {} : { maxBuffer: call.maxBuffer }),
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
