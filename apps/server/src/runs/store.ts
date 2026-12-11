import {
  ACTIVE_RUN_STATES,
  Run,
  RunEvent,
  type RunEventPage,
  RunPauseReason,
  RunStage,
  RunState,
} from "@diwan/contracts";
import { and, asc, desc, eq, getTableColumns, gt, inArray, sql } from "drizzle-orm";

import type { Database, Executor } from "../db/client.js";
import { events, limitEvents, runs, usageRecords } from "../db/schema.js";
import { type RunProgress, applyRunEvent, toMicroUsd, unpricedLegacyUsage } from "./projection.js";

type Row = typeof runs.$inferSelect;

/** A run as the server keeps it: the public `Run` plus what only the server needs. */
export interface RunRecord {
  run: Run;
  slug: string;
  workspace: string;
  project: string;
  prompt: string;
  progress: RunProgress;
}

const iso = (date: Date | null): string | null => (date === null ? null : date.toISOString());

function toRecord(row: Row): RunRecord {
  const progress: RunProgress = {
    state: RunState.parse(row.state),
    activity: row.activity,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    cacheTokens: row.cacheTokens,
    costMicroUsd: row.costMicroUsd,
    usageExact: row.usageExact,
    costUnpriced: row.costUnpriced,
    usageCapped: row.usageCapped,
    checkpointSha: row.checkpointSha,
    lastEventSeq: row.lastEventSeq,
    pauseReason: row.pauseReason === null ? null : RunPauseReason.parse(row.pauseReason),
    machineDone: row.machineDone,
  };
  const run = Run.parse({
    id: row.id,
    workItemId: row.workItemId,
    profileId: row.profileId,
    providerAccountId: row.providerAccountId,
    runnerId: row.runnerId,
    adapter: row.adapter,
    taskKey: row.taskKey,
    title: row.title,
    branch: row.branch,
    folder: row.folder,
    stage: RunStage.parse(row.stage),
    state: progress.state,
    activity: row.activity,
    criteriaProgress: { met: row.criteriaMet, total: row.criteriaTotal },
    startedAt: iso(row.startedAt),
    endedAt: iso(row.endedAt),
    durationMs:
      row.startedAt !== null && row.endedAt !== null
        ? Math.max(0, row.endedAt.getTime() - row.startedAt.getTime())
        : null,
    usage: {
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      cacheTokens: row.cacheTokens,
      // Unknown when any of its usage had no price: never a partial sum shown as the cost.
      costUsd: row.costUnpriced ? null : row.costMicroUsd / 1_000_000,
      exact: row.usageExact,
      capped: row.usageCapped,
    },
    handoffFrom: row.handoffFrom,
    checkpointSha: row.checkpointSha,
    pauseReason: progress.state === "paused" ? progress.pauseReason : null,
  });
  return {
    run,
    slug: row.slug,
    workspace: row.workspace,
    project: row.project,
    prompt: row.prompt,
    progress,
  };
}

export interface NewRun {
  id: string;
  runnerId: string;
  providerAccountId: string;
  adapter: string;
  /** Null: a new key `RUN-<number>`. A continued run passes its predecessor's. */
  taskKey: string | null;
  title: string;
  slug: string;
  workspace: string;
  project: string;
  folder: string | null;
  prompt: string;
  handoffFrom: string | null;
}

/** Folder-safe slug of a title: lower-case letters, digits and hyphens, at most 40 long. */
export function slugify(text: string, fallback: string): string {
  let slug = text
    .normalize("NFKD")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-");
  while (slug.startsWith("-")) slug = slug.slice(1);
  while (slug.endsWith("-")) slug = slug.slice(0, -1);
  slug = slug.slice(0, 40);
  while (slug.endsWith("-")) slug = slug.slice(0, -1);
  return /^[a-z0-9]/.test(slug) ? slug : fallback;
}

/** The `runs` table: one row per run, projected from its events (src/runs/projection.ts). */
export class RunStore {
  readonly db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  transaction<T>(work: (tx: Executor) => Promise<T>): Promise<T> {
    return this.db.transaction(work);
  }

