import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import {
  type FileHandle,
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { createInterface } from "node:readline";

import { RunEvent } from "@diwan/contracts";
import { z } from "zod";

/** What the outbox keeps about a run besides its events. */
const RunMeta = z.object({ runId: z.uuid(), project: z.string().min(1), createdAt: z.string() });
type RunMeta = z.infer<typeof RunMeta>;

/** Where tombstones of removed runs live, inside the outbox folder. */
const ENDED = ".ended";
const TOMBSTONE_DAYS = 30;
/** Acked events that may sit in a file before it is rewritten without them. */
const COMPACT_AFTER_EVENTS = 1_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A stored event line is broken somewhere other than at the very end (not a torn write). */
export class OutboxCorruptError extends Error {
  constructor(file: string, line: number) {
    super(`${file} is damaged at line ${String(line)}`);
    this.name = "OutboxCorruptError";
  }
}

/**
 * Makes a folder's entries durable: after a rename or a new file, fsync of the file alone does
 * not guarantee the name survives a power loss (fsync(2)). A seam so tests can see every call.
 */
export const durability = {
  async syncDirectory(folder: string): Promise<void> {
    // Windows rejects directory fsync. Sync file contents and let NTFS journal the rename.
    if (process.platform === "win32") return;
    const handle = await open(folder, "r");
    try {
      await handle.sync();
    } finally {
      await handle.close();
    }
  },
};

async function writeAtomic(path: string, text: string): Promise<void> {
  const temporary = `${path}.${randomUUID()}.tmp`;
  const handle = await open(temporary, "w", 0o600);
  try {
    await handle.writeFile(text);
    await handle.sync();
  } finally {
    await handle.close();
  }
  await rename(temporary, path);
  await durability.syncDirectory(dirname(path));
}

const lineBytes = (event: RunEvent): number => Buffer.byteLength(JSON.stringify(event), "utf8") + 1;

interface Loaded {
  /** Events after the acked cursor, in order. */
  unacked: RunEvent[];
  /** The last event in the file, acked or not. */
  last: RunEvent | undefined;
  /** The last seq in the file, or -1 when it holds none. */
  lastSeq: number;
  /** Event lines in the file, acked ones included. */
  lines: number;
}

/**
 * Reads `events.jsonl` line by line, keeping only events the server has not acked, so recovery
 * holds no more in memory than the outbox cap. Checks that seqs follow one another, drops a torn
 * last line, and restores a last line's lost newline.
 */
async function loadEvents(handle: FileHandle, file: string, acked: number): Promise<Loaded> {
  const { size } = await handle.stat();
  if (size === 0) return { unacked: [], last: undefined, lastSeq: -1, lines: 0 };
  const unacked: RunEvent[] = [];
  let lastSeq = -1;
  let last: RunEvent | undefined;
  let lines = 0;
  let good = 0;
  let torn: number | undefined;
  const reader = createInterface({
    input: handle.createReadStream({ encoding: "utf8", start: 0, autoClose: false }),
    crlfDelay: Infinity,
  });
  let index = 0;
  for await (const line of reader) {
    index += 1;
    // A bad line followed by another one is damage, not a torn write.
    if (torn !== undefined) throw new OutboxCorruptError(file, torn);
    if (line === "") {
      torn = index;
      continue;
    }
    let event: RunEvent;
    try {
      event = RunEvent.parse(JSON.parse(line));
    } catch {
      torn = index;
      continue;
    }
    if (lastSeq !== -1 && event.seq !== lastSeq + 1) throw new OutboxCorruptError(file, index);
    lastSeq = event.seq;
    last = event;
    lines += 1;
    good += Buffer.byteLength(line, "utf8") + 1;
    if (event.seq > acked) unacked.push(event);
  }
  if (good > size) {
    // The last event is whole but its newline was lost: restore the newline, keep the event.
    await handle.write("\n");
  } else if (good < size) {
    await handle.truncate(good);
  }
  return { unacked, last, lastSeq, lines };
}

/**
 * One run's events on disk, until the server has stored them (docs/03 §6: “runners reconnect and
 * replay buffered events”). `events.jsonl` is append-only and fsynced before an event counts as
 * written; `acked` holds the highest seq the server confirmed; `closed` marks a run that will
 * write nothing more. Once enough acked events pile up the file is rewritten without them, so
 * it holds only what the server still lacks. A torn last line (power loss mid-write) is dropped
 * on open.
 */
export class RunOutbox {
  readonly runId: string;
  readonly meta: RunMeta;
  private readonly folder: string;
  private handle: FileHandle;
  /** Events not yet acked, in seq order. */
  private readonly unacked: RunEvent[];
  private unackedSize: number;
  private buffer: string[] = [];
  private flushing: Promise<void> = Promise.resolve();
  private scheduled: Promise<void> | undefined;
  private written: number;
  private ackedSeq: number;
  private isClosed: boolean;
  /** Event lines in the file, acked ones included. */
  private fileLines: number;
  private compacting = false;
  /** Set when a write failed: the file may hold part of a batch, so nothing more is appended. */
  private failure: Error | undefined;
  private lastEvent: RunEvent | undefined;
  /** Ack cursor writes, in order. */
  private cursor: Promise<void> = Promise.resolve();
  private removed = false;
  /** The next seq to hand out. */
  nextSeq: number;
  /** Called when events become durable (safe to send). */
  onDurable: () => void = () => undefined;
  /** Called when the server acked events (room under the outbox caps may have opened). */
  onAcked: () => void = () => undefined;

  private constructor(
    folder: string,
    meta: RunMeta,
    handle: FileHandle,
    loaded: Loaded,
    acked: number,
    closed: boolean,
  ) {
    this.folder = folder;
    this.meta = meta;
    this.runId = meta.runId;
    this.handle = handle;
    this.ackedSeq = acked;
    this.unacked = loaded.unacked;
    this.unackedSize = loaded.unacked.reduce((sum, event) => sum + lineBytes(event), 0);
    // Every event may have been acked and compacted away: the cursor still says where we were.
    this.nextSeq = Math.max(loaded.lastSeq, acked) + 1;
    this.written = this.nextSeq - 1;
    this.isClosed = closed;
    this.fileLines = loaded.lines;
    this.lastEvent = loaded.last;
  }

  static async create(root: string, meta: RunMeta): Promise<RunOutbox> {
    const folder = join(root, meta.runId);
    await mkdir(folder, { recursive: true, mode: 0o700 });
    await writeAtomic(join(folder, "meta.json"), JSON.stringify(RunMeta.parse(meta)));
    const handle = await open(join(folder, "events.jsonl"), "a", 0o600);
    await durability.syncDirectory(folder);
    return new RunOutbox(
      folder,
      meta,
      handle,
      { unacked: [], last: undefined, lastSeq: -1, lines: 0 },
      -1,
      false,
    );
  }

  /** Loads a run's outbox, or null for a folder a crash left before anything was written. */
  static async load(folder: string): Promise<RunOutbox | null> {
    const file = join(folder, "events.jsonl");
    // Open the existing log without O_CREAT. A missing log may belong to a run still being
    // created, so leave the directory alone. Other failures must reach the caller.
    let handle: FileHandle;
    try {
      handle = await open(file, constants.O_RDWR | constants.O_APPEND);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
    try {
      const metaText = await readFile(join(folder, "meta.json"), "utf8").catch(() => null);
      const meta =
        metaText === null
          ? { runId: basename(folder), project: "unknown", createdAt: new Date().toISOString() }
          : RunMeta.parse(JSON.parse(metaText));
      const ackedText = await readFile(join(folder, "acked"), "utf8").catch(() => "-1");
      const parsed = Number.parseInt(ackedText, 10);
      const acked = Number.isNaN(parsed) ? -1 : parsed;
      const loaded = await loadEvents(handle, file, acked);
      const closed = await stat(join(folder, "closed")).then(
        () => true,
        () => false,
      );
      return new RunOutbox(folder, meta, handle, loaded, acked, closed);
    } catch (error) {
      await handle.close().catch(() => undefined);
      throw error;
    }
  }

  get closed(): boolean {
    return this.isClosed;
  }

  get acked(): number {
    return this.ackedSeq;
  }

  /** Bytes of events the server has not acked yet: what the outbox caps measure. */
  get unackedBytes(): number {
    return this.unackedSize;
  }

  /** Closed and every event acked: the outbox can go. */
  get done(): boolean {
    return this.isClosed && this.ackedSeq >= this.nextSeq - 1;
  }

  /** The last event appended, if any (recovery checks whether it was `finished`). */
  get last(): RunEvent | undefined {
    return this.lastEvent;
  }

  /**
   * Appends an event whose seq is {@link nextSeq}. Resolves once it is on disk; appends that
   * arrive while a write is in flight share the next fsync.
   */
  append(event: RunEvent): Promise<void> {
    if (this.isClosed) return Promise.reject(new Error(`run ${this.runId} is closed`));
    if (this.failure !== undefined) return Promise.reject(this.failure);
    if (event.seq !== this.nextSeq) {
      return Promise.reject(
        new Error(`expected seq ${String(this.nextSeq)}, got ${String(event.seq)}`),
      );
    }
    const line = `${JSON.stringify(RunEvent.parse(event))}\n`;
    this.nextSeq += 1;
    this.unacked.push(event);
    this.unackedSize += Buffer.byteLength(line, "utf8");
    this.lastEvent = event;
    this.buffer.push(line);
    if (this.scheduled === undefined) {
      const write = this.flushing.then(async () => {
        this.scheduled = undefined;
        const lines = this.buffer;
        this.buffer = [];
        if (this.failure !== undefined) throw this.failure;
        try {
          await this.handle.appendFile(lines.join(""));
          await this.handle.datasync();
        } catch (error) {
          this.failure = error instanceof Error ? error : new Error(String(error));
          throw this.failure;
        }
        this.written += lines.length;
        this.fileLines += lines.length;
        this.onDurable();
      });
      this.scheduled = write;
      // The chain itself never rejects, so close() and remove() still work after a failure.
      this.flushing = write.catch(() => undefined);
    }
    return this.scheduled;
  }

  /** Durable events the server has not acked yet, oldest first, at most `limit`. */
  pending(limit: number): RunEvent[] {
    const result: RunEvent[] = [];
    for (const event of this.unacked) {
      if (event.seq > this.written || result.length >= limit) break;
      result.push(event);
    }
    return result;
  }

  /** Records that the server stored every event up to `seq`. */
  ack(seq: number): Promise<void> {
    if (seq <= this.ackedSeq || this.removed) return Promise.resolve();
    this.ackedSeq = Math.min(seq, this.written);
    while (this.unacked.length > 0 && (this.unacked[0]?.seq ?? Infinity) <= this.ackedSeq) {
      const event = this.unacked.shift();
      if (event !== undefined) this.unackedSize -= lineBytes(event);
    }
    const acked = this.ackedSeq;
    this.onAcked();
    // Serialised with remove(): a cursor is never written into a folder being deleted.
    const write = this.cursor.then(async () => {
      if (!this.removed) await writeAtomic(join(this.folder, "acked"), String(acked));
    });
    this.cursor = write.catch(() => undefined);
    // The cursor is on disk before the file can lose the acked events.
    void write.then(
      () => {
        this.maybeCompact();
      },
      () => undefined,
    );
    return write;
  }

  /** Waits until queued writes, cursor updates and compaction are done (tests, shutdown). */
  async flushed(): Promise<void> {
    await this.cursor;
    await this.flushing;
    await this.cursor;
  }

  /**
   * Rewrites the file without acked events once enough of them pile up. Runs in the write chain,
   * so no append happens meanwhile; the new file is fsynced, then renamed over the old one.
   */
  private maybeCompact(): void {
    const ackedOnDisk = this.fileLines - this.unacked.filter((e) => e.seq <= this.written).length;
    if (this.compacting || this.removed || ackedOnDisk < COMPACT_AFTER_EVENTS) return;
    this.compacting = true;
    this.flushing = this.flushing
      .then(async () => {
        if (this.removed || this.failure !== undefined) return;
        const keep = this.unacked.filter((event) => event.seq <= this.written);
        // The last event stays even when acked: recovery reads it (was the run finished?)
        // and the next seq follows from it.
        const last = this.lastEvent;
        if (last !== undefined && last.seq <= this.written && keep.at(-1)?.seq !== last.seq) {
          keep.length = 0;
          keep.push(
            last,
            ...this.unacked.filter((event) => event.seq > last.seq && event.seq <= this.written),
          );
        }
        const file = join(this.folder, "events.jsonl");
        await this.handle.close();
        await writeAtomic(file, keep.map((event) => `${JSON.stringify(event)}\n`).join(""));
        this.handle = await open(file, "a", 0o600);
        this.fileLines = keep.length;
      })
      .catch((error: unknown) => {
        this.failure = error instanceof Error ? error : new Error(String(error));
      })
      .finally(() => {
        this.compacting = false;
      });
  }

  /** The run writes nothing more; waits for pending writes first. */
  async close(): Promise<void> {
    await this.flushing;
    this.isClosed = true;
    await writeAtomic(join(this.folder, "closed"), new Date().toISOString());
    // Lets the sender drop a run whose events were all acked before it closed.
    this.onDurable();
  }

  /**
   * Deletes the run's outbox (done, or refused by the server), leaving a tombstone so a late
   * or repeated start of the same run is refused instead of run again.
   */
  async remove(): Promise<void> {
    if (this.removed) return;
    this.removed = true;
    await this.flushing;
    await this.cursor;
    await this.handle.close().catch(() => undefined);
    const ended = join(dirname(this.folder), ENDED);
    await mkdir(ended, { recursive: true, mode: 0o700 });
    await writeFile(join(ended, this.runId), new Date().toISOString(), { mode: 0o600 });
    await rm(this.folder, { recursive: true, force: true });
  }

  /** Closes the file handle without changing anything (runner shutdown). */
  async release(): Promise<void> {
    await this.flushing;
    await this.cursor;
    await this.handle.close().catch(() => undefined);
  }
}

/** Every run outbox under `.diwan/outbox`. */
export class Outbox {
  readonly root: string;
  private readonly runs = new Map<string, RunOutbox>();
  private readonly removals = new Set<Promise<void>>();
  /** Called when any run has new durable events. */
  onDurable: () => void = () => undefined;

  private constructor(root: string) {
    this.root = root;
  }

  static async open(root: string): Promise<Outbox> {
    const outbox = new Outbox(root);
    await mkdir(root, { recursive: true, mode: 0o700 });
    await outbox.pruneTombstones();
    const entries = (await readdir(root, { withFileTypes: true })).filter(
      (entry) => entry.isDirectory() && UUID.test(entry.name),
    );
    const loaded = await Promise.all(
      entries.map((entry) => RunOutbox.load(join(root, entry.name))),
    );
    await Promise.all(loaded.flatMap((run) => (run?.done === true ? [run.remove()] : [])));
    for (const run of loaded) {
      if (run?.done === false) outbox.track(run);
    }
    return outbox;
  }

  private track(run: RunOutbox): void {
    run.onDurable = () => {
      this.onDurable();
    };
    run.onAcked = () => {
      for (const listener of this.ackListeners) listener();
    };
    this.runs.set(run.runId, run);
  }

  private readonly ackListeners = new Set<() => void>();

  /**
   * Resolves true once `ready()` holds (checked whenever the server acks something), or false
   * when `deadline` passes first.
   */
  waitUntil(ready: () => boolean, deadline: number): Promise<boolean> {
    if (ready()) return Promise.resolve(true);
    return new Promise((resolve) => {
      const done = (result: boolean) => {
        clearTimeout(timer);
        this.ackListeners.delete(listener);
        resolve(result);
      };
      const listener = () => {
        if (ready()) done(true);
      };
      const timer = setTimeout(
        () => {
          done(ready());
        },
        Math.max(0, deadline - Date.now()),
      );
      this.ackListeners.add(listener);
    });
  }

  /** Bytes the server has not acked yet, across every run: what the global cap measures. */
  unackedBytes(): number {
    let total = 0;
    for (const run of this.runs.values()) total += run.unackedBytes;
    return total;
  }

  /** True when this machine already ran the run to its end and the server stored it all. */
  ended(runId: string): Promise<boolean> {
    if (!UUID.test(runId)) return Promise.resolve(false);
    return stat(join(this.root, ENDED, runId)).then(
      () => true,
      () => false,
    );
  }

  /** Tombstones older than {@link TOMBSTONE_DAYS} go: no run is retried that late. */
  private async pruneTombstones(): Promise<void> {
    const folder = join(this.root, ENDED);
    const entries = await readdir(folder).catch(() => [] as string[]);
    const cutoff = Date.now() - TOMBSTONE_DAYS * 86_400_000;
    await Promise.all(
      entries.map(async (name) => {
        const path = join(folder, name);
        const info = await stat(path).catch(() => null);
        if (info !== null && info.mtimeMs < cutoff) await rm(path, { force: true });
      }),
    );
  }

  get(runId: string): RunOutbox | undefined {
    return this.runs.get(runId);
  }

  list(): RunOutbox[] {
    return [...this.runs.values()];
  }

  async create(runId: string, project: string): Promise<RunOutbox> {
    const run = await RunOutbox.create(this.root, {
      runId,
      project,
      createdAt: new Date().toISOString(),
    });
    this.track(run);
    return run;
  }

  async remove(runId: string): Promise<void> {
    const run = this.runs.get(runId);
    if (run === undefined) return;
    this.runs.delete(runId);
    const removal = run.remove();
    this.removals.add(removal);
    try {
      await removal;
    } finally {
      this.removals.delete(removal);
    }
  }

  async release(): Promise<void> {
    await Promise.all([...this.removals, ...this.list().map((run) => run.release())]);
  }
}
