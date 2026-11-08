import { rm } from "node:fs/promises";

import { z } from "zod";

import { readJson } from "./files.js";
import { type ProcessIdentity, isSameProcess, terminateIdentified } from "./processes.js";

/** What the guard (pid) and then the app (start time) write to a `--record` file. */
const Recorded = z.object({
  pid: z.number().int().positive(),
  startedAt: z.string().nullable().optional(),
});

/**
 * After an unclean exit (the app and the guard both killed): stops the program a `--record`
 * file names, but only if that pid still runs `program` with `marker` (and started when
 * recorded, if the start time got written). Removes the record either way. Returns the pid it
 * stopped, or null.
 */
export async function reapRecorded(
  file: string,
  program: string,
  marker: string,
  steps: readonly (readonly [NodeJS.Signals, number])[],
): Promise<number | null> {
  const recorded = Recorded.safeParse(await readJson(file));
  let stopped: number | null = null;
  if (recorded.success) {
    const identity: ProcessIdentity = {
      pid: recorded.data.pid,
      program,
      marker,
      startedAt: recorded.data.startedAt ?? null,
    };
    if (await isSameProcess(identity)) {
      await terminateIdentified(identity, steps);
      stopped = identity.pid;
    }
  }
  await rm(file, { force: true });
  return stopped;
}