  async create(values: NewRun, tx: Executor): Promise<RunRecord> {
    const [inserted] = await tx
      .insert(runs)
      .values({
        id: values.id,
        runnerId: values.runnerId,
        providerAccountId: values.providerAccountId,
        adapter: values.adapter,
        // Filled in below from the identity `number` when the run has no key yet.
        taskKey: values.taskKey ?? "RUN-0",
        title: values.title,
        slug: values.slug,
        workspace: values.workspace,
        project: values.project,
        branch: "",
        folder: values.folder,
        prompt: values.prompt,
        stage: "implement",
        state: "starting",
        activity: "",
        handoffFrom: values.handoffFrom,
      })
      .returning();
    if (inserted === undefined) throw new Error("run insert returned nothing");
    const taskKey = values.taskKey ?? `RUN-${String(inserted.number)}`;
    const [row] = await tx
      .update(runs)
      .set({ taskKey, branch: `diwan/${taskKey}-${values.slug}` })
      .where(eq(runs.id, values.id))
      .returning();
    if (row === undefined) throw new Error("run update returned nothing");
    return toRecord(row);
  }

  async get(id: string, tx: Executor = this.db, lock = false): Promise<RunRecord | null> {
    const query = tx.select().from(runs).where(eq(runs.id, id));
    const [row] = lock ? await query.for("update") : await query;
    return row === undefined ? null : toRecord(row);
  }

  /** A machine's runs that have not ended, locked. */
  async activeOn(runnerId: string, tx: Executor): Promise<RunRecord[]> {
    const rows = await tx
      .select()
      .from(runs)
      .where(and(eq(runs.runnerId, runnerId), inArray(runs.state, [...ACTIVE_RUN_STATES])))
      .orderBy(asc(runs.createdAt))
      .for("update");
    return rows.map(toRecord);
  }

  /** A machine's runs that have not ended and whose last event it has not sent yet, locked. */
  async unsettledOn(runnerId: string, tx: Executor): Promise<RunRecord[]> {
    const rows = await tx
      .select()
      .from(runs)
      .where(
        and(
          eq(runs.runnerId, runnerId),
          eq(runs.machineDone, false),
          inArray(runs.state, [...ACTIVE_RUN_STATES]),
        ),
      )
      .orderBy(asc(runs.createdAt))
      .for("update");
    return rows.map(toRecord);
  }

  /** Active runs oldest first (Home › Running now), or the latest 50 newest first. */
  async list(scope: "active" | "recent"): Promise<Run[]> {
    const rows =
      scope === "active"
        ? await this.db
            .select()
            .from(runs)
            .where(inArray(runs.state, [...ACTIVE_RUN_STATES]))
            .orderBy(asc(runs.createdAt))
        : await this.db.select().from(runs).orderBy(desc(runs.createdAt)).limit(50);
    return rows.map((row) => toRecord(row).run);
  }

  /**
   * The server's own state change: an owner's pause (`pauseReason`), a run ended or paused
   * without its machine (`machineDone: true`), a handed-off run.
   */
  async setState(
    id: string,
    state: RunState,
    endedAt: Date | null,
    tx: Executor,
    extra: { pauseReason?: RunPauseReason | null; machineDone?: boolean } = {},
  ): Promise<RunRecord> {
    const [row] = await tx
      .update(runs)
      .set({
        state,
        endedAt,
        pauseReason: state === "paused" ? (extra.pauseReason ?? null) : null,
        ...(extra.machineDone === undefined ? {} : { machineDone: extra.machineDone }),
      })
      .where(eq(runs.id, id))
      .returning();
    if (row === undefined) throw new Error(`run ${id} is missing`);
    return toRecord(row);
  }

  /** Settle already locked runs and return them in the same order for the event log. */
  async settleOnMachine(
    changes: readonly { id: string; reason: RunPauseReason }[],
    tx: Executor,
  ): Promise<Run[]> {
    if (changes.length === 0) return [];
    const ids = changes.map(({ id }) => id);
    const reasons = changes.map(({ reason }) => reason);
    const update = sql`unnest(${sql.param(ids)}::uuid[], ${sql.param(reasons)}::text[]) AS updates(id, reason)`;
    const rows = await tx
      .update(runs)
      .set({ state: "paused", endedAt: null, pauseReason: sql`updates.reason`, machineDone: true })
      .from(update)
      .where(eq(runs.id, sql`updates.id`))
      .returning(getTableColumns(runs));
    const updated = new Map(rows.map((row) => [row.id, toRecord(row).run]));
    return ids.map((id) => {
      const run = updated.get(id);
      if (run === undefined) throw new Error(`run ${id} is missing`);
      return run;
    });
  }

