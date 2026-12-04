import { appendFile, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import type { ProcessIdentity } from "./processes.js";

const Recorded = z.object({
  pid: z.number().int().positive(),
  startedAt: z.string().min(1),
  command: z.string().min(1),
});

/** The run's registry of processes the test helpers start themselves (fixtures). */
export const registryFile = (root: string): string => join(root, "registry.jsonl");

/** Registers a process a test started, with its full identity, for teardown. */
export async function registerProcess(root: string, identity: ProcessIdentity): Promise<void> {
  await appendFile(registryFile(root), `${JSON.stringify(identity)}\n`, { mode: 0o600 });
}

/**
 * Every process this test run registered: the fixtures in the registry, and every program a
 * guard published a record for under the run root. Looks under both the legacy embedded path
 * (`<folder>/control-plane/run/*.json`) and the node's path (`<folder>/node/data/run/*.json`).
 * A record still there means its program may still be running. Nothing is found by scanning.
 *
 * Prefer {@link uninstallNodesUnder} for DIW-975 nodes: quitting the app leaves the service up,
 * and launchd/systemd would restart a bare kill.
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
      const runDirs = [
        join(root, folder, "control-plane", "run"),
        join(root, folder, "node", "data", "run"),
      ];
      const loaded = await Promise.all(
        runDirs.map(async (runDir) => {
          const records = await readdir(runDir).catch(() => [] as string[]);
          return Promise.all(
            records
              .filter((each) => each.endsWith(".json"))
              .map((name) => readIdentity(join(runDir, name))),
          );
        }),
      );
      return loaded.flat().filter((identity) => identity !== null);
    }),
  );
  identities.push(...fromRecords.flat());
  return identities;
}

async function readIdentity(file: string): Promise<ProcessIdentity | null> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(file, "utf8")) as unknown;
  } catch {
    return null;
  }
  const legacy = Recorded.safeParse(raw);
  if (legacy.success) return legacy.data;
  // node/internal/supervisor Record: command is argv[], start time is Unix ms.
  const node = z
    .object({
      pid: z.number().int().positive(),
      command: z.array(z.string()).min(1),
      startedAtUnixMs: z.number().int().positive(),
    })
    .safeParse(raw);
  if (!node.success) return null;
  return {
    pid: node.data.pid,
    command: node.data.command.join(" "),
    startedAt: String(node.data.startedAtUnixMs),
  };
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
  const { isSameProcess, terminateIdentified } = await import("./processes.js");
  const identities = await registeredIdentities(root);
  const same = await Promise.all(identities.map((identity) => isSameProcess(identity)));
  const running = identities.filter((_, index) => same[index]);
  await Promise.all(running.map((identity) => terminateIdentified(identity, [["SIGTERM", 5_000]])));
  return running;
}
