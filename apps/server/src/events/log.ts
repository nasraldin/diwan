import { DomainEvent, type EventPage } from "@diwan/contracts";
import { asc, eq, gt, sql } from "drizzle-orm";
import type { z } from "zod";

import type { Database, Executor } from "../db/client.js";
import { eventLogHead, events } from "../db/schema.js";

/** Postgres channel that carries the newest `seq` after each append commits. */
export const EVENTS_CHANNEL = "diwan_events";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** An event to append; the log assigns `seq` and `at`. */
export type DomainEventInput = DistributiveOmit<z.input<typeof DomainEvent>, "seq" | "at">;
type ParsedInput = DistributiveOmit<DomainEvent, "seq" | "at">;

// Placeholders that pass the envelope checks; the log overwrites both before writing.
const PENDING = { seq: 0, at: "1970-01-01T00:00:00Z" } as const;

type Row = typeof events.$inferSelect;

/**
 * A stored event no longer matches `DomainEvent` (a contract change without a data migration).
 * Readers stop at it rather than skip it: the stream promises every event, in order.
 */
export class StoredEventError extends Error {
  readonly seq: number;

  constructor(seq: number, cause: unknown) {
    super(`Stored event ${String(seq)} does not match DomainEvent; migrate its payload`, { cause });
    this.name = "StoredEventError";
    this.seq = seq;
  }
}

/** Turns a stored row back into the published event, checking it on the way out. */
function toDomainEvent(row: Row): DomainEvent {
  const result = DomainEvent.safeParse({
    seq: row.seq,
    at: row.at.toISOString(),
    type: row.type,
    payload: row.payload,
  });
  if (!result.success) throw new StoredEventError(row.seq, result.error);
  return result.data;
}

function withoutEnvelope(event: DomainEvent): ParsedInput {
  const rest: Partial<DomainEvent> = { ...event };
  delete rest.seq;
  delete rest.at;
  return rest as ParsedInput;
}

const isList = (
  input: DomainEventInput | readonly DomainEventInput[],
): input is readonly DomainEventInput[] => Array.isArray(input);

const runKey = (runId: string, seq: number) => `${runId}#${String(seq)}`;

/**
 * The append-only event log (docs/03 §4). Every published state change goes through
 * {@link EventLog.append}; clients read it back with {@link EventLog.list} and the WebSocket.
 */
export class EventLog {
  private readonly db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  /**
   * Validates and appends events, in order, and returns them as stored. Pass `tx` to make the
   * append part of a caller's transaction (state change and event commit together).
   *
   * Append last in a caller's transaction: the append locks the log head until commit, so
   * locking other rows after it lengthens the time every other writer waits.
   *
   * A run event already in the log (same runId and seq, e.g. replayed by a reconnecting runner)
   * is not written again; the stored one is returned in its place.
   */
  async append(
    input: DomainEventInput | readonly DomainEventInput[],
    tx?: Executor,
  ): Promise<DomainEvent[]> {
    const inputs: readonly DomainEventInput[] = isList(input) ? input : [input];
    if (inputs.length === 0) return [];
    const parsed = inputs.map((event) =>
      withoutEnvelope(DomainEvent.parse({ ...event, ...PENDING })),
    );
    if (tx !== undefined) return this.write(tx, parsed);
    return this.db.transaction((transaction) => this.write(transaction, parsed));
  }

  private async loadExistingRunEvents(
    tx: Executor,
    parsed: readonly ParsedInput[],
  ): Promise<Map<string, DomainEvent>> {
    const existing = new Map<string, DomainEvent>();
    const runRefs = parsed.flatMap((event) =>
      event.type === "run.event"
        ? [sql`(${event.payload.runId}::uuid, ${event.payload.seq}::int)`]
        : [],
    );
    if (runRefs.length === 0) return existing;
    const refs = sql.join(runRefs, sql`, `);
    const rows = await tx
      .select()
      .from(events)
      .where(sql`(${events.runId}, ${events.runSeq}) IN (${refs})`);
    for (const row of rows) {
      if (row.runId !== null && row.runSeq !== null) {
        existing.set(runKey(row.runId, row.runSeq), toDomainEvent(row));
      }
    }
    return existing;
  }

