import { execFile } from "node:child_process";
import { realpathSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import type { TestProject } from "vitest/node";

import { parsePsLine } from "./helpers.js";
import {
  type ProcessLine,
  registeredIdentities,
  stopRegistered,
  unregisteredMentions,
} from "./teardown.js";
import { ensureVendored } from "../src/vendor/vendor.js";

declare module "vitest" {
  export interface ProvidedContext {
    /** The pinned, checksum-verified Temporal CLI for this platform. */
    temporalPath: string;
    /**
     * The pinned, checksum-verified Node.js the app ships for the API; empty off macOS, where
     * the Electron e2e does not run.
     */
    vendoredNodePath: string;
    /** Every test data folder lives under this one folder for the run (see teardown). */
    testRoot: string;
  }
}

/** `apps/desktop/vendor`, where `pnpm --filter @diwan/desktop vendor` puts the binaries. */
export const VENDOR_ROOT = fileURLToPath(new URL("../vendor", import.meta.url));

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
 * The integration tests run the real Temporal dev server and the e2e runs the app with its own
 * Node.js, so both are fetched first (once; later runs reuse them). Each download is checked
 * against the SHA-256 pinned in src/vendor/manifest.ts before it is extracted.
 *
 * Teardown is kill-safe and scoped: it stops only processes this run registered (fixtures in
 * the registry, programs with a guard record under the run root), checking each identity (exact
 * command line and start time) before every signal. Anything else that mentions the run folder
 * is only reported, never signalled.
 */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const testRoot = realpathSync(await mkdtemp(join(tmpdir(), "diwan-desktop-test-")));
  const [temporalPath, vendoredNodePath] = await Promise.all([
    ensureVendored(VENDOR_ROOT, "temporal"),
    // The control plane runs its guard (and through it Postgres and the server) with the
    // vendored Node.js on every OS it supports, not only macOS (DIW-889).
    ensureVendored(VENDOR_ROOT, "node"),
  ]);
  project.provide("temporalPath", temporalPath);
  project.provide("vendoredNodePath", vendoredNodePath);
  project.provide("testRoot", testRoot);

  return async () => {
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
    // CI keeps the folder (E2E_KEEP_DATA=1) so a failed run can upload its control-plane logs;
    // the job's temporary folder goes with the job.
    if (process.env["E2E_KEEP_DATA"] !== "1") await rm(testRoot, { recursive: true, force: true });
  };
}
