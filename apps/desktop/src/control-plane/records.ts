import { rm } from "node:fs/promises";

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

/**
 * After an unclean exit (the app and the guard both killed): stops the program a `--record`
 * file names, but only if the record is for exactly `expectedCommand` (rebuilt from the argv we
 * would start, never trusted from the file) and that pid still runs exactly that command line
 * and started when recorded. Removes the record either way. Returns the pid it stopped, or null.
 */
export async function reapRecorded(
  file: string,
  expectedCommand: string,
  steps: readonly (readonly [NodeJS.Signals, number])[],
): Promise<number | null> {
  const recorded = await readRecord(file);
  let stopped: number | null = null;
  if (
    recorded !== null &&
    recorded.command === expectedCommand &&
    (await isSameProcess(recorded))
  ) {
    await terminateIdentified(recorded, steps);
    stopped = recorded.pid;
  }
  await rm(file, { force: true });
  return stopped;
}
