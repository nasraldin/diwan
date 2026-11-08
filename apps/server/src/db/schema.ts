import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * The append-only event log (docs/03 §4): every state change the server publishes, in order.
 * `seq` grows by one per event with no gaps. Run events also keep their own (runId, seq), so a
 * runner that replays buffered events after a reconnect never writes one twice.
 */
export const events = pgTable(
  "events",
  {
    seq: bigint("seq", { mode: "number" }).primaryKey(),
    type: text("type").notNull(),
    payload: jsonb("payload").notNull(),
    at: timestamp("at", { withTimezone: true, mode: "date" })
      .notNull()
      .default(sql`clock_timestamp()`),
    runId: uuid("run_id"),
    runSeq: integer("run_seq"),
  },
  (table) => [
    uniqueIndex("events_run_id_run_seq_key").on(table.runId, table.runSeq),
    check(
      "events_run_ref",
      sql`(${table.type} = 'run.event') = (${table.runId} IS NOT NULL AND ${table.runSeq} IS NOT NULL)`,
    ),
  ],
);

/**
 * One row holding the last `seq` handed out. Appends lock it until they commit, so events
 * become visible in `seq` order and a rolled-back append leaves no gap.
 */
export const eventLogHead = pgTable(
  "event_log_head",
  {
    id: smallint("id").primaryKey().default(1),
    seq: bigint("seq", { mode: "number" }).notNull(),
  },
  (table) => [check("event_log_head_single_row", sql`${table.id} = 1`)],
);
