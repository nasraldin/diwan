import {
  mkdir,
  mkdtemp,
  readdir,
  realpath as realpathOf,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { git, homeWithMainClone, runSpec } from "../test/repo.js";
import { BranchExistsError, HomeFolder, PathGuardError, WorktreeError } from "./home.js";

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

async function setup() {
  const context = await homeWithMainClone();
  cleanups.push(context.cleanup);
  return context;
}

describe("HomeFolder (FR-54)", () => {
  it("creates the Moca Studio folder layout, private to the user", async () => {
    const root = await mkdtemp(join(tmpdir(), "moca-home-"));
    cleanups.push(() => rm(root, { recursive: true, force: true }));
    const home = await HomeFolder.open(join(root, "Moca Studio"));
    expect((await readdir(home.internal)).sort()).toEqual(["cache", "logs", "outbox", "worktrees"]);
    expect((await stat(home.internal)).mode & 0o777).toBe(0o700);
    // Opening again reuses it.
    await HomeFolder.open(join(root, "Moca Studio"));
  });

  it("refuses a path that is a file", async () => {
    const root = await mkdtemp(join(tmpdir(), "moca-home-"));
    cleanups.push(() => rm(root, { recursive: true, force: true }));
    await writeFile(join(root, "Moca Studio"), "");
    await expect(HomeFolder.open(join(root, "Moca Studio"))).rejects.toThrow(/not a folder/);
  });

  it("keeps machine.json without secrets, written atomically", async () => {
    const { home } = await setup();
    expect(await home.readMachine()).toBeNull();
    const machine = {
      version: 1 as const,
      runnerId: crypto.randomUUID(),
      name: "MacBook",
      serverUrl: "http://127.0.0.1:4310",
      keyStore: "keychain" as const,
      keyId: "key-abc",
      enrolledAt: new Date().toISOString(),
    };
    await home.writeMachine(machine);
    expect(await home.readMachine()).toEqual(machine);
  });

  it("makes each task a worktree under .moca/worktrees and never touches the main copy", async () => {
    const { home, mainClone } = await setup();
    const headBefore = git(mainClone, "rev-parse", "HEAD");
    const spec = runSpec();
    const worktree = await home.prepareWorktree(spec);
    expect(worktree.path).toBe(
      join(home.root, ".moca", "worktrees", "ajrly", "AJR-142-refund-rules"),
    );
    expect(worktree.branch).toBe("moca/AJR-142-refund-rules");
    expect(git(worktree.path, "branch", "--show-current")).toBe("moca/AJR-142-refund-rules");

    // An agent works in the sandbox …
    await writeFile(join(worktree.path, "refund.ts"), "export {};\n");
    git(worktree.path, "add", "--all");
    git(worktree.path, "commit", "--quiet", "-m", "work");
    // … and the main copy stays on main, clean, at the same commit.
    expect(git(mainClone, "branch", "--show-current")).toBe("main");
    expect(git(mainClone, "status", "--porcelain")).toBe("");
    expect(git(mainClone, "rev-parse", "HEAD")).toBe(headBefore);

    // The same task again reuses its sandbox and branch.
    const again = await home.prepareWorktree(spec);
    expect(again.path).toBe(worktree.path);
    expect(git(again.path, "log", "-1", "--format=%s")).toBe("work");
  });

  it("continues an existing task branch whose sandbox was removed", async () => {
    const { home, mainClone } = await setup();
    git(mainClone, "branch", "moca/AJR-142-refund-rules");
    const worktree = await home.prepareWorktree(runSpec());
    expect(git(worktree.path, "branch", "--show-current")).toBe("moca/AJR-142-refund-rules");
  });

  it("explains a missing main copy or base branch", async () => {
    const { home } = await setup();
    await expect(home.prepareWorktree(runSpec({ project: "auvra" }))).rejects.toThrow(
      WorktreeError,
    );
    await expect(home.prepareWorktree(runSpec({ baseBranch: "develop" }))).rejects.toThrow(
      /develop does not exist/,
    );
  });

  it("guards paths: only sandboxes pass, links into the main copy do not", async () => {
    const { home, mainClone } = await setup();
    const worktree = await home.prepareWorktree(runSpec());
    await expect(home.assertSandbox(worktree.path)).resolves.toBe(worktree.path);
    await expect(home.assertSandbox(join(worktree.path, "README.md"))).resolves.toContain(
      "AJR-142",
    );
    for (const outside of [mainClone, home.root, home.worktrees, join(home.worktrees, "ajrly")]) {
      await expect(home.assertSandbox(outside)).rejects.toThrow(PathGuardError);
    }
    const link = join(home.worktrees, "ajrly", "AJR-9-sneaky");
    await symlink(mainClone, link);
    await expect(home.assertSandbox(link)).rejects.toThrow(PathGuardError);
  });

  it("R4: never writes through a symlinked project folder into the main copy", async () => {
    const { home, mainClone } = await setup();
    const before = (await readdir(mainClone)).sort();
    const worktreesBefore = git(mainClone, "worktree", "list", "--porcelain");
    await mkdir(home.worktrees, { recursive: true });
    await symlink(mainClone, join(home.worktrees, "ajrly"));
    await expect(home.prepareWorktree(runSpec())).rejects.toThrow(PathGuardError);
    expect((await readdir(mainClone)).sort()).toEqual(before);
    expect(git(mainClone, "worktree", "list", "--porcelain")).toBe(worktreesBefore);
    expect(git(mainClone, "status", "--porcelain")).toBe("");
  });

  it("R4: refuses a symlinked .moca/worktrees too", async () => {
    const { home, mainClone } = await setup();
    const elsewhere = join(home.root, "elsewhere");
    await mkdir(elsewhere);
    await rm(home.worktrees, { recursive: true });
    await symlink(elsewhere, home.worktrees);
    await expect(home.prepareWorktree(runSpec())).rejects.toThrow(PathGuardError);
    expect(await readdir(elsewhere)).toEqual([]);
    expect(git(mainClone, "status", "--porcelain")).toBe("");
  });

  describe("a run on a local folder", () => {
    async function localRepo(): Promise<string> {
      const root = await mkdtemp(join(tmpdir(), "moca-local-"));
      cleanups.push(() => rm(root, { recursive: true, force: true }));
      const folder = join(root, "my project");
      await mkdir(folder);
      git(folder, "init", "--quiet");
      await writeFile(join(folder, "README.md"), "# Mine\n");
      git(folder, "add", "--all");
      git(folder, "commit", "--quiet", "-m", "Initial commit");
      return folder;
    }

    it("uses the folder as the main clone and works in a sandbox, never in the folder", async () => {
      const { home } = await setup();
      const folder = await localRepo();
      const headBefore = git(folder, "rev-parse", "HEAD");
      const worktree = await home.prepareWorktree(
        runSpec({ workspace: "local", project: "my-project", folder, baseBranch: "HEAD" }),
      );
      expect(worktree.mainClone).toBe(await realpathOf(folder));
      expect(worktree.path).toBe(join(home.worktrees, "my-project", "AJR-142-refund-rules"));
      expect(git(worktree.path, "rev-parse", "--abbrev-ref", "HEAD")).toBe(
        "moca/AJR-142-refund-rules",
      );
      expect(git(folder, "rev-parse", "HEAD")).toBe(headBefore);
      expect(git(folder, "status", "--porcelain")).toBe("");
    });

    it("refuses a folder that is missing, not a repository's top, or inside .moca", async () => {
      const { home } = await setup();
      const folder = await localRepo();
      await mkdir(join(folder, "sub"));
      const attempt = (path: string) =>
        home.prepareWorktree(runSpec({ workspace: "local", project: "p", folder: path }));
      await expect(attempt(join(folder, "nope"))).rejects.toThrow(WorktreeError);
      await expect(attempt(join(folder, "sub"))).rejects.toThrow(/top folder of a git repository/);
      await expect(attempt(home.worktrees)).rejects.toThrow(/inside Moca Studio/);
      const plain = await mkdtemp(join(tmpdir(), "moca-plain-"));
      cleanups.push(() => rm(plain, { recursive: true, force: true }));
      await expect(attempt(plain)).rejects.toThrow(/git repository/);
    });

    it("treats a folder named ..x inside .moca as inside (path semantics, not a prefix)", async () => {
      const { home } = await setup();
      const sneaky = join(home.internal, "..x");
      await mkdir(sneaky);
      git(sneaky, "init", "--quiet");
      await expect(
        home.prepareWorktree(runSpec({ workspace: "local", project: "p", folder: sneaky })),
      ).rejects.toThrow(/inside Moca Studio/);
    });

    it("refuses a new run whose branch already exists instead of continuing it", async () => {
      const { home } = await setup();
      const folder = await localRepo();
      // An earlier run with the same key (the server's data was reset since).
      git(folder, "branch", "moca/AJR-142-refund-rules");
      const spec = runSpec({ workspace: "local", project: "p", folder, baseBranch: "HEAD" });
      await expect(home.prepareWorktree({ ...spec, newBranch: true })).rejects.toThrow(
        BranchExistsError,
      );
      // A continuation of the task still picks its branch up.
      const worktree = await home.prepareWorktree(spec);
      expect(git(worktree.path, "branch", "--show-current")).toBe("moca/AJR-142-refund-rules");
      // And a new run never reuses the sandbox either.
      await expect(home.prepareWorktree({ ...spec, newBranch: true })).rejects.toThrow(
        BranchExistsError,
      );
    });
  });
});
