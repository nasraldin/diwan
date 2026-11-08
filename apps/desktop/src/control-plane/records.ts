import { readdir, rm } from "node:fs/promises";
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

/** The record files of one part (`<name>.<id>.json`; `<name>.json` from older builds). */
export async function recordFiles(dir: string, name: string): Promise<string[]> {
  const names = await readdir(dir).catch(() => [] as string[]);
  return names
    .filter(
      (each) => each === `${name}.json` || (each.startsWith(`${name}.`) && each.endsWith(".json")),
    )
    .map((each) => join(dir, each));
}

/**
 * After an unclean exit (the app and a guard both killed): goes through every record of `name`
 * in `dir`. A program that is still exactly what its record says and exactly `expectedCommand`
 * (rebuilt from the argv we would start, never trusted from the file) is stopped. A record whose
 * program is gone (or whose pid now runs something else) is removed. A record whose program is
 * still running but is not what we would start is kept and never signalled. Returns the pids
 * it stopped.
 */
export async function reapRecords(
  dir: string,
  name: string,
  expectedCommand: string,
  steps: readonly (readonly [NodeJS.Signals, number])[],
): Promise<number[]> {
  const stopped: number[] = [];
  for (const file of await recordFiles(dir, name)) {
    const recorded = await readRecord(file);
    if (recorded !== null && (await isSameProcess(recorded))) {
      if (recorded.command !== expectedCommand) continue;
      await terminateIdentified(recorded, steps);
      stopped.push(recorded.pid);
    }
    await rm(file, { force: true });
  }
  return stopped;
}
