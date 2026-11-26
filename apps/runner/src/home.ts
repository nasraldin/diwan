import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import {
  access,
  lstat,
  mkdir,
  readFile,
  readdir,
  realpath,
  rename,
  stat,
  writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

import type { RunSpec } from "@repo/contracts";
import { z } from "zod";

import {
  HardenedGit,
  UnfinishedSandboxError,
  WorktreeError,
  ownerGitDefaults,
  requireGitVersion,
} from "./git.js";

export { WorktreeError } from "./git.js";

/** The default Moca Studio home folder on every machine (docs/17 §5). */
export const DEFAULT_HOME = join(homedir(), "Moca Studio");

/** Expands a leading `~` and makes the path absolute. */
export function resolveHome(path: string): string {
  const expanded =
    path === "~" || path.startsWith(`~${sep}`) || path.startsWith("~/")
      ? join(homedir(), path.slice(1))
      : path;
  return resolve(expanded);
}

/** `.moca/machine.json`: who this runner is. No secrets: the private key is in the keychain. */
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
    super(`${path} is not a sandbox under .moca/worktrees`);
    this.name = "PathGuardError";
  }
}

export interface Worktree {
  path: string;
  branch: string;
  mainClone: string;
  /** The only way to run Git in this sandbox (the worktree is untrusted input to Git). */
  git: HardenedGit;
}

/**
 * The machine's Moca Studio home folder (docs/17 §5, FR-54):
 *
 * ```
 * <home>/<workspace>/<project>/                       main clone — agents never write here
 * <home>/.moca/worktrees/<project>/<KEY>-<slug>/     one sandbox per task
 * <home>/.moca/logs/<project>/<run-id>.log
 * <home>/.moca/cache/
 * <home>/.moca/outbox/                               run events not yet stored by the server
 * <home>/.moca/machine.json                          runner identity (no secrets)
 * ```
 */
export class HomeFolder {
  readonly root: string;

  private constructor(root: string) {
    this.root = root;
  }

