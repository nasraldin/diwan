import { execFile } from "node:child_process";
import { realpathSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import type { TestProject } from "vitest/node";

import { startTimeOf, terminateIdentified } from "../src/control-plane/processes.js";
import { postgresBinaries } from "../src/control-plane/postgres.js";
import { type ProcessLine, selectLeftovers } from "./teardown.js";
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
      "ps",
      ["-ax", "-o", "pid=,command="],
      { maxBuffer: 16 * 1024 * 1024 },
      (_error, out) => {
        resolve(
          out
            .split("\n")
            .map((line) => /^\s*(\d+)\s+(.*)$/.exec(line))
            .filter((match) => match !== null)
            .map((match) => ({ pid: Number(match[1]), command: match[2] ?? "" }))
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
 * Teardown is kill-safe: whatever a test left running under this run's folder (a test that
 * orphans processes on purpose and then fails, a worker that was killed) is stopped, reported,
 * and the folder removed. The report keeps such leaks visible instead of hiding them.
 */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const testRoot = realpathSync(await mkdtemp(join(tmpdir(), "diwan-desktop-test-")));
  const [temporalPath, vendoredNodePath] = await Promise.all([
    ensureVendored(VENDOR_ROOT, "temporal"),
    process.platform === "darwin" ? ensureVendored(VENDOR_ROOT, "node") : Promise.resolve(""),
  ]);
  project.provide("temporalPath", temporalPath);
  project.provide("vendoredNodePath", vendoredNodePath);
  project.provide("testRoot", testRoot);

  return async () => {
    // Only programs these tests start, with a path argument inside this run's root; each
    // signal re-checks the identity (start time captured now), so no stranger is touched.
    const programs = [process.execPath, postgresBinaries().postgres, temporalPath, "/bin/sh"];
    const leftovers = selectLeftovers(await allProcesses(), testRoot, programs);
    if (leftovers.length > 0) {
      console.warn(
        `desktop tests left ${String(leftovers.length)} process(es) running; stopping them: ${leftovers
          .map((each) => `${String(each.pid)} (${each.program})`)
          .join(", ")}`,
      );
      await Promise.all(
        leftovers.map(async (each) => {
          const identity = { ...each, startedAt: await startTimeOf(each.pid) };
          await terminateIdentified(identity, [["SIGTERM", 5_000]]);
        }),
      );
    }
    await rm(testRoot, { recursive: true, force: true });
  };
}
