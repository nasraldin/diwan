import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { RunSpec } from "@repo/contracts";

import { HomeFolder } from "../src/home.js";

import { REAL_GIT } from "./real-git.js";

/** Git with a fixed identity, so tests never depend on the developer's config. */
export function git(cwd: string, ...args: string[]): string {
  return execFileSync(
    REAL_GIT,
    [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "-c",
      "init.defaultBranch=main",
      ...args,
    ],
    {
      cwd,
      encoding: "utf8",
      env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
    },
  ).trim();
}

/** A temporary Moca Studio folder with a main clone of `home/ajrly` holding one commit. */
export async function homeWithMainClone(): Promise<{
  home: HomeFolder;
  mainClone: string;
  cleanup: () => Promise<void>;
}> {
  const root = await mkdtemp(join(tmpdir(), "moca-home-"));
  const home = await HomeFolder.open(join(root, "Moca Studio"));
  const mainClone = home.mainClone("home", "ajrly");
  await mkdir(mainClone, { recursive: true });
  git(mainClone, "init", "--quiet");
  // The checkpoint commit must work where Git has no identity: give the repo none.
  await writeFile(join(mainClone, "README.md"), "# Ajrly\n");
  await writeFile(join(mainClone, "HANDOFF.md"), "# Handoff\n");
  git(mainClone, "add", "--all");
  git(mainClone, "commit", "--quiet", "-m", "Initial commit");
  return { home, mainClone, cleanup: () => rm(root, { recursive: true, force: true }) };
}

export function runSpec(overrides: Partial<RunSpec> = {}): RunSpec {
  return {
    runId: crypto.randomUUID(),
    adapter: "fake",
    providerAccountId: crypto.randomUUID(),
    workspace: "home",
    project: "ajrly",
    taskKey: "AJR-142",
    slug: "refund-rules",
    baseBranch: "main",
    prompt: "Add the refund rules.",
    secrets: [],
    folder: null,
    ...overrides,
  };
}
