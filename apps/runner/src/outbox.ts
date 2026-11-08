import { randomUUID } from "node:crypto";
import {
  type FileHandle,
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  rm,
  truncate,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";

import { RunEvent } from "@diwan/contracts";
import { z } from "zod";

/** What the outbox keeps about a run besides its events. */
const RunMeta = z.object({ runId: z.uuid(), project: z.string().min(1), createdAt: z.string() });
type RunMeta = z.infer<typeof RunMeta>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A stored event line is broken somewhere other than at the very end (not a torn write). */
export class OutboxCorruptError extends Error {
  constructor(file: string, line: number) {
    super(`${file} is damaged at line ${String(line)}`);
    this.name = "OutboxCorruptError";
  }
}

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
}

/**
 * One run's events on disk, until the server has stored them (docs/03 §6: “runners reconnect and
 * replay buffered events”). `events.jsonl` is append-only and fsynced before an event counts as
 * written; `acked` holds the highest seq the server confirmed; `closed` marks a run that will
 * write nothing more. A torn last line (power loss mid-write) is dropped on open.
 */
export class RunOutbox {
  readonly runId: string;
  readonly meta: RunMeta;
  private readonly folder: string;
  private handle: FileHandle;
  /** Events not yet acked, in seq order. */
  private unacked: RunEvent[];
  private buffer: string[] = [];
  private flushing: Promise<void> = Promise.resolve();
  private scheduled: Promise<void> | undefined;
  private written: number;
  private ackedSeq: number;
  private isClosed: boolean;
  /** The next seq to hand out. */
  nextSeq: number;
  /** Called when events become durable (safe to send). */
  onDurable: () => void = () => undefined;

  private constructor(
    folder: string,
    meta: RunMeta,
    handle: FileHandle,
    events: RunEvent[],
    acked: number,
    closed: boolean,
  ) {
    this.folder = folder;
    this.meta = meta;
    this.runId = meta.runId;
    this.handle = handle;
    this.ackedSeq = acked;
    this.unacked = events.filter((event) => event.seq > acked);
    this.nextSeq = (events.at(-1)?.seq ?? -1) + 1;
    this.written = this.nextSeq - 1;
    this.isClosed = closed;
  }

  static async create(root: string, meta: RunMeta): Promise<RunOutbox> {
    const folder = join(root, meta.runId);
    await mkdir(folder, { recursive: true, mode: 0o700 });
    await writeAtomic(join(folder, "meta.json"), JSON.stringify(RunMeta.parse(meta)));
    const handle = await open(join(folder, "events.jsonl"), "a", 0o600);
    return new RunOutbox(folder, meta, handle, [], -1, false);
  }

