import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { RunEvent } from "@diwan/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Outbox, OutboxCorruptError, durability } from "./outbox.js";

const folders: string[] = [];
afterEach(async () => {
  await Promise.all(
    folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })),
  );
});

async function root(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "diwan-outbox-"));
  folders.push(path);
  return path;
}

const event = (runId: string, seq: number): RunEvent => ({
  runId,
  seq,
  at: new Date().toISOString(),
  type: "activity",
  payload: { summary: `step ${String(seq)}` },
});

describe("Outbox", () => {
  it("waits for a run being removed before releasing the outbox", async () => {
    const folder = await root();
    const runId = crypto.randomUUID();
    const outbox = await Outbox.open(folder);
    const run = await outbox.create(runId, "ajrly");
    const remove = run.remove.bind(run);
    const gate = Promise.withResolvers<undefined>();
    vi.spyOn(run, "remove").mockImplementationOnce(async () => {
      await gate.promise;
      await remove();
    });

    const removing = outbox.remove(runId);
    const releasing = outbox.release();
    const releasedEarly = await Promise.race([
      releasing.then(() => true),
      new Promise<boolean>((resolve) => {
        setImmediate(() => {
          resolve(false);
        });
      }),
    ]);
    gate.resolve(undefined);
    await Promise.all([removing, releasing]);

    expect(releasedEarly).toBe(false);
    const reopened = await Outbox.open(folder);
    expect(reopened.get(runId)).toBeUndefined();
    expect(await reopened.ended(runId)).toBe(true);
  });

  it("keeps events on disk until acked, across a restart", async () => {
    const folder = await root();
    const runId = crypto.randomUUID();
    const outbox = await Outbox.open(folder);
    const run = await outbox.create(runId, "ajrly");
    await Promise.all([0, 1, 2, 3].map((seq) => run.append(event(runId, seq))));
    expect(run.pending(10).map((e) => e.seq)).toEqual([0, 1, 2, 3]);
    await run.ack(1);
    await outbox.release();

    // A new runner process finds what was not acked yet.
    const reopened = await Outbox.open(folder);
    const again = reopened.get(runId);
    expect(again?.pending(10).map((e) => e.seq)).toEqual([2, 3]);
    expect(again?.nextSeq).toBe(4);
    expect(again?.pending(1).map((e) => e.seq)).toEqual([2]);
    await reopened.release();
  });

  it("refuses an out-of-order seq and appends after close", async () => {
    const runId = crypto.randomUUID();
    const outbox = await Outbox.open(await root());
    const run = await outbox.create(runId, "ajrly");
    await expect(run.append(event(runId, 1))).rejects.toThrow(/expected seq 0/);
    await run.append(event(runId, 0));
    await run.close();
    await expect(run.append(event(runId, 1))).rejects.toThrow(/closed/);
    await outbox.release();
  });

  it("removes a run once it is closed and every event acked, also on the next open", async () => {
    const folder = await root();
    const runId = crypto.randomUUID();
    const outbox = await Outbox.open(folder);
    const run = await outbox.create(runId, "ajrly");
    await run.append(event(runId, 0));
    await run.close();
    expect(run.done).toBe(false);
    await run.ack(0);
    expect(run.done).toBe(true);
    await outbox.release();
    expect((await Outbox.open(folder)).get(runId)).toBeUndefined();
  });

  it("ignores an incomplete outbox without deleting its directory", async () => {
    const folder = await root();
    const runId = crypto.randomUUID();
    const runFolder = join(folder, runId);
    await mkdir(runFolder);
    await writeFile(join(runFolder, "meta.json"), "{}");

    const outbox = await Outbox.open(folder);
    expect(outbox.get(runId)).toBeUndefined();
    expect(await readFile(join(runFolder, "meta.json"), "utf8")).toBe("{}");
    await outbox.release();
  });

  it("reports a directory in place of the event log and leaves its contents intact", async () => {
    const folder = await root();
    const log = join(folder, crypto.randomUUID(), "events.jsonl");
    await mkdir(log, { recursive: true });
    const marker = join(log, "diagnostic.txt");
    await writeFile(marker, "unexpected log structure");

    await expect(Outbox.open(folder)).rejects.toThrow(/events\.jsonl/u);
    expect(await readFile(marker, "utf8")).toBe("unexpected log structure");
  });

  it("drops a torn last line (a crash mid-write), but not damage elsewhere", async () => {
    const folder = await root();
    const runId = crypto.randomUUID();
    const outbox = await Outbox.open(folder);
    const run = await outbox.create(runId, "ajrly");
    await run.append(event(runId, 0));
    await run.append(event(runId, 1));
    await outbox.release();
    const file = join(folder, runId, "events.jsonl");
    await appendFile(file, '{"runId":"');
    const reopened = await Outbox.open(folder);
    expect(reopened.get(runId)?.nextSeq).toBe(2);
    await reopened.get(runId)?.append(event(runId, 2));
    await reopened.release();
    expect((await readFile(file, "utf8")).trim().split("\n")).toHaveLength(3);

    const lines = (await readFile(file, "utf8")).split("\n");
    lines[0] = "garbage";
    await writeFile(file, lines.join("\n"));
    await expect(Outbox.open(folder)).rejects.toThrow(OutboxCorruptError);
  });

  it("keeps a whole last event whose newline was lost, and stays loadable", async () => {
    const folder = await root();
    const runId = crypto.randomUUID();
    const outbox = await Outbox.open(folder);
    const run = await outbox.create(runId, "ajrly");
    await run.append(event(runId, 0));
    await outbox.release();
    const file = join(folder, runId, "events.jsonl");
    await appendFile(file, JSON.stringify(event(runId, 1)));
    const reopened = await Outbox.open(folder);
    expect(reopened.get(runId)?.nextSeq).toBe(2);
    await reopened.get(runId)?.append(event(runId, 2));
    await reopened.release();
    const again = await Outbox.open(folder);
    expect(
      again
        .get(runId)
        ?.pending(10)
        .map((e) => e.seq),
    ).toEqual([0, 1, 2]);
    await again.release();
  });

  it("ignores a folder with no events and loads a log whose meta.json is missing", async () => {
    const folder = await root();
    const empty = crypto.randomUUID();
    await mkdir(join(folder, empty));
    const orphan = crypto.randomUUID();
    const outbox = await Outbox.open(folder);
    const run = await outbox.create(orphan, "ajrly");
    await run.append(event(orphan, 0));
    await outbox.release();
    await rm(join(folder, orphan, "meta.json"));
    const reopened = await Outbox.open(folder);
    expect(reopened.get(empty)).toBeUndefined();
    expect(reopened.get(orphan)?.pending(10)).toHaveLength(1);
    await reopened.release();
  });

  it("after a failed write refuses further events but still closes and removes", async () => {
    const runId = crypto.randomUUID();
    const outbox = await Outbox.open(await root());
    const run = await outbox.create(runId, "ajrly");
    await run.append(event(runId, 0));
    await run.release(); // the file handle is gone, so the next write fails
    await expect(run.append(event(runId, 1))).rejects.toThrow();
    await expect(run.append(event(runId, 2))).rejects.toThrow();
    await run.close();
    await outbox.remove(runId);
    expect(await outbox.ended(runId)).toBe(true);
  });

  it("R8: compacts acked events off disk, and reloads with the right seqs", async () => {
    const folder = await root();
    const runId = crypto.randomUUID();
    const outbox = await Outbox.open(folder);
    const run = await outbox.create(runId, "ajrly");
    for (let seq = 0; seq < 2500; seq += 1) void run.append(event(runId, seq));
    await run.append(event(runId, 2500));
    await run.ack(2495);
    await run.flushed();
    const file = join(folder, runId, "events.jsonl");
    const lines = (await readFile(file, "utf8")).trim().split("\n");
    expect(lines.length).toBeLessThan(100);
    expect(run.unackedBytes).toBeLessThan(10_000);
    await outbox.release();
    const reopened = await Outbox.open(folder);
    const again = reopened.get(runId);
    expect(again?.nextSeq).toBe(2501);
    expect(again?.pending(10).map((e) => e.seq)).toEqual([2496, 2497, 2498, 2499, 2500]);
    await again?.append(event(runId, 2501));
    await reopened.release();
  });

  it("R8: keeps the next seq after every event was acked and compacted away", async () => {
    const folder = await root();
    const runId = crypto.randomUUID();
    const outbox = await Outbox.open(folder);
    const run = await outbox.create(runId, "ajrly");
    for (let seq = 0; seq < 1200; seq += 1) void run.append(event(runId, seq));
    await run.append(event(runId, 1200));
    await run.ack(1200);
    await run.flushed();
    await outbox.release();
    const reopened = await Outbox.open(folder);
    expect(reopened.get(runId)?.nextSeq).toBe(1201);
    await reopened.release();
  });

  it("R12: syncs the run folder after every rename and after creating the event file", async () => {
    const folder = await root();
    const synced = vi.spyOn(durability, "syncDirectory");
    try {
      const runId = crypto.randomUUID();
      const outbox = await Outbox.open(folder);
      const run = await outbox.create(runId, "ajrly");
      const runFolder = join(folder, runId);
      // meta.json renamed into place, events.jsonl created.
      expect(synced.mock.calls.filter(([dir]) => dir === runFolder).length).toBeGreaterThanOrEqual(
        2,
      );
      synced.mockClear();
      for (let seq = 0; seq < 1100; seq += 1) void run.append(event(runId, seq));
      await run.append(event(runId, 1100));
      await run.ack(1100);
      await run.flushed();
      // The acked cursor and the compacted events file: both renames are synced.
      expect(synced.mock.calls.filter(([dir]) => dir === runFolder).length).toBeGreaterThanOrEqual(
        2,
      );
      await outbox.release();
    } finally {
      synced.mockRestore();
    }
  });
});
