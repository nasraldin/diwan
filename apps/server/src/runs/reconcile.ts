import { ENDED_RUN_STATES } from "@diwan/contracts";
import { and, eq, inArray } from "drizzle-orm";

import type { Executor } from "../db/client.js";
import { runs } from "../db/schema.js";
import type { EventLog } from "../events/log.js";
import type { RunStore } from "./store.js";

/**
 * A machine said hello with the runs it still has (docs/03 §2.4). Each run the server still
 * expects there, whose last event has not come in, and that the machine does not have:
 * - an active run becomes paused (`machine_lost`): the machine restarted or was reset without it,
 *   so it is resumable from its last checkpoint instead of showing Running forever;
 * - a run the owner already paused just has its machine marked done, so it can be resumed.
 * Events the machine still holds (it replays them after its hello) apply on top, so a
 * `paused { reason }` or a `finished` it stored before stopping still wins.
 *
 * Returns the runs the machine has that ended here meanwhile (the owner stopped them while the
 * machine was away): they are stopped on the machine.
 */
export async function reconcileRunnerHello(
  store: RunStore,
  eventLog: EventLog,
  runnerId: string,
  activeRuns: readonly string[],
  tx: Executor,
): Promise<string[]> {
  const has = new Set(activeRuns);
  const unsettled = await store.unsettledOn(runnerId, tx);
  let index = 0;
  const pauseNext = async (): Promise<boolean> => {
    if (index >= unsettled.length) return false;
    const record = unsettled[index];
    index += 1;
    if (record === undefined) return false;
    if (has.has(record.run.id)) return true;
    const paused = record.run.state === "paused";
    const updated = await store.setState(record.run.id, "paused", null, tx, {
      pauseReason: paused ? (record.progress.pauseReason ?? "requested") : "machine_lost",
      machineDone: true,
    });
    await eventLog.append({ type: "run.updated", payload: updated.run }, tx);
    return true;
  };
  const __poll_pauseNext = (): Promise<void> =>
    pauseNext().then((again) => (again ? __poll_pauseNext() : undefined));
  await __poll_pauseNext();
  return endedButRunning(runnerId, activeRuns, tx);
}

/**
 * The runs a machine says it still has that ended here (the owner stopped them while the machine
 * was away or did not answer in time): they are stopped on the machine. Used on hello and on
 * every heartbeat.
 */
export async function endedButRunning(
  runnerId: string,
  activeRuns: readonly string[],
  tx: Executor,
): Promise<string[]> {
  if (activeRuns.length === 0) return [];
  const ended = await tx
    .select({ id: runs.id })
    .from(runs)
    .where(
      and(
        eq(runs.runnerId, runnerId),
        inArray(runs.id, [...activeRuns]),
        inArray(runs.state, [...ENDED_RUN_STATES]),
      ),
    );
  return ended.map((row) => row.id);
}

/**
 * A machine was removed from Diwan: its runs that are still going can never report again, so
 * they become paused (`machine_revoked`) and can be stopped here.
 */
export async function pauseRevokedRuns(
  store: RunStore,
  eventLog: EventLog,
  runnerId: string,
  tx: Executor,
): Promise<void> {
  const active = await store.activeOn(runnerId, tx);
  let index = 0;
  const pauseNext = async (): Promise<boolean> => {
    if (index >= active.length) return false;
    const record = active[index];
    index += 1;
    if (record === undefined) return false;
    const updated = await store.setState(record.run.id, "paused", null, tx, {
      pauseReason: "machine_revoked",
      machineDone: true,
    });
    await eventLog.append({ type: "run.updated", payload: updated.run }, tx);
    return true;
  };
  const __poll_pauseNext = (): Promise<void> =>
    pauseNext().then((again) => (again ? __poll_pauseNext() : undefined));
  await __poll_pauseNext();
}