  /**
   * Applies a batch of the run's events (in seq order) to its row. Returns the updated run when
   * anything changed, null when the run is unknown here or nothing changed (a replay).
   */
  async applyEvents(
    runId: string,
    received: readonly RunEvent[],
    tx: Executor,
  ): Promise<Run | null> {
    const current = await this.get(runId, tx, true);
    if (current === null) return null;
    const events = received.map((event) => unpricedLegacyUsage(current.run.adapter, event));
    // Explicit callback: Array.reduce also passes index and array; do not bind applyRunEvent directly.
    const next = events.reduce(
      (progress, event) => applyRunEvent(progress, event),
      current.progress,
    );
    if (next === current.progress) return null;
    await this.recordUsage(current, events, tx);
    const [row] = await tx
      .update(runs)
      .set({
        state: next.state,
        activity: next.activity,
        startedAt: next.startedAt,
        endedAt: next.endedAt,
        inputTokens: next.inputTokens,
        outputTokens: next.outputTokens,
        cacheTokens: next.cacheTokens,
        costMicroUsd: next.costMicroUsd,
        usageExact: next.usageExact,
        costUnpriced: next.costUnpriced,
        usageCapped: next.usageCapped,
        checkpointSha: next.checkpointSha,
        lastEventSeq: next.lastEventSeq,
        pauseReason: next.pauseReason,
        machineDone: next.machineDone,
      })
      .where(eq(runs.id, runId))
      .returning();
    if (row === undefined) throw new Error(`run ${runId} is missing`);
    return toRecord(row).run;
  }

  /**
   * Keeps each new `usage` event as a usage record and each new `rate_limited` as a limit event,
   * with its time and the run's account (docs/04 `UsageRecord`), so usage can be counted by day
   * and account. Events at or below the run's last applied seq are replays and are skipped; the
   * keys (run, seq) make a write twice impossible anyway.
   */
  private async recordUsage(
    current: RunRecord,
    batch: readonly RunEvent[],
    tx: Executor,
  ): Promise<void> {
    const fresh: RunEvent[] = [];
    let last = current.progress.lastEventSeq;
    for (const event of batch) {
      if (event.seq <= last) continue;
      fresh.push(event);
      last = event.seq;
    }
    const providerAccountId = current.run.providerAccountId;
    const usage = fresh.flatMap((event) =>
      event.type === "usage"
        ? [
            {
              runId: event.runId,
              seq: event.seq,
              providerAccountId,
              at: new Date(event.at),
              inputTokens: event.payload.inputTokens,
              outputTokens: event.payload.outputTokens,
              cacheTokens: event.payload.cacheTokens,
              costMicroUsd:
                event.payload.costUsd === null ? null : toMicroUsd(event.payload.costUsd),
              exact: event.payload.exact,
            },
          ]
        : [],
    );
    if (usage.length > 0) await tx.insert(usageRecords).values(usage).onConflictDoNothing();
    const limits = fresh.flatMap((event) =>
      event.type === "rate_limited"
        ? [
            {
              runId: event.runId,
              seq: event.seq,
              providerAccountId,
              at: new Date(event.at),
              resetAt: event.payload.resetAt === null ? null : new Date(event.payload.resetAt),
            },
          ]
        : [],
    );
    if (limits.length > 0) await tx.insert(limitEvents).values(limits).onConflictDoNothing();
  }

  /** The run's events with `seq > after`, oldest first, from the event log. */
  async listEvents(runId: string, after: number, limit: number): Promise<RunEventPage> {
    const rows = await this.db
      .select({ payload: events.payload })
      .from(events)
      .where(and(eq(events.runId, runId), gt(events.runSeq, after)))
      .orderBy(asc(events.runSeq))
      .limit(limit + 1);
    const page = rows.slice(0, limit).map((row) => RunEvent.parse(row.payload));
    return { events: page, lastSeq: page.at(-1)?.seq ?? after, hasMore: rows.length > limit };
  }
}
