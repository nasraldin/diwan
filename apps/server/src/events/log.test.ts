import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase, testLogger, type TestDatabase } from "../../test/database.js";
import { RUN_ID, notification, runActivity } from "../../test/samples.js";
import { createDatabase, createPool, type Database } from "../db/client.js";
import { runMigrations } from "../db/migrate.js";
import { EventLog } from "./log.js";

let database: TestDatabase;
let pool: ReturnType<typeof createPool>;
let db: Database;
let log: EventLog;

beforeAll(async () => {
  database = await createTestDatabase();
  pool = createPool(database.url, testLogger);
  await runMigrations(pool, testLogger);
  db = createDatabase(pool);
  log = new EventLog(db);
});

afterAll(async () => {
  await pool.end();
  await database.drop();
});

describe("EventLog.append", () => {
  it("assigns seq and at, and returns the published shape", async () => {
    const before = await log.head();
    const [event] = await log.append(notification("Done"));

    expect(event).toMatchObject({ seq: before + 1, type: "notification.created" });
    expect(event?.at).toMatch(/^\d{4}-\d\d-\d\dT.*Z$/);
    expect(await log.head()).toBe(before + 1);
  });

  it("hands out gapless seqs in commit order under concurrent appends", async () => {
    const before = await log.head();
    const results = await Promise.all(
      Array.from({ length: 40 }, (_unused, index) =>
        log.append([
          runActivity(index * 2, "a", crypto.randomUUID()),
          notification(`n${String(index)}`),
        ]),
      ),
    );
    const seqs = results
      .flat()
      .map((event) => event.seq)
      .sort((a, b) => a - b);
    expect(seqs).toEqual(Array.from({ length: 80 }, (_unused, index) => before + 1 + index));

    const page = await log.list(before, 500);
    expect(page.events.map((event) => event.seq)).toEqual(seqs);
    // Each batch is contiguous: an append is never interleaved with another.
    for (const batch of results) expect(batch[1]?.seq).toBe((batch[0]?.seq ?? 0) + 1);
  });

  it("writes a replayed run event once and returns the stored copy", async () => {
    const runId = crypto.randomUUID();
    const [first] = await log.append(runActivity(1, "original", runId));
    const head = await log.head();

    const replay = await log.append([
      runActivity(1, "replayed text is ignored", runId),
      runActivity(2, "next", runId),
      runActivity(2, "duplicate in the same batch", runId),
    ]);

    expect(replay[0]).toEqual(first);
    expect(replay[1]?.seq).toBe(head + 1);
    expect(replay[2]).toEqual(replay[1]);
    expect(await log.head()).toBe(head + 1);
  });

  it("keeps runs apart: the same run seq in two runs are two events", async () => {
    const head = await log.head();
    await log.append([
      runActivity(5, "x", crypto.randomUUID()),
      runActivity(5, "y", crypto.randomUUID()),
    ]);
    expect(await log.head()).toBe(head + 2);
  });

  it("commits with the caller's transaction and leaves no gap when it rolls back", async () => {
    const head = await log.head();
    await expect(
      db.transaction(async (tx) => {
        await log.append(notification("rolled back"), tx);
        throw new Error("caller failed");
      }),
    ).rejects.toThrow("caller failed");
    expect(await log.head()).toBe(head);

    const [kept] = await db.transaction((tx) => log.append(notification("kept"), tx));
    expect(kept?.seq).toBe(head + 1);
  });

  it("takes several appends in one caller transaction, in order", async () => {
    const head = await log.head();
    const [a, b] = await db.transaction(async (tx) => [
      ...(await log.append(notification("first"), tx)),
      ...(await log.append(notification("second"), tx)),
    ]);
    expect([a?.seq, b?.seq]).toEqual([head + 1, head + 2]);
  });

  it("refuses an event that does not match its contract, writing nothing", async () => {
    const head = await log.head();
    await expect(
      log.append([
        notification("fine"),
        { type: "run.event", payload: { runId: RUN_ID } } as never,
      ]),
    ).rejects.toThrow();
    expect(await log.head()).toBe(head);
  });

  it("returns an empty list for an empty append", async () => {
    expect(await log.append([])).toEqual([]);
  });
});

describe("EventLog.list", () => {
  it("pages oldest first with lastSeq and hasMore", async () => {
    const before = await log.head();
    await log.append([notification("1"), notification("2"), notification("3")]);

    const first = await log.list(before, 2);
    expect(first.events.map((event) => event.seq)).toEqual([before + 1, before + 2]);
    expect(first).toMatchObject({ lastSeq: before + 2, hasMore: true });

    const second = await log.list(first.lastSeq, 2);
    expect(second.events.map((event) => event.seq)).toEqual([before + 3]);
    expect(second).toMatchObject({ lastSeq: before + 3, hasMore: false });

    expect(await log.list(before + 3, 2)).toEqual({
      events: [],
      lastSeq: before + 3,
      hasMore: false,
    });
  });
});

describe("events table", () => {
  it("is append-only: update, delete and truncate fail", async () => {
    await log.append(notification("history"));
    for (const statement of [
      "UPDATE events SET type = 'x'",
      "DELETE FROM events",
      "TRUNCATE events",
    ]) {
      await expect(pool.query(statement), statement).rejects.toThrow(/events is append-only/);
    }
  });
});
