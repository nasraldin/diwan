import { ENDED_RUN_STATES, type Run, type RunPauseReason } from "@diwan/contracts";
import { and, eq, inArray } from "drizzle-orm";

import type { Executor } from "../db/client.js";
import { runs } from "../db/schema.js";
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
 * Returns settled runs to publish and the runs the machine has that ended here meanwhile.
 * The runner stops those runs after the transaction commits.
 */
export async function reconcileRunnerHello(
  store: RunStore,
  runnerId: string,
  activeRuns: readonly string[],
  tx: Executor,
): Promise<{ settled: Run[]; stale: string[] }> {
  const has = new Set(activeRuns);
  const lost = (await store.unsettledOn(runnerId, tx)).filter(({ run }) => !has.has(run.id));
  const changes: { id: string; reason: RunPauseReason }[] = lost.map(({ run, progress }) => ({
    id: run.id,
    reason: run.state === "paused" ? (progress.pauseReason ?? "requested") : "machine_lost",
  }));
  const settled = await store.settleOnMachine(changes, tx);
  const stale = await endedButRunning(runnerId, activeRuns, tx);
  return { settled, stale };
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
  runnerId: string,
  tx: Executor,
): Promise<Run[]> {
  const active = await store.activeOn(runnerId, tx);
  return store.settleOnMachine(
    active.map(({ run }) => ({ id: run.id, reason: "machine_revoked" })),
    tx,
  );
}
