import { appendFile, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

import type { ProcessIdentity } from "../src/control-plane/processes.js";
import { Recorded, readRecord } from "../src/control-plane/records.js";

/** The run's registry of processes the test helpers start themselves (fixtures). */
export const registryFile = (root: string): string => join(root, "registry.jsonl");

/** Registers a process a test started, with its full identity, for teardown. */
export async function registerProcess(root: string, identity: ProcessIdentity): Promise<void> {
  await appendFile(registryFile(root), `${JSON.stringify(identity)}\n`, { mode: 0o600 });
}

/**
 * Every process this test run registered: the fixtures in the registry, and every program a
 * guard published a record for under the run root (`<folder>/control-plane/run/*.json`; a record
 * still there means its program may still be running). Nothing is found by scanning.
 */
export async function registeredIdentities(root: string): Promise<ProcessIdentity[]> {
  const identities: ProcessIdentity[] = [];
  const registry = await readFile(registryFile(root), "utf8").catch(() => "");
  for (const line of registry.split("\n")) {
    if (line.trim() === "") continue;
    const parsed = Recorded.safeParse(JSON.parse(line) as unknown);
    if (parsed.success) identities.push(parsed.data);
  }
  const folders = await readdir(root).catch(() => [] as string[]);
  const fromRecords = await Promise.all(
    folders.map(async (folder) => {
      const runDir = join(root, folder, "control-plane", "run");
      const records = await readdir(runDir).catch(() => [] as string[]);
      const loaded = await Promise.all(
        records
          .filter((each) => each.endsWith(".json"))
          .map((name) => readRecord(join(runDir, name))),
      );
      return loaded.filter((identity) => identity !== null);
    }),
  );
  identities.push(...fromRecords.flat());
  return identities;
}

export interface ProcessLine {
  pid: number;
  command: string;
}

/** Report only: processes mentioning the run root that nobody registered. Never signalled. */
export function unregisteredMentions(
  lines: readonly ProcessLine[],
  root: string,
  registered: ReadonlySet<number>,
): ProcessLine[] {
  return lines.filter((line) => line.command.includes(root) && !registered.has(line.pid));
}

/**
 * Stops every registered process still running (identity re-checked before each signal) and
 * returns them; never signals anything it did not find in the registry or a guard record.
 */
export async function stopRegistered(root: string): Promise<ProcessIdentity[]> {
  const { isSameProcess, terminateIdentified } = await import("../src/control-plane/processes.js");
  const identities = await registeredIdentities(root);
  const same = await Promise.all(identities.map((identity) => isSameProcess(identity)));
  const running = identities.filter((_, index) => same[index]);
  await Promise.all(running.map((identity) => terminateIdentified(identity, [["SIGTERM", 5_000]])));
  return running;
}
