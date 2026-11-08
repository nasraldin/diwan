import { randomBytes } from "node:crypto";
import { link, readFile, rename, rm, stat, unlink, writeFile } from "node:fs/promises";

import { z } from "zod";

import { isAlive, startTimeOf } from "./processes.js";
import { ControlPlaneFailure } from "./status.js";

const LockFile = z.object({ pid: z.number().int().positive(), startedAt: z.string() });

/** A lock file that cannot be read as a lock counts as held for this long after its last write. */
const UNREADABLE_GRACE_MS = 10_000;

export interface DataDirLock {
  release(): Promise<void>;
}

const code = (error: unknown): string | undefined => (error as NodeJS.ErrnoException).code;

/** Writes the lock aside, then links it into place: it is never seen half-written. */
async function publish(path: string, body: string): Promise<boolean> {
  const temporary = `${path}.${randomBytes(6).toString("hex")}.new`;
  await writeFile(temporary, body, { mode: 0o600 });
  try {
    await link(temporary, path);
    return true;
  } catch (error) {
    if (code(error) === "EEXIST") return false;
    throw error;
  } finally {
    await rm(temporary, { force: true });
  }
}

/** Whether the lock with this content belongs to a process that is still running. */
async function held(path: string, content: string): Promise<boolean> {
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(content) as unknown;
  } catch {
    // Damaged; judged by its age below.
  }
  const holder = LockFile.safeParse(parsed);
  if (!holder.success) {
    const written = await stat(path).then(
      (info) => info.mtimeMs,
      () => 0,
    );
    return Date.now() - written < UNREADABLE_GRACE_MS;
  }
  if (!isAlive(holder.data.pid)) return false;
  // Alive: the same process only if it started when the lock says (pids are reused). If `ps`
  // cannot say, assume it is the holder rather than take its folder.
  const started = await startTimeOf(holder.data.pid);
  return started === null || started === holder.data.startedAt;
}

/**
 * Takes the data folder for this process, so two control planes never share one Postgres or
 * Temporal store (Electron's single-instance lock only covers one app name and data folder).
 * A lock left by a process that is gone, or whose pid now belongs to a different process (its
 * start time differs), is taken over. The takeover renames the stale file away and checks it
 * was the one judged, so two processes taking over at once cannot both win.
 */
export async function acquireDataDirLock(path: string): Promise<DataDirLock> {
  const startedAt = (await startTimeOf(process.pid)) ?? "";
  const body = JSON.stringify({ pid: process.pid, startedAt });
  for (let attempt = 0; attempt < 5; attempt += 1) {
    let published: boolean;
    try {
      published = await publish(path, body);
    } catch (error) {
      throw new ControlPlaneFailure("data_dir_unwritable", null, "cannot write the lock file", {
        cause: error,
      });
    }
    if (published) {
      return {
        async release() {
          // Only our own lock: a takeover by another process must not be undone.
          const current = await readFile(path, "utf8").catch(() => null);
          if (current === body) await unlink(path).catch(() => undefined);
        },
      };
    }
    const content = await readFile(path, "utf8").catch(() => null);
    if (content === null) continue;
    if (await held(path, content)) {
      throw new ControlPlaneFailure("data_dir_locked", null, "the data folder is in use");
    }
    const aside = `${path}.${randomBytes(6).toString("hex")}.stale`;
    try {
      await rename(path, aside);
    } catch (error) {
      if (code(error) === "ENOENT") continue;
      throw error;
    }
    const moved = await readFile(aside, "utf8").catch(() => null);
    if (moved !== content) {
      // Someone published a fresh lock after we read the stale one: put it back.
      await link(aside, path).catch(() => undefined);
    }
    await rm(aside, { force: true });
  }
  throw new ControlPlaneFailure("data_dir_locked", null, "the lock file keeps changing");
}
