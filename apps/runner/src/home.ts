import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import {
  access,
  lstat,
  mkdir,
  readFile,
  realpath,
  rename,
  stat,
  writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

import type { RunSpec } from "@diwan/contracts";
import { z } from "zod";

import { runProgram } from "./program.js";

/** The default Diwan home folder on every machine (docs/17 §5). */
export const DEFAULT_HOME = join(homedir(), "Diwan");

/** Expands a leading `~` and makes the path absolute. */
export function resolveHome(path: string): string {
  const expanded =
    path === "~" || path.startsWith(`~${sep}`) || path.startsWith("~/")
      ? join(homedir(), path.slice(1))
      : path;
  return resolve(expanded);
}

/** `.diwan/machine.json`: who this runner is. No secrets: the private key is in the keychain. */
export const MachineFile = z.object({
  version: z.literal(1),
  runnerId: z.uuid(),
  name: z.string().min(1),
  serverUrl: z.url({ protocol: /^https?$/ }),
  /** Where the private key lives, and the key's account name there. */
  keyStore: z.enum(["keychain", "file"]),
  keyId: z.string().min(1),
  enrolledAt: z.iso.datetime({ offset: true }),
});
export type MachineFile = z.infer<typeof MachineFile>;

/** Why a run's sandbox could not be prepared. */
export class WorktreeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WorktreeError";
  }
}

/**
 * A new run's branch (or its sandbox) already exists in the main clone: another run used the same
 * key, typically before the server's data was reset. Refused rather than continuing its work.
 */
export class BranchExistsError extends WorktreeError {
  constructor(branch: string) {
    super(`The branch ${branch} already exists in this repository from an earlier run`);
    this.name = "BranchExistsError";
  }
}

/** A run directory outside the sandboxes was asked for (FR-54: agents never write elsewhere). */
export class PathGuardError extends Error {
  constructor(path: string) {
    super(`${path} is not a sandbox under .diwan/worktrees`);
    this.name = "PathGuardError";
  }
}

export interface Worktree {
  path: string;
  branch: string;
  mainClone: string;
}

/** Runs git and returns stdout, or throws a {@link WorktreeError} with git's own message. */
export async function git(
  cwd: string,
  args: readonly string[],
  timeoutMs = 60_000,
): Promise<string> {
  const result = await runProgram("git", args, {
    cwd,
    timeoutMs,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" },
  });
  if (result.missing) throw new WorktreeError("Git is not installed on this machine");
  if (result.code !== 0) {
    const detail = (result.stderr || result.stdout).trim().split("\n").at(-1) ?? "";
    throw new WorktreeError(`git ${args[0] ?? ""} failed: ${detail}`);
  }
  return result.stdout;
}

/**
 * The machine's Diwan home folder (docs/17 §5, FR-54):
 *
 * ```
 * <home>/<workspace>/<project>/                       main clone — agents never write here
 * <home>/.diwan/worktrees/<project>/<KEY>-<slug>/     one sandbox per task
 * <home>/.diwan/logs/<project>/<run-id>.log
 * <home>/.diwan/cache/
 * <home>/.diwan/outbox/                               run events not yet stored by the server
 * <home>/.diwan/machine.json                          runner identity (no secrets)
 * ```
 */
export class HomeFolder {
  readonly root: string;

  private constructor(root: string) {
    this.root = root;
  }