  /**
   * Creates the folder and its `.moca` layout if missing, or reuses them. `.moca` is private
   * to the user (0700): logs hold agent output.
   */
  static async open(path: string = DEFAULT_HOME): Promise<HomeFolder> {
    const root = resolveHome(path);
    const existing = await stat(root).catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    });
    if (existing !== null && !existing.isDirectory()) {
      throw new Error(`${root} exists and is not a folder; choose another Moca Studio folder`);
    }
    await mkdir(root, { recursive: true });
    await access(root, constants.W_OK).catch(() => {
      throw new Error(`Moca Studio can’t write to ${root}; choose another Moca Studio folder`);
    });
    const home = new HomeFolder(await realpath(root));
    await mkdir(home.internal, { recursive: true, mode: 0o700 });
    await Promise.all(
      ["worktrees", "logs", "cache", "outbox"].map((folder) =>
        mkdir(join(home.internal, folder), { recursive: true, mode: 0o700 }),
      ),
    );
    await mkdir(home.gitHome, { recursive: true, mode: 0o700 });
    return home;
  }

  get internal(): string {
    return join(this.root, ".moca");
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
  /** HOME for every Git the runner runs: empty, the runner's own, never the owner's. */
  get gitHome(): string {
    return join(this.cache, "git-home");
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
   * Throws unless `path` is inside a sandbox (`.moca/worktrees/<project>/<KEY>-<slug>`).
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
   * The run's sandbox: a git worktree of the main clone on `moca/<KEY>-<slug>`, created from
   * `baseBranch` when the branch is new and reused when it exists (a continued task; a run marked
   * `newBranch` is refused instead, so it never picks up another run's work). The main
   * clone's working tree is never touched; only git's worktree metadata in it changes.
   */
  async prepareWorktree(spec: RunSpec): Promise<Worktree> {
    // Before anything is created: older Git can't write the sandbox's files (docs/17 §5 C1).
    await requireGitVersion();
    const mainClone =
      spec.folder === null
        ? this.mainClone(spec.workspace, spec.project)
        : await this.localFolder(spec.folder);
    const branch = `moca/${spec.taskKey}-${spec.slug}`;
    const path = this.worktreePath(spec.project, spec.taskKey, spec.slug);
    // Before anything is written: no component on the way to the sandbox may be a link.
    await this.assertRealPath(path);

    const main = await HardenedGit.forMainClone(
      mainClone,
      this.gitHome,
      spec.folder === null
        ? `The main copy of ${spec.project} is missing at ${mainClone}; clone it there first`
        : `${spec.folder} is not the top folder of a git repository`,
    );
    const listed = await main.run(["worktree", "list", "--porcelain", "-z"]);
    const registered = listed
      .split("\0\0")
      .map((block) => block.split("\0"))
      .map((lines) => ({
        path: lines.find((line) => line.startsWith("worktree "))?.slice("worktree ".length),
        branch: lines
          .find((line) => line.startsWith("branch refs/heads/"))
          ?.slice("branch refs/heads/".length),
      }))
      .find((entry) => entry.path !== undefined && resolve(entry.path) === path);
    if (registered !== undefined && spec.newBranch === true) throw new BranchExistsError(branch);
    if (registered !== undefined) {
      return this.reuseWorktree(registered.branch, path, branch, mainClone, main);
    }
    return this.createWorktree(spec, path, branch, mainClone, main);
  }

  private async reuseWorktree(
    registeredBranch: string | undefined,
    path: string,
    branch: string,
    mainClone: string,
    main: HardenedGit,
  ): Promise<Worktree> {
    if (registeredBranch !== branch) {
      throw new WorktreeError(
        `${path} is a sandbox for another branch (${registeredBranch ?? "detached"})`,
      );
    }
    await this.assertSandbox(path);
    const git = await this.sandboxGit(path, mainClone);
    // No index yet: an earlier start stopped between creating the sandbox and writing its files.
    // Only an untouched folder is filled in; anything else in it is kept and the start refused.
    if ((await lstat(join(git.gitDir, "index")).catch(() => null)) === null) {
      const entries = await readdir(path);
      if (entries.some((entry) => entry !== ".git")) throw new UnfinishedSandboxError(path);
      await this.checkOut(main, git, path);
    }
    return { path, branch, mainClone, git };
  }

  private async createWorktree(
    spec: RunSpec,
    path: string,
    branch: string,
    mainClone: string,
    main: HardenedGit,
  ): Promise<Worktree> {
    await main.run(["worktree", "prune"]);
    // One level at a time, so a link created meanwhile is not followed by a recursive mkdir.
    await mkdir(join(this.worktrees, spec.project), { mode: 0o700 }).catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    });
    await this.assertRealPath(path);
    const branchExists =
      (await main.exec(["show-ref", "--verify", "--quiet", `refs/heads/${branch}`])).code === 0;
    // `--no-checkout`: Git would otherwise write the files in a child Git that reads settings
    // for the new branch (`includeIf "onbranch:…"`) the main clone's listing never saw. The files
    // are written below by the sandbox's own HardenedGit instead.
    if (branchExists && spec.newBranch === true) throw new BranchExistsError(branch);
    if (branchExists) {
      await main.run(["worktree", "add", "--no-checkout", path, branch]);
    } else {
      const base = await this.resolveBase(main, spec.baseBranch);
      // `--no-track`: the sandbox's branch gets no upstream, so creating it writes no settings.
      await main.run(["worktree", "add", "--no-checkout", "--no-track", "-b", branch, path, base]);
    }
    await this.assertSandbox(path);
    const git = await this.sandboxGit(path, mainClone);
    await this.checkOut(main, git, path);
    return { path, branch, mainClone, git };
  }

  /**
   * Writes the files of a sandbox that holds none yet (only its `.git` file) with its own
   * {@link HardenedGit}: the same settings, driver turn-off and checks as every other call.
   * Attributes come from HEAD for both the runner's check and Git (`--attr-source`). A sandbox
   * whose files could not be written held nothing but what Git just wrote, so it is removed and
   * the next run does not reuse a half-written one.
   */
  private async checkOut(main: HardenedGit, git: HardenedGit, path: string): Promise<void> {
    try {
      await git.run(["reset", "--hard", "--quiet", "--no-recurse-submodules"], {
        paths: "all",
        attributesFrom: "HEAD",
      });
    } catch (error) {
      const removed = await main.exec(["worktree", "remove", "--force", path]).then(
        (result) => result.code === 0,
        () => false,
      );
      if (removed) throw error;
      const reason = error instanceof Error ? error.message : String(error);
      throw new WorktreeError(
        `${reason}. Moca Studio couldn’t remove the unfinished sandbox at ${path}; delete that folder and start the task again.`,
      );
    }
  }

  private async sandboxGit(workdir: string, mainClone: string): Promise<HardenedGit> {
    const owner = await ownerGitDefaults(this.gitHome);
    return HardenedGit.forSandbox({
      workdir,
      mainClone,
      gitHome: this.gitHome,
      excludesFile: owner.excludesFile,
    });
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
   * outside Moca Studio's own `.moca` folder. The folder itself is only read; the run's sandbox is a
   * worktree under `.moca/worktrees`, like any other.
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
      throw new WorktreeError(
        `${folder} is inside Moca Studio’s own folder; choose a project folder`,
      );
    }
    // That it is a repository's top folder (a real `.git` folder in it) is checked when its
    // HardenedGit is made: Git itself is never run in the owner's folder before that.
    return real;
  }

  private async resolveBase(main: HardenedGit, baseBranch: string): Promise<string> {
    // A run on a local folder starts from whatever the folder has checked out.
    if (baseBranch === "HEAD") {
      return (await main.run(["rev-parse", "--verify", "HEAD^{commit}"])).trim();
    }
    for (const ref of [`refs/heads/${baseBranch}`, `refs/remotes/origin/${baseBranch}`]) {
      if ((await main.exec(["show-ref", "--verify", "--quiet", ref])).code === 0) return ref;
    }
    throw new WorktreeError(`Branch ${baseBranch} does not exist in the main copy`);
  }
}
