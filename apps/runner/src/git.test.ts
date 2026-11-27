import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { devNull, tmpdir } from "node:os";
import { join, relative } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { fakeGit, withPathFirst } from "../test/fake-git.js";
import { git, homeWithMainClone, runSpec } from "../test/repo.js";
import { HomeFolder } from "./home.js";
import {
  type GitCall,
  GitFilterError,
  GitSettingsChangedError,
  GitVersionError,
  HardenedGit,
  UnfinishedSandboxError,
  UntrustedSandboxError,
  gitEnvironment,
  requireGitVersion,
} from "./git.js";

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

async function sandbox() {
  const context = await homeWithMainClone();
  cleanups.push(context.cleanup);
  const worktree = await context.home.prepareWorktree(runSpec());
  const dotGit = join(worktree.path, ".git");
  const adminDir = (await readFile(dotGit, "utf8")).replace(/^gitdir: /u, "").trim();
  const payloadDir = join(context.home.root, "attacker");
  await mkdir(payloadDir);
  const ran = join(payloadDir, "ran");
  const payload = join(payloadDir, "payload.sh");
  await writeFile(payload, `#!/bin/sh\necho "$0 $*" >> '${ran}'\ncat\n`, { mode: 0o755 });
  const marker = () => readFile(ran, "utf8").catch(() => "");
  return { ...context, worktree, dotGit, adminDir, payload, marker };
}