  /**
   * Creates the folder and its `.diwan` layout if missing, or reuses them. `.diwan` is private
   * to the user (0700): logs hold agent output.
   */
  static async open(path: string = DEFAULT_HOME): Promise<HomeFolder> {
    const root = resolveHome(path);
    const existing = await stat(root).catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    });
    if (existing !== null && !existing.isDirectory()) {
      throw new Error(`${root} exists and is not a folder; choose another Diwan folder`);
    }
    await mkdir(root, { recursive: true });
    await access(root, constants.W_OK).catch(() => {
      throw new Error(`Diwan can’t write to ${root}; choose another Diwan folder`);
    });
    const home = new HomeFolder(await realpath(root));
    await mkdir(home.internal, { recursive: true, mode: 0o700 });
    for (const folder of ["worktrees", "logs", "cache", "outbox"]) {
      await mkdir(join(home.internal, folder), { recursive: true, mode: 0o700 });
    }
    return home;
  }

  get internal(): string {
    return join(this.root, ".diwan");
  }
  get worktrees(): string {
    return join(this.internal, "worktrees");
  }
  get outbox(): string {
    return join(this.internal, "outbox");
  }
  get cache(): string {
    return join(this.internal, "cache");
  }
  get machineFile(): string {
    return join(this.internal, "machine.json");
  }

  logFile(project: string, runId: string): string {
    return join(this.internal, "logs", project, `${runId}.log`);
  }

  mainClone(workspace: string, project: string): string {
    return join(this.root, workspace, project);
  }

  worktreePath(project: string, taskKey: string, slug: string): string {
    return join(this.worktrees, project, `${taskKey}-${slug}`);
  }

  async readMachine(): Promise<MachineFile | null> {
    const text = await readFile(this.machineFile, "utf8").catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    });
    return text === null ? null : MachineFile.parse(JSON.parse(text));
  }

  /** Written atomically: a crash never leaves half a machine.json. */
  async writeMachine(machine: MachineFile): Promise<void> {
    const temporary = `${this.machineFile}.${randomUUID()}.tmp`;
    await writeFile(temporary, `${JSON.stringify(MachineFile.parse(machine), null, 2)}\n`, {
      mode: 0o600,
    });
    await rename(temporary, this.machineFile);
  }

  /**
   * Throws unless `path` is inside a sandbox (`.diwan/worktrees/<project>/<KEY>-<slug>`).
   * Symbolic links are resolved first, so a link cannot lead an agent into the main clone.
   */
  async assertSandbox(path: string): Promise<string> {
    const real = await realpath(path).catch(() => {
      throw new PathGuardError(path);
    });
    const inside = relative(this.worktrees, real);
    const parts = inside.split(sep);
    if (inside === "" || isAbsolute(inside) || parts[0] === ".." || parts.length < 2) {
      throw new PathGuardError(path);
    }
    return real;
  }

  /**
   * The run's sandbox: a git worktree of the main clone on `diwan/<KEY>-<slug>`, created from
   * `baseBranch` when the branch is new and reused when it exists (a continued task; a run marked
   * `newBranch` is refused instead, so it never picks up another run's work). The main
   * clone's working tree is never touched; only git's worktree metadata in it changes.
   */
  async prepareWorktree(spec: RunSpec): Promise<Worktree> {
    const mainClone =
      spec.folder === null
        ? this.mainClone(spec.workspace, spec.project)
        : await this.localFolder(spec.folder);
    const branch = `diwan/${spec.taskKey}-${spec.slug}`;
    const path = this.worktreePath(spec.project, spec.taskKey, spec.slug);
    // Before anything is written: no component on the way to the sandbox may be a link.
    await this.assertRealPath(path);

    const isRepo = await runProgram("git", ["rev-parse", "--is-inside-work-tree"], {
      cwd: mainClone,
    }).catch(() => null);
    if (isRepo?.code !== 0 || isRepo.stdout.trim() !== "true") {
      throw new WorktreeError(
        `The main copy of ${spec.project} is missing at ${mainClone}; clone it there first`,
      );
    }
    const listed = await git(mainClone, ["worktree", "list", "--porcelain"]);
    const registered = listed
      .split("\n\n")
      .map((block) => ({
        path: /^worktree (.+)$/m.exec(block)?.[1],
        branch: /^branch refs\/heads\/(.+)$/m.exec(block)?.[1],
      }))
      .find((entry) => entry.path !== undefined && resolve(entry.path) === path);
    if (registered !== undefined && spec.newBranch === true) throw new BranchExistsError(branch);
    if (registered !== undefined) {
      if (registered.branch !== branch) {
        throw new WorktreeError(
          `${path} is a sandbox for another branch (${registered.branch ?? "detached"})`,
        );
      }
      await this.assertSandbox(path);
      return { path, branch, mainClone };
    }
    await git(mainClone, ["worktree", "prune"]);
    // One level at a time, so a link created meanwhile is not followed by a recursive mkdir.
    await mkdir(join(this.worktrees, spec.project), { mode: 0o700 }).catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    });
    await this.assertRealPath(path);
    const branchExists =
      (
        await runProgram("git", ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`], {
          cwd: mainClone,
        })
      ).code === 0;
    if (branchExists && spec.newBranch === true) throw new BranchExistsError(branch);
    if (branchExists) {
      await git(mainClone, ["worktree", "add", path, branch]);
    } else {
      const base = await this.resolveBase(mainClone, spec.baseBranch);
      await git(mainClone, ["worktree", "add", "-b", branch, path, base]);
    }
    await this.assertSandbox(path);
    return { path, branch, mainClone };
  }

  /**
   * Throws unless every existing component from the home folder down to `path` is a real
   * folder (or the missing tail): `lstat`, never following a link. The home folder itself was
   * resolved when it was opened. Checked again right after each folder is created.
   */
  private async assertRealPath(path: string): Promise<void> {
    const inside = relative(this.root, path);
    if (inside === "" || isAbsolute(inside) || inside.split(sep)[0] === "..") {
      throw new PathGuardError(path);
    }
    let current = this.root;
    for (const part of inside.split(sep)) {
      current = join(current, part);
      const info = await lstat(current).catch((error: unknown) => {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      });
      if (info === null) return;
      if (info.isSymbolicLink() || !info.isDirectory()) throw new PathGuardError(path);
    }
  }

  /**
   * The main clone of a run on a local folder: an existing git repository's top-level folder,
   * outside Diwan's own `.diwan` folder. The folder itself is only read; the run's sandbox is a
   * worktree under `.diwan/worktrees`, like any other.
   */
  private async localFolder(folder: string): Promise<string> {
    if (!isAbsolute(folder)) throw new WorktreeError(`${folder} is not an absolute path`);
    const real = await realpath(folder).catch(() => {
      throw new WorktreeError(`The folder ${folder} doesn’t exist on this machine`);
    });
    // Path semantics, not string prefixes: a folder named "..x" is inside, "../x" is not.
    const inside = relative(this.internal, real);
    const outside = isAbsolute(inside) || inside.split(sep)[0] === "..";
    if (!outside) {
      throw new WorktreeError(`${folder} is inside Diwan’s own folder; choose a project folder`);
    }
    const top = await runProgram("git", ["rev-parse", "--show-toplevel"], { cwd: real }).catch(
      () => null,
    );
    if (top?.missing === true) throw new WorktreeError("Git is not installed on this machine");
    if (top?.code !== 0 || (await realpath(top.stdout.trim()).catch(() => "")) !== real) {
      throw new WorktreeError(`${folder} is not the top folder of a git repository`);
    }
    return real;
  }

  private async resolveBase(mainClone: string, baseBranch: string): Promise<string> {
    // A run on a local folder starts from whatever the folder has checked out.
    if (baseBranch === "HEAD") {
      return (await git(mainClone, ["rev-parse", "--verify", "HEAD^{commit}"])).trim();
    }
    for (const ref of [`refs/heads/${baseBranch}`, `refs/remotes/origin/${baseBranch}`]) {
      const found = await runProgram("git", ["show-ref", "--verify", "--quiet", ref], {
        cwd: mainClone,
      });
      if (found.code === 0) return ref;
    }
    throw new WorktreeError(`Branch ${baseBranch} does not exist in the main copy`);
  }
}
