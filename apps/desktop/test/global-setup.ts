import { execFile } from "node:child_process";
import { realpathSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestProject } from "vitest/node";

import { uninstallNodesUnder } from "./appnode.js";
import { parsePsLine } from "./helpers.js";
import {
  type ProcessLine,
  registeredIdentities,
  stopRegistered,
  unregisteredMentions,
} from "./teardown.js";
declare module "vitest" {
  export interface ProvidedContext {
    /** Every test data folder lives under this one folder for the run (see teardown). */
    testRoot: string;
  }
}

function allProcesses(): Promise<ProcessLine[]> {
  return new Promise((resolve) => {
    execFile(
      "/bin/ps",
      ["-ax", "-o", "pid=,command="],
      { maxBuffer: 16 * 1024 * 1024 },
      (_error, out) => {
        resolve(
          out
            .split("\n")
            .map(parsePsLine)
            .filter((each) => each !== null)
            .filter((each) => each.pid !== process.pid),
        );
      },
    );
  });
}

/**
 * Teardown is kill-safe and scoped: it stops only processes this run registered, checking each
 * identity (exact command line and start time) before every signal. Anything else that mentions
 * the run folder is only reported, never signalled.
 */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const testRoot = realpathSync(await mkdtemp(join(tmpdir(), "diwan-desktop-test-")));
  project.provide("testRoot", testRoot);

  return async () => {
    // DIW-975: quitting Electron leaves each isolated appnode running. Uninstall first so
    // launchd/systemd do not restart what a later SIGTERM would only bounce.
    await uninstallNodesUnder(testRoot);
    // Only what this run registered (fixtures, and programs with a guard record under the
    // root), each signal identity-checked. Nothing found by scanning is ever signalled.
    const registered = await registeredIdentities(testRoot);
    const stopped = await stopRegistered(testRoot);
    if (stopped.length > 0) {
      console.warn(
        `desktop tests left ${String(stopped.length)} registered process(es) running; stopped them: ${stopped
          .map((each) => `${String(each.pid)} (${each.command.slice(0, 80)})`)
          .join(", ")}`,
      );
    }
    const unknown = unregisteredMentions(
      await allProcesses(),
      testRoot,
      new Set(registered.map((each) => each.pid)),
    );
    if (unknown.length > 0) {
      console.warn(
        `processes mention the desktop test folder but were not started by this run's registry; left alone: ${unknown
          .map((each) => String(each.pid))
          .join(", ")}`,
      );
    }
    // CI keeps the folder (E2E_KEEP_DATA=1) so a failed run can upload its node logs;
    // the job's temporary folder goes with the job.
    if (process.env["E2E_KEEP_DATA"] !== "1") await rm(testRoot, { recursive: true, force: true });
  };
}