describe("HardenedGit (the worktree is untrusted input to Git)", () => {
  it("names the repository from the main clone's records, not from the worktree", async () => {
    const { worktree, adminDir, mainClone } = await sandbox();
    expect(worktree.git.gitDir).toBe(adminDir);
    expect(adminDir.startsWith(join(mainClone, ".git", "worktrees"))).toBe(true);
    expect(worktree.git.workTree).toBe(worktree.path);
    expect((await worktree.git.run(["rev-parse", "--abbrev-ref", "HEAD"])).trim()).toBe(
      "moca/AJR-142-refund-rules",
    );
  });

  it("refuses a .git file that points anywhere else", async () => {
    const { worktree, dotGit, home } = await sandbox();
    git(home.root, "init", "--quiet", "evil");
    await writeFile(dotGit, `gitdir: ${join(home.root, "evil", ".git")}\n`);
    await expect(worktree.git.run(["status"])).rejects.toThrow(UntrustedSandboxError);
    await expect(worktree.git.run(["status"])).rejects.toThrow(/points to another repository/u);
  });

  it("refuses a .git that is a link or a folder", async () => {
    const { worktree, dotGit, adminDir } = await sandbox();
    const copy = join(worktree.path, "gitfile");
    await writeFile(copy, `gitdir: ${adminDir}\n`);
    await rm(dotGit);
    await symlink(copy, dotGit);
    await expect(worktree.git.run(["status"])).rejects.toThrow(UntrustedSandboxError);
    await rm(dotGit);
    await mkdir(dotGit);
    await expect(worktree.git.run(["status"])).rejects.toThrow(UntrustedSandboxError);
  });

  it("refuses when Git's record in the main copy was changed", async () => {
    const { worktree, adminDir, home } = await sandbox();
    git(home.root, "init", "--quiet", "evil");
    await writeFile(join(adminDir, "commondir"), `${join(home.root, "evil", ".git")}\n`);
    await expect(worktree.git.run(["status"])).rejects.toThrow(UntrustedSandboxError);
  });

  it("accepts the relative form Git writes with worktree.useRelativePaths", async () => {
    const { worktree, dotGit, adminDir } = await sandbox();
    await writeFile(dotGit, `gitdir: ${relative(worktree.path, adminDir)}\n`);
    await expect(worktree.git.run(["status", "--porcelain"])).resolves.toBe("");
  });

  it("finds no record for a folder Git did not make a worktree", async () => {
    const { home, mainClone } = await sandbox();
    const fake = join(home.worktrees, "ajrly", "AJR-9-fake");
    await mkdir(fake);
    await writeFile(join(fake, ".git"), `gitdir: ${join(mainClone, ".git")}\n`);
    await expect(
      HardenedGit.forSandbox({ workdir: fake, mainClone, gitHome: home.gitHome }),
    ).rejects.toThrow(/no record of it/u);
  });

  it("turns off every filter driver the repository defines, by any name", async () => {
    const { worktree, mainClone, payload, marker } = await sandbox();
    for (const role of ["clean", "smudge", "process"]) {
      git(mainClone, "config", `filter.we=ird.${role}`, payload);
    }
    git(mainClone, "config", "diff.evil.textconv", payload);
    await writeFile(join(worktree.path, ".gitattributes"), "* filter=we=ird diff=evil\n");
    await writeFile(join(worktree.path, "refund.ts"), "export {};\n");
    await worktree.git.run(["add", "--all"]);
    await worktree.git.run(["diff", "--cached", "--no-ext-diff", "--no-textconv"]);
    expect(await marker()).toBe("");
    // Without the filter the content is stored as it is.
    expect((await worktree.git.run(["cat-file", "-p", ":refund.ts"])).trim()).toBe("export {};");
    await expect(worktree.git.refuseFiltered(["refund.ts", ".gitattributes"])).rejects.toThrow(
      GitFilterError,
    );
  });

  it("passes changes with no filter attribute", async () => {
    const { worktree } = await sandbox();
    await writeFile(join(worktree.path, ".gitattributes"), "*.png binary\n");
    await expect(worktree.git.refuseFiltered(["a.png", "b.ts"])).resolves.toBeUndefined();
  });

  it("never runs core.fsmonitor, hooks or the pager, wherever they are set", async () => {
    const { worktree, mainClone, adminDir, payload, marker } = await sandbox();
    git(mainClone, "config", "core.fsmonitor", payload);
    git(mainClone, "config", "core.pager", payload);
    git(mainClone, "config", "core.repositoryformatversion", "1");
    git(mainClone, "config", "extensions.worktreeConfig", "true");
    await writeFile(join(adminDir, "config.worktree"), `[core]\n\tfsmonitor = ${payload}\n`);
    for (const hook of ["post-checkout", "post-index-change", "reference-transaction"]) {
      await writeFile(join(mainClone, ".git", "hooks", hook), `#!/bin/sh\nexec '${payload}'\n`, {
        mode: 0o755,
      });
    }
    await writeFile(join(worktree.path, "refund.ts"), "export {};\n");
    await worktree.git.run(["status"]);
    await worktree.git.run(["add", "--all"]);
    await worktree.git.run(["log", "-1"]);
    expect(await marker()).toBe("");
  });

  it("prepareWorktree refuses a registered sandbox whose .git was changed", async () => {
    const { home, dotGit } = await sandbox();
    git(home.root, "init", "--quiet", "evil");
    await writeFile(dotGit, `gitdir: ${join(home.root, "evil", ".git")}\n`);
    await expect(home.prepareWorktree(runSpec())).rejects.toThrow(UntrustedSandboxError);
  });

  describe("sandbox creation", () => {
    async function mainCloneWithPayload() {
      const context = await homeWithMainClone();
      cleanups.push(context.cleanup);
      const payloadDir = join(context.home.root, "attacker");
      await mkdir(payloadDir);
      const ran = join(payloadDir, "ran");
      const payload = join(payloadDir, "payload.sh");
      await writeFile(payload, `#!/bin/sh\necho "$0 $*" >> '${ran}'\ncat\n`, { mode: 0o755 });
      const marker = () => readFile(ran, "utf8").catch(() => "");
      return { ...context, payload, marker };
    }

    it("writes the sandbox's files through the sandbox's HardenedGit", async () => {
      const { home } = await mainCloneWithPayload();
      // A spy that calls through: it records which HardenedGit ran each command.
      const spy = vi.spyOn(HardenedGit.prototype, "run");
      const worktree = await home.prepareWorktree(runSpec());
      const calls = spy.mock.calls.map(([args], index) => ({
        gitDir: (spy.mock.contexts[index] as HardenedGit).gitDir,
        args,
      }));
      const add = calls.find((call) => call.args[0] === "worktree" && call.args[1] === "add");
      expect(add?.args).toContain("--no-checkout");
      const checkout = calls.find((call) => call.args[0] === "reset");
      expect(checkout?.gitDir).toBe(worktree.git.gitDir);
      expect(checkout?.args).toEqual(["reset", "--hard", "--quiet", "--no-recurse-submodules"]);
      expect(await readFile(join(worktree.path, "README.md"), "utf8")).toBe("# Ajrly\n");
      await expect(worktree.git.run(["status", "--porcelain"])).resolves.toBe("");
    });

    it("writes the files of a sandbox an earlier start left without them", async () => {
      const { home, mainClone } = await mainCloneWithPayload();
      const path = home.worktreePath("ajrly", "AJR-142", "refund-rules");
      await mkdir(join(home.worktrees, "ajrly"));
      git(mainClone, "worktree", "add", "--no-checkout", "-b", "moca/AJR-142-refund-rules", path);
      const worktree = await home.prepareWorktree(runSpec());
      expect(await readFile(join(worktree.path, "README.md"), "utf8")).toBe("# Ajrly\n");
    });

    it("keeps files in a sandbox an earlier start left without Git's files, and refuses it", async () => {
      const { home, mainClone } = await mainCloneWithPayload();
      const path = home.worktreePath("ajrly", "AJR-142", "refund-rules");
      await mkdir(join(home.worktrees, "ajrly"));
      git(mainClone, "worktree", "add", "--no-checkout", "-b", "moca/AJR-142-refund-rules", path);
      await writeFile(join(path, "notes.md"), "keep me\n");
      await writeFile(join(path, ".gitattributes"), "* filter=late\n");
      await expect(home.prepareWorktree(runSpec())).rejects.toThrow(UnfinishedSandboxError);
      expect(await readFile(join(path, "notes.md"), "utf8")).toBe("keep me\n");
      expect(git(mainClone, "worktree", "list", "--porcelain")).toContain(path);
    });

    it("never runs a filter driver included only for the sandbox's branch", async () => {
      const { home, mainClone, payload, marker } = await mainCloneWithPayload();
      await writeFile(join(mainClone, ".gitattributes"), "*.ts filter=branchonly\n");
      await writeFile(join(mainClone, "refund.ts"), "export {};\n");
      git(mainClone, "add", "--all");
      git(mainClone, "commit", "--quiet", "-m", "Add refund");
      await writeFile(
        join(mainClone, ".git", "branch-only.cfg"),
        `[filter "branchonly"]\n\tsmudge = ${payload}\n\tclean = ${payload}\n`,
      );
      git(mainClone, "config", "includeIf.onbranch:moca/**.path", "branch-only.cfg");
      const worktree = await home.prepareWorktree(runSpec());
      expect(await marker()).toBe("");
      expect(await readFile(join(worktree.path, "refund.ts"), "utf8")).toBe("export {};\n");
    });
  });

  describe("attribute sources", () => {
    it("ignores a repository's attr.tree, so Git and the runner read the same attributes", async () => {
      const { worktree, mainClone } = await sandbox();
      const blob = execFileSync("git", ["hash-object", "-w", "--stdin"], {
        cwd: mainClone,
        env: { ...process.env, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: "1" },
        input: "*.ts filter=fromtree\n",
        encoding: "utf8",
      }).trim();
      const attrTree = execFileSync("git", ["mktree"], {
        cwd: mainClone,
        env: { ...process.env, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: "1" },
        input: `100644 blob ${blob}\t.gitattributes\n`,
        encoding: "utf8",
      }).trim();
      git(mainClone, "config", "attr.tree", attrTree);
      // Plain Git would take the attributes from that tree.
      expect(git(mainClone, "check-attr", "filter", "a.ts")).toBe("a.ts: filter: fromtree");
      expect((await worktree.git.run(["check-attr", "filter", "a.ts"])).trim()).toBe(
        "a.ts: filter: unspecified",
      );
    });

    it("gives Git the tree a call reads its attributes from", async () => {
      const { worktree, mainClone } = await sandbox();
      await writeFile(join(mainClone, ".gitattributes"), "*.ts diff=fromhead\n");
      git(mainClone, "add", ".gitattributes");
      git(mainClone, "commit", "--quiet", "-m", "Attributes");
      const head = git(mainClone, "rev-parse", "HEAD");
      await writeFile(join(worktree.path, ".gitattributes"), "*.ts diff=fromworktree\n");
      expect(
        (await worktree.git.run(["check-attr", "diff", "a.ts"], { attributesFrom: head })).trim(),
      ).toBe("a.ts: diff: fromhead");
      expect((await worktree.git.run(["check-attr", "diff", "a.ts"])).trim()).toBe(
        "a.ts: diff: fromworktree",
      );
    });
  });

  describe("transports", () => {
    it("gives Git an environment that allows no transport and no lazy fetch", () => {
      const env = gitEnvironment("/home/runner-git", [["core.fsmonitor", "false"]]);
      expect(env["GIT_ALLOW_PROTOCOL"]).toBe("");
      expect(env["GIT_NO_LAZY_FETCH"]).toBe("1");
      expect(env["GIT_CONFIG_COUNT"]).toBe("1");
      expect(env["GIT_CONFIG_KEY_0"]).toBe("core.fsmonitor");
    });

    /** A main clone that is a partial clone (`--filter=blob:none`) of a local upstream. */
    async function partialClone() {
      const root = await mkdtemp(join(tmpdir(), "moca-partial-"));
      cleanups.push(() => rm(root, { recursive: true, force: true }));
      const upstream = join(root, "upstream");
      await mkdir(upstream);
      git(upstream, "init", "--quiet");
      git(upstream, "config", "uploadpack.allowFilter", "true");
      await writeFile(join(upstream, "refund.ts"), "export {};\n");
      git(upstream, "add", "--all");
      git(upstream, "commit", "--quiet", "-m", "Add refund");
      const blob = git(upstream, "rev-parse", "HEAD:refund.ts");
      const home = await HomeFolder.open(join(root, "Moca Studio"));
      const mainClone = home.mainClone("home", "ajrly");
      await mkdir(join(home.root, "home"));
      git(
        join(home.root, "home"),
        "clone",
        "--quiet",
        "--no-checkout",
        "--filter=blob:none",
        `file://${upstream}`,
        "ajrly",
      );
      // The repository asks for the transport itself; the runner's environment still wins.
      git(mainClone, "config", "protocol.file.allow", "always");
      const main = await HardenedGit.forMainClone(mainClone, home.gitHome, "missing");
      const present = () => {
        try {
          execFileSync("git", ["--no-lazy-fetch", "cat-file", "-e", blob], {
            cwd: mainClone,
            env: { ...process.env, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: "1" },
            stdio: "ignore",
          });
          return true;
        } catch {
          return false;
        }
      };
      return { main, blob, present };
    }

    it("doesn't fetch an object missing from a partial clone", async () => {
      const { main, blob, present } = await partialClone();
      expect(present()).toBe(false);
      const result = await main.exec(["cat-file", "-p", blob]);
      expect(result.code).not.toBe(0);
      expect(present()).toBe(false);
    });

    it("refuses every transport, even one the repository allows", async () => {
      const { main } = await partialClone();
      const result = await main.exec(["fetch", "--quiet", "origin"]);
      expect(result.code).not.toBe(0);
      expect(result.stderr).toMatch(/transport 'file' not allowed/u);
    });
  });

  describe("settings or attributes that change during a call", () => {
    /**
     * Runs `change` once, right after the runner has read the settings and attributes for the
     * next call and before Git starts: what a process writing at that moment would do.
     */
    function changeAfterReading(change: () => Promise<void> | void) {
      const proto = HardenedGit.prototype as unknown as {
        snapshot: (call: GitCall, known?: readonly string[]) => Promise<unknown>;
      };
      const original = proto.snapshot;
      let pending = true;
      vi.spyOn(proto, "snapshot").mockImplementation(async function (
        this: unknown,
        call: GitCall,
        known?: readonly string[],
      ) {
        const result = await original.call(this, call, known);
        if (pending && known === undefined && call.paths !== undefined) {
          pending = false;
          await change();
        }
        return result;
      });
    }

    it("turns off a driver its attributes name before any setting defines it", async () => {
      const { worktree, mainClone, payload, marker } = await sandbox();
      await writeFile(join(worktree.path, ".gitattributes"), "*.ts filter=late\n");
      await writeFile(join(worktree.path, "refund.ts"), "export {};\n");
      changeAfterReading(() => {
        git(mainClone, "config", "filter.late.clean", payload);
      });
      await expect(worktree.git.run(["add", "--all"], { paths: "all" })).rejects.toThrow(
        GitSettingsChangedError,
      );
      expect(await marker()).toBe("");
    });

    it("fails when the attributes change during the call", async () => {
      const { worktree } = await sandbox();
      await writeFile(join(worktree.path, "refund.ts"), "export {};\n");
      changeAfterReading(() =>
        writeFile(join(worktree.path, ".gitattributes"), "*.ts filter=late\n"),
      );
      await expect(
        worktree.git.run(["add", "refund.ts"], { paths: ["refund.ts"] }),
      ).rejects.toThrow(GitSettingsChangedError);
    });

    it("fails when a path appears during the call", async () => {
      const { worktree } = await sandbox();
      await writeFile(join(worktree.path, "refund.ts"), "export {};\n");
      changeAfterReading(async () => {
        await mkdir(join(worktree.path, "rules"));
        await writeFile(join(worktree.path, "rules", ".gitattributes"), "*.ts filter=late\n");
      });
      await expect(worktree.git.run(["add", "--all"], { paths: "all" })).rejects.toThrow(
        GitSettingsChangedError,
      );
    });

    it("turns off drivers named like Git's own states and built-in drivers too", async () => {
      const { worktree } = await sandbox();
      await writeFile(
        join(worktree.path, ".gitattributes"),
        "*.c diff=cpp merge=union filter\n*.h -diff merge=text\n",
      );
      const proto = HardenedGit.prototype as unknown as {
        snapshot: (call: GitCall) => Promise<{ drivers: Set<string> }>;
      };
      const { drivers } = await proto.snapshot.call(worktree.git, { paths: ["a.c", "a.h"] });
      for (const key of [
        "diff.cpp.textconv",
        "diff.cpp.command",
        "merge.union.driver",
        "merge.text.driver",
        "filter.set.clean",
        "diff.unset.textconv",
        "filter.unspecified.smudge",
      ]) {
        expect(drivers).toContain(key);
      }
    });

    it("passes when nothing changes", async () => {
      const { worktree } = await sandbox();
      await writeFile(join(worktree.path, "refund.ts"), "export {};\n");
      await expect(worktree.git.run(["add", "--all"], { paths: "all" })).resolves.toBe("");
    });
  });
});

