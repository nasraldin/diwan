import { readFile, unlink, writeFile } from "node:fs/promises";

import { z } from "zod";

import { readJson } from "./files.js";
import { isAlive, startTimeOf } from "./processes.js";
import { ControlPlaneFailure } from "./status.js";

const LockFile = z.object({ pid: z.number().int().positive(), startedAt: z.string() });

export interface DataDirLock {
  release(): Promise<void>;
}

/**
 * Takes the data folder for this process, so two control planes never share one Postgres or
 * Temporal store (Electron's single-instance lock only covers one app name and data folder).
 * A lock left by a process that is gone, or whose pid now belongs to a different process (its
 * start time differs), is taken over.
 */
export async function acquireDataDirLock(path: string): Promise<DataDirLock> {
  const startedAt = (await startTimeOf(process.pid)) ?? "";
  const body = JSON.stringify({ pid: process.pid, startedAt });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await writeFile(path, body, { flag: "wx", mode: 0o600 });
      return {
        async release() {
          // Only our own lock: a stale-lock takeover by another process must not be undone.
          const current = await readFile(path, "utf8").catch(() => null);
          if (current === body) await unlink(path).catch(() => undefined);
        },
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
        throw new ControlPlaneFailure("data_dir_unwritable", null, "cannot write the lock file", {
          cause: error,
        });
      }
    }
    const holder = LockFile.safeParse(await readJson(path));
    if (holder.success && isAlive(holder.data.pid)) {
      const holderStart = await startTimeOf(holder.data.pid);
      if (holderStart !== null && holderStart === holder.data.startedAt) {
        throw new ControlPlaneFailure(
          "data_dir_locked",
          null,
          `the data folder is in use by process ${String(holder.data.pid)}`,
        );
      }
    }
    await unlink(path).catch(() => undefined);
  }
  throw new ControlPlaneFailure("data_dir_locked", null, "the lock file keeps reappearing");
}
