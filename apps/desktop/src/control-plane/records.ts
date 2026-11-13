import type { Dirent } from "node:fs";
import { readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import { readJson } from "./files.js";
import { type ProcessIdentity, isSameProcess, terminateIdentified } from "./processes.js";

/** What the guard publishes with `--record`: never without the start time. */
export const Recorded = z.object({
  pid: z.number().int().positive(),
  startedAt: z.string().min(1),
  command: z.string().min(1),
});
export type Recorded = z.infer<typeof Recorded>;

/** A record's identity, or null when the file is missing or not a complete record. */
export async function readRecord(file: string): Promise<ProcessIdentity | null> {
  const parsed = Recorded.safeParse(await readJson(file));
  return parsed.success ? parsed.data : null;
}

const isRecordName = (file: string, name: string): boolean =>
  file === `${name}.json` || (file.startsWith(`${name}.`) && file.endsWith(".json"));

/** A guard's temporary record: `<record>.<guard pid>.tmp` (guard.ts publish()). */
function isTemporaryRecordName(file: string, name: string): boolean {
  const record = /^(.+)\.\d+\.tmp$/.exec(file)?.[1];
  return record !== undefined && isRecordName(record, name);
}

function entries(dir: string): Promise<Dirent[]> {
  return readdir(dir, { withFileTypes: true }).catch(() => [] as Dirent[]);
}

/**
 * The record files of one part (`<name>.<id>.json`; `<name>.json` from older builds). Only
 * regular files: anything else with a record's name (a folder, a link) is not ours to judge.
 */
export async function recordFiles(dir: string, name: string): Promise<string[]> {
  return (await entries(dir))
    .filter((each) => each.isFile() && isRecordName(each.name, name))
    .map((each) => join(dir, each.name));
}

/**
 * Removes the part's temporary record files last changed before `before`: left by a guard that
 * was killed between writing and renaming. A newer one may be a guard publishing right now.
 */
async function removeStaleTemporaries(dir: string, name: string, before: number): Promise<void> {
  await Promise.all(
    (await entries(dir)).map(async (each) => {
      if (!each.isFile() || !isTemporaryRecordName(each.name, name)) return;
      const file = join(dir, each.name);
      const info = await stat(file).catch(() => null);
      if (info !== null && info.mtimeMs < before) await rm(file, { force: true });
    }),
  );
}

/**
 * After an unclean exit (the app and a guard both killed): goes through every record of `name`
 * in `dir`. A program that is still exactly what its record says and exactly `expectedCommand`
 * (rebuilt from the argv we would start, never trusted from the file) is stopped. A record whose
 * program is gone (or whose pid now runs something else) is removed. A record whose program is
 * still running but is not what we would start is kept and never signalled. A record whose pid
 * runs a process that cannot be shown to be the recorded one (a reused pid, a time-zone change,
 * a failed `ps` read) is removed without a signal: the accepted fail-safe residual (docs/03
 * §2.7a). Temporary record files from before this pass are removed too. Returns the pids it
 * stopped.
 */
export async function reapRecords(
  dir: string,
  name: string,
  expectedCommand: string,
  steps: readonly (readonly [NodeJS.Signals, number])[],
): Promise<number[]> {
  const passStarted = Date.now();
  await removeStaleTemporaries(dir, name, passStarted);
  const stopped = await Promise.all(
    (await recordFiles(dir, name)).map(async (file) => {
      const recorded = await readRecord(file);
      if (recorded !== null && (await isSameProcess(recorded))) {
        if (recorded.command !== expectedCommand) return null;
        await terminateIdentified(recorded, steps);
        await rm(file, { force: true });
        return recorded.pid;
      }
      await rm(file, { force: true });
      return null;
    }),
  );
  return stopped.filter((pid): pid is number => pid !== null);
}