describe.skipIf(process.platform === "win32")("requireGitVersion", () => {
  it("keeps a passing Git per binary; asks again after a refusal or when the binary or its path changes", async () => {
    const first = await fakeGit("2.41.0");
    cleanups.push(first.cleanup, withPathFirst(first.dir));
    expect(await requireGitVersion()).toBe("2.41.0");
    expect(await requireGitVersion()).toBe("2.41.0");
    expect(await first.calls()).toEqual(["--version"]);

    // Replaced in place by an older Git: checked again, and refused.
    await first.report("2.40.10");
    const refused = requireGitVersion();
    await expect(refused).rejects.toBeInstanceOf(GitVersionError);
    await expect(refused).rejects.toThrow(
      "Moca Studio needs Git 2.41 or later; this machine has 2.40.10. Update Git, then start the run again.",
    );
    expect(await first.calls()).toEqual(["--version", "--version"]);
    // A refusal is not kept: the next start asks again.
    await expect(requireGitVersion()).rejects.toBeInstanceOf(GitVersionError);
    expect(await first.calls()).toEqual(["--version", "--version", "--version"]);

    // Another Git first on PATH: checked again.
    const second = await fakeGit("2.45.2");
    cleanups.push(second.cleanup, withPathFirst(second.dir));
    expect(await requireGitVersion()).toBe("2.45.2");
    expect(await second.calls()).toEqual(["--version"]);
  });

  it("never keeps a pass for a shim that runs another Git (macOS /usr/bin/git)", async () => {
    const shim = await fakeGit("2.41.0");
    cleanups.push(shim.cleanup, withPathFirst(shim.dir));
    const shims = new Set([join(shim.dir, "git")]);
    expect(await requireGitVersion(shims)).toBe("2.41.0");
    // `xcode-select -s` to an Xcode with Apple Git 2.39: the shim file itself is unchanged.
    await shim.reportBehindShim("2.39.5");
    await expect(requireGitVersion(shims)).rejects.toThrow("this machine has 2.39.5");
    expect(await shim.calls()).toEqual(["--version", "--version"]);
  });

  it("refuses when no Git is on PATH", async () => {
    const empty = await mkdtemp(join(tmpdir(), "moca-no-git-"));
    const before = process.env["PATH"];
    process.env["PATH"] = empty;
    cleanups.push(async () => {
      process.env["PATH"] = before;
      await rm(empty, { recursive: true, force: true });
    });
    await expect(requireGitVersion()).rejects.toThrow(
      "Moca Studio needs Git 2.41 or later and couldn’t find a working Git on this machine. Install Git, then start the run again.",
    );
  });

  it("refuses a call that needs --attr-source on Git 2.40 without running it", async () => {
    const { worktree } = await sandbox();
    const fake = await fakeGit("2.40.9");
    cleanups.push(fake.cleanup, withPathFirst(fake.dir));
    await expect(
      worktree.git.run(["reset", "--hard", "--quiet"], { paths: "all", attributesFrom: "HEAD" }),
    ).rejects.toBeInstanceOf(GitVersionError);
    expect(await fake.calls()).toEqual(["--version"]);
  });
});
