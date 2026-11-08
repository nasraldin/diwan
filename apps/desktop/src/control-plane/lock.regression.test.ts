import { mkdir, readdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { emptyDataDir } from "../../test/helpers.js";
import { acquireDataDirLock } from "./lock.js";

/**
 * Review finding R1: B and C both saw a stale lock; A took it over; B's late takeover moved
 * A's live lock file aside and C published its own before B put it back, so A and C both held
 * the folder. The lock must not depend on a file that a takeover (or anyone) can move.
 */
describe("data-folder lock (R1 regression)", () => {
  it("a live holder keeps the folder even if its lock file is moved away mid-takeover", async () => {
    const folder = join(await emptyDataDir(), "control-plane");
    await mkdir(folder);
    // A stale lock from a process that is gone.
    await writeFile(join(folder, "lock"), JSON.stringify({ pid: 999_999, startedAt: "gone" }));
    const a = await acquireDataDirLock(folder);
    try {
      // B's late takeover: move whatever lock file is there aside.
      for (const name of await readdir(folder)) {
        await rename(join(folder, name), join(folder, `${name}.aside-by-b`));
      }
      // C arrives now: A is alive and holds the folder, so C must be refused.
      await expect(acquireDataDirLock(folder)).rejects.toMatchObject({ code: "data_dir_locked" });
    } finally {
      await a.release();
    }
    const again = await acquireDataDirLock(folder);
    await again.release();
  });
});
