import { mkdir, mkdtemp, readdir, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { git, homeWithMainClone, runSpec } from "../test/repo.js";
import { HomeFolder, PathGuardError, WorktreeError } from "./home.js";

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
  it("creates the Diwan folder layout, private to the user", async () => {
    const root = await mkdtemp(join(tmpdir(), "diwan-home-"));
    cleanups.push(() => rm(root, { recursive: true, force: true }));
    const home = await HomeFolder.open(join(root, "Diwan"));
    expect((await readdir(home.internal)).sort()).toEqual(["cache", "logs", "outbox", "worktrees"]);
    expect((await stat(home.internal)).mode & 0o777).toBe(0o700);
    // Opening again reuses it.
    await HomeFolder.open(join(root, "Diwan"));
  });

  it("refuses a path that is a file", async () => {
    const root = await mkdtemp(join(tmpdir(), "diwan-home-"));
    cleanups.push(() => rm(root, { recursive: true, force: true }));
    await writeFile(join(root, "Diwan"), "");
    await expect(HomeFolder.open(join(root, "Diwan"))).rejects.toThrow(/not a folder/);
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

  it("makes each task a worktree under .diwan/worktrees and never touches the main copy", async () => {
    const { home, mainClone } = await setup();
    const headBefore = git(mainClone, "rev-parse", "HEAD");
    const spec = runSpec();
    const worktree = await home.prepareWorktree(spec);
    expect(worktree.path).toBe(
      join(home.root, ".diwan", "worktrees", "ajrly", "AJR-142-refund-rules"),
    );
    expect(worktree.branch).toBe("diwan/AJR-142-refund-rules");
    expect(git(worktree.path, "branch", "--show-current")).toBe("diwan/AJR-142-refund-rules");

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
    git(mainClone, "branch", "diwan/AJR-142-refund-rules");
    const worktree = await home.prepareWorktree(runSpec());
    expect(git(worktree.path, "branch", "--show-current")).toBe("diwan/AJR-142-refund-rules");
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

  it("R4: refuses a symlinked .diwan/worktrees too", async () => {
    const { home, mainClone } = await setup();
    const elsewhere = join(home.root, "elsewhere");
    await mkdir(elsewhere);
    await rm(home.worktrees, { recursive: true });
    await symlink(elsewhere, home.worktrees);
    await expect(home.prepareWorktree(runSpec())).rejects.toThrow(PathGuardError);
    expect(await readdir(elsewhere)).toEqual([]);
    expect(git(mainClone, "status", "--porcelain")).toBe("");
  });
});