  private freshEvents(
    parsed: readonly ParsedInput[],
    existing: ReadonlyMap<string, DomainEvent>,
  ): ParsedInput[] {
    const fresh: ParsedInput[] = [];
    const planned = new Set<string>();
    for (const event of parsed) {
      if (event.type !== "run.event") {
        fresh.push(event);
        continue;
      }
      const key = runKey(event.payload.runId, event.payload.seq);
      if (existing.has(key) || planned.has(key)) continue;
      planned.add(key);
      fresh.push(event);
    }
    return fresh;
  }

  private async insertFresh(tx: Executor, fresh: readonly ParsedInput[]): Promise<DomainEvent[]> {
    if (fresh.length === 0) return [];
    const [head] = await tx
      .update(eventLogHead)
      .set({ seq: sql`${eventLogHead.seq} + ${fresh.length}` })
      .where(eq(eventLogHead.id, 1))
      .returning({ seq: eventLogHead.seq });
    if (head === undefined) throw new Error("event_log_head row is missing");
    const first = head.seq - fresh.length + 1;
    const rows = await tx
      .insert(events)
      .values(
        fresh.map((event, index) => ({
          seq: first + index,
          type: event.type,
          payload: event.payload,
          runId: event.type === "run.event" ? event.payload.runId : null,
          runSeq: event.type === "run.event" ? event.payload.seq : null,
        })),
      )
      .returning();
    const written = rows.toSorted((a, b) => a.seq - b.seq).map(toDomainEvent);
    // Delivered to listeners when the transaction commits, never before.
    await tx.execute(sql`SELECT pg_notify(${EVENTS_CHANNEL}, ${String(head.seq)})`);
    return written;
  }

  private orderWritten(
    parsed: readonly ParsedInput[],
    existing: ReadonlyMap<string, DomainEvent>,
    written: readonly DomainEvent[],
  ): DomainEvent[] {
    // Answer in input order: new events in the order written, duplicates as stored.
    const byKey = new Map(existing);
    for (const event of written) {
      if (event.type === "run.event")
        byKey.set(runKey(event.payload.runId, event.payload.seq), event);
    }
    const queue = written.filter((event) => event.type !== "run.event");
    return parsed.map((event) => {
      if (event.type === "run.event") {
        const stored = byKey.get(runKey(event.payload.runId, event.payload.seq));
        if (stored === undefined) throw new Error("run event vanished during append");
        return stored;
      }
      const next = queue.shift();
      if (next === undefined) throw new Error("event vanished during append");
      return next;
    });
  }

  private async write(tx: Executor, parsed: readonly ParsedInput[]): Promise<DomainEvent[]> {
    // Take the head lock first: from here until commit, no other append runs, so the
    // duplicate check below cannot race and seqs are handed out in commit order.
    await tx
      .insert(eventLogHead)
      .values({ id: 1, seq: 0 })
      .onConflictDoUpdate({ target: eventLogHead.id, set: { seq: sql`${eventLogHead.seq}` } });

    const existing = await this.loadExistingRunEvents(tx, parsed);
    const fresh = this.freshEvents(parsed, existing);
    const written = await this.insertFresh(tx, fresh);
    return this.orderWritten(parsed, existing, written);
  }

  /** Events with `seq > after`, oldest first, at most `limit`. */
  async list(after: number, limit: number): Promise<EventPage> {
    const rows = await this.db
      .select()
      .from(events)
      .where(gt(events.seq, after))
      .orderBy(asc(events.seq))
      .limit(limit + 1);
    const page = rows.slice(0, limit).map(toDomainEvent);
    return {
      events: page,
      lastSeq: page.at(-1)?.seq ?? after,
      hasMore: rows.length > limit,
    };
  }

  /** The last `seq` written, or 0 for an empty log. */
  async head(): Promise<number> {
    const [row] = await this.db
      .select({ seq: eventLogHead.seq })
      .from(eventLogHead)
      .where(eq(eventLogHead.id, 1));
    return row?.seq ?? 0;
  }
}