  static async load(folder: string): Promise<RunOutbox> {
    const meta = RunMeta.parse(JSON.parse(await readFile(join(folder, "meta.json"), "utf8")));
    const file = join(folder, "events.jsonl");
    const text = await readFile(file, "utf8").catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return "";
      throw error;
    });
    const events: RunEvent[] = [];
    let good = 0;
    const lines = text.split("\n");
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] ?? "";
      const last = index === lines.length - 1;
      if (line === "") {
        if (!last) throw new OutboxCorruptError(file, index + 1);
        continue;
      }
      try {
        events.push(RunEvent.parse(JSON.parse(line)));
        good += Buffer.byteLength(line, "utf8") + 1;
      } catch {
        // Only the final line can be torn; anything else is damage we must not paper over.
        if (last) break;
        throw new OutboxCorruptError(file, index + 1);
      }
    }
    if (good !== Buffer.byteLength(text, "utf8")) await truncate(file, good);
    events.forEach((event, index) => {
      if (event.seq !== index) throw new OutboxCorruptError(file, index + 1);
    });
    const ackedText = await readFile(join(folder, "acked"), "utf8").catch(() => "-1");
    const acked = Number.parseInt(ackedText, 10);
    const closed = await readFile(join(folder, "closed"), "utf8").then(
      () => true,
      () => false,
    );
    const handle = await open(file, "a", 0o600);
    return new RunOutbox(folder, meta, handle, events, Number.isNaN(acked) ? -1 : acked, closed);
  }

  get closed(): boolean {
    return this.isClosed;
  }

  get acked(): number {
    return this.ackedSeq;
  }

  /** Closed and every event acked: the outbox can go. */
  get done(): boolean {
    return this.isClosed && this.ackedSeq >= this.nextSeq - 1;
  }

  /**
   * Appends an event whose seq is {@link nextSeq}. Resolves once it is on disk; appends that
   * arrive while a write is in flight share the next fsync.
   */
  append(event: RunEvent): Promise<void> {
    if (this.isClosed) return Promise.reject(new Error(`run ${this.runId} is closed`));
    if (event.seq !== this.nextSeq) {
      return Promise.reject(
        new Error(`expected seq ${String(this.nextSeq)}, got ${String(event.seq)}`),
      );
    }
    this.nextSeq += 1;
    this.unacked.push(event);
    this.buffer.push(`${JSON.stringify(RunEvent.parse(event))}\n`);
    this.scheduled ??= this.flushing = this.flushing.then(async () => {
      this.scheduled = undefined;
      const lines = this.buffer;
      this.buffer = [];
      await this.handle.appendFile(lines.join(""));
      await this.handle.datasync();
      this.written += lines.length;
      this.onDurable();
    });
    return this.scheduled;
  }

  /** Durable events the server has not acked yet, oldest first, at most `limit`. */
  pending(limit: number): RunEvent[] {
    return this.unacked.filter((event) => event.seq <= this.written).slice(0, limit);
  }

  /** Records that the server stored every event up to `seq`. */
  async ack(seq: number): Promise<void> {
    if (seq <= this.ackedSeq) return;
    this.ackedSeq = Math.min(seq, this.written);
    this.unacked = this.unacked.filter((event) => event.seq > this.ackedSeq);
    await writeAtomic(join(this.folder, "acked"), String(this.ackedSeq));
  }

  /** The run writes nothing more; waits for pending writes first. */
  async close(): Promise<void> {
    await this.flushing;
    this.isClosed = true;
    await writeFile(join(this.folder, "closed"), new Date().toISOString(), { mode: 0o600 });
    // Lets the sender drop a run whose events were all acked before it closed.
    this.onDurable();
  }

  /** Deletes the run's outbox (done, or refused by the server). */
  async remove(): Promise<void> {
    await this.flushing;
    await this.handle.close().catch(() => undefined);
    await rm(this.folder, { recursive: true, force: true });
  }

  /** Closes the file handle without changing anything (runner shutdown). */
  async release(): Promise<void> {
    await this.flushing;
    await this.handle.close().catch(() => undefined);
  }
}

/** Every run outbox under `.diwan/outbox`. */
export class Outbox {
  readonly root: string;
  private readonly runs = new Map<string, RunOutbox>();
  /** Called when any run has new durable events. */
  onDurable: () => void = () => undefined;

  private constructor(root: string) {
    this.root = root;
  }

  static async open(root: string): Promise<Outbox> {
    const outbox = new Outbox(root);
    await mkdir(root, { recursive: true, mode: 0o700 });
    for (const entry of await readdir(root, { withFileTypes: true })) {
      if (!entry.isDirectory() || !UUID.test(entry.name)) continue;
      const run = await RunOutbox.load(join(root, entry.name));
      if (run.done) {
        await run.remove();
        continue;
      }
      outbox.track(run);
    }
    return outbox;
  }

  private track(run: RunOutbox): void {
    run.onDurable = () => {
      this.onDurable();
    };
    this.runs.set(run.runId, run);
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
    await run.remove();
  }

  async release(): Promise<void> {
    await Promise.all(this.list().map((run) => run.release()));
  }
}
