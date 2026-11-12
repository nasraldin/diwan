import { randomUUID } from "node:crypto";
import { type FSWatcher, watch } from "node:fs";
import { chmod, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { RUN_EVENT_TEXT_MAX, RunEvent, type RunSpec } from "@diwan/contracts";

import {
  type AdapterEvent,
  type AgentAdapter,
  agentEnvironment,
  type OutputStream,
  type RunContext,
} from "../adapter.js";
import type { AgentProcess } from "../process.js";

/** The fake CLI's entry point (run by Node directly; it has no imports of its own). */
export const FAKE_CLI = fileURLToPath(new URL("./fake-cli.ts", import.meta.url));

/** In the run's environment: the agent must see it. */
export const RUN_ENV_MARKER = "DIWAN_CONTRACT_RUN_VALUE";
/** Only in the runner's own environment: the agent must never see it (docs/14 §2). */
export const RUNNER_ENV_MARKER = "DIWAN_CONTRACT_RUNNER_ONLY";

/** What the fake CLI recorded about its runs (see fake-cli.ts). */
export interface FakeRecord {
  /** One entry per time the fake was started: its arguments, folder and env names. */
  starts: { argv: string[]; cwd: string; env: string[]; pid: number }[];
  /** Every stdin line any start read, in order. */
  stdin: string[];
  stdinEnded: boolean;
}

/** A temporary folder with an executable that plays `script` with the fake CLI. */
export interface FakeCli {
  executable: string;
  read(): Promise<FakeRecord>;
  /**
   * Resolves once the record satisfies `ready` (say, the fake has read the prompt), so a test
   * acts only when the fake CLI is really there: a barrier on what it recorded, not a sleep.
   */
  until(ready: (record: FakeRecord) => boolean, timeoutMs?: number): Promise<FakeRecord>;
  dispose(): Promise<void>;
}

export async function fakeCli(script: string): Promise<FakeCli> {
  const folder = await realpath(await mkdtemp(join(tmpdir(), "diwan-fake-cli-")));
  const executable = join(folder, "agent");
  const record = join(folder, "record.jsonl");
  const quote = (value: string) => {
    const escaped = value.replaceAll("'", String.raw`'\''`);
    return `'${escaped}'`;
  };
  const shebang = [
    "#!/bin/sh",
    `exec ${quote(process.execPath)} ${quote(FAKE_CLI)} ${quote(script)} ${quote(record)} "$@"`,
    "",
  ].join("\n");
  await writeFile(executable, shebang);
  await chmod(executable, 0o755);
  const read = async (): Promise<FakeRecord> => {
    const text = await readFile(record, "utf8").catch(() => "");
    const result: FakeRecord = { starts: [], stdin: [], stdinEnded: false };
    for (const line of text.split("\n")) {
      if (line === "") continue;
      const entry = JSON.parse(line) as Record<string, unknown>;
      if ("argv" in entry) result.starts.push(entry as FakeRecord["starts"][number]);
      else if (typeof entry["stdin"] === "string") result.stdin.push(entry["stdin"]);
      else if (entry["stdinEnd"] === true) result.stdinEnded = true;
    }
    return result;
  };
  return {
    executable,
    read,
    until: (ready, timeoutMs = 15_000) => waitForRecord(folder, read, ready, timeoutMs),
    dispose: () => rm(folder, { recursive: true, force: true }),
  };
}

/** How often the barrier looks again at the latest, watched or not. */
const POLL_MS = 20;

/**
 * Resolves once `ready(record)` holds. Every change in the folder is counted by a watcher set
 * up *before* each read, so a change that lands during a read is never lost: the barrier
 * reads again whenever the count moved. Either way it looks again every {@link POLL_MS} ms, so a
 * watcher that misses an event (or a folder that can't be watched) only costs one poll. Bounded by `timeoutMs`; the watcher and timer are always cleaned up.
 */
export async function waitForRecord(
  folder: string,
  read: () => Promise<FakeRecord>,
  ready: (record: FakeRecord) => boolean,
  timeoutMs: number,
  /** `fs.watch`; a test passes a watcher that misbehaves. */
  watchFolder: typeof watch = watch,
): Promise<FakeRecord> {
  let changes = 0;
  let wake: (() => void) | undefined;
  const bump = () => {
    changes += 1;
    wake?.();
  };
  let watcher: FSWatcher | undefined;
  try {
    watcher = watchFolder(folder, bump);
    watcher.on("error", () => {
      // From here on, poll.
      watcher?.close();
      watcher = undefined;
      wake?.();
    });
  } catch {
    // Too many watchers open (EMFILE) or no watch support: poll instead.
    watcher = undefined;
  }
  const deadline = Date.now() + timeoutMs;
  try {
    let result: Awaited<ReturnType<typeof read>> | undefined;
    const step = async (): Promise<boolean> => {
      const seen = changes;
      const record = await read();
      if (ready(record)) {
        result = record;
        return false;
      }
      const left = deadline - Date.now();
      if (left <= 0) {
        throw new Error(
          `the fake CLI's record didn't get there within ${String(timeoutMs)} ms: ${JSON.stringify(record).slice(0, 500)}`,
        );
      }
      // A change during the read: read again at once. Otherwise wait for one (or the poll).
      if (changes !== seen) return true;
      await new Promise<void>((resolve) => {
        // Always a bounded look again: a watcher can miss or delay an event (macOS FSEvents
        // under load), and then only the deadline would end the wait. Its notifications only
        // wake the barrier early.
        const timer = setTimeout(resolve, Math.min(POLL_MS, left));
        wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      wake = undefined;
      return true;
    };
    const __poll_step = (): Promise<void> =>
      step().then((again) => (again ? __poll_step() : undefined));
    await __poll_step();
    if (result === undefined) {
      throw new Error("the fake CLI's record was never read");
    }
    return result;
  } finally {
    watcher?.close();
  }
}

/** One run of an adapter outside the runner, with everything the runner would give it. */
export interface ContractRun {
  spec: RunSpec;
  context: RunContext;
  abort: AbortController;
  /** Raw output the adapter wrote to the run log. */
  output: { stream: OutputStream; line: string }[];
  /** Processes the adapter registered. */
  registered: AgentProcess[];
  /** The adapter's stream. */
  iterator: AsyncIterator<AdapterEvent>;
  /** Events read so far. */
  events: AdapterEvent[];
  /** Reads the next event, or undefined when the stream ended. Fails after `timeoutMs`. */
  next(timeoutMs?: number): Promise<AdapterEvent | undefined>;
  /** Reads events until one matches, and returns it. */
  until(type: AdapterEvent["type"], timeoutMs?: number): Promise<AdapterEvent>;
  /** Reads to the end of the stream and returns every event. */
  rest(timeoutMs?: number): Promise<AdapterEvent[]>;
  dispose(): Promise<void>;
}

export const CONTRACT_PROMPT = "Diwan contract prompt 7f3c: reply with OK";

export interface StartOptions {
  prompt?: string;
  /** The run's secret values: `RunContext.redact` replaces them, as the runner's Redactor does. */
  secrets?: readonly string[];
  /** Called as each process is registered (the n-th, from 0), before the adapter goes on. */
  onRegister?: (agent: AgentProcess, index: number) => void;
}

export async function startRun(
  adapter: AgentAdapter,
  options: StartOptions = {},
): Promise<ContractRun> {
  const prompt = options.prompt ?? CONTRACT_PROMPT;
  const workdir = await realpath(await mkdtemp(join(tmpdir(), "diwan-contract-run-")));
  const abort = new AbortController();
  const output: ContractRun["output"] = [];
  const registered: AgentProcess[] = [];
  const spec: RunSpec = {
    runId: randomUUID(),
    adapter: adapter.id,
    providerAccountId: randomUUID(),
    workspace: "personal",
    project: "diwan",
    taskKey: "DIW-1",
    slug: "contract",
    baseBranch: "main",
    prompt,
    secrets: [],
    folder: null,
  };
  // Built the way RunManager builds it: an allow-list of the runner's environment plus the run's
  // own values, with a runner-only variable present that must not reach the agent.
  process.env[RUNNER_ENV_MARKER] = "runner";
  const env = agentEnvironment(process.env, adapter.envAllowlist ?? [], {
    [RUN_ENV_MARKER]: "run",
  });
  const context: RunContext = {
    workdir,
    env,
    signal: abort.signal,
    output: (stream, line) => {
      // As the runner's run log stores it: each write redacted on its own.
      output.push({ stream, line: redactWith(options.secrets ?? [], line) });
      return Promise.resolve();
    },
    redact: (text) => redactWith(options.secrets ?? [], text),
    register: (agent) => {
      registered.push(agent);
      options.onRegister?.(agent, registered.length - 1);
    },
  };
  const iterator = adapter.start(spec, context)[Symbol.asyncIterator]();
  const events: AdapterEvent[] = [];
  const next = async (timeoutMs = 15_000): Promise<AdapterEvent | undefined> => {
    let timer: NodeJS.Timeout | undefined;
    const step = await Promise.race([
      iterator.next(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`no event within ${String(timeoutMs)} ms (so far: ${types(events)})`));
        }, timeoutMs);
      }),
    ]).finally(() => {
      clearTimeout(timer);
    });
    if (step.done === true) return undefined;
    checkEvent(step.value);
    events.push(step.value);
    return step.value;
  };
  return {
    spec,
    context,
    abort,
    output,
    registered,
    iterator,
    events,
    next,
    until: async (type, timeoutMs) => {
      let matched: (typeof events)[number] | undefined;
      const step = async (): Promise<boolean> => {
        if (matched !== undefined) return false;
        const event = await next(timeoutMs);
        if (event === undefined) {
          throw new Error(`the stream ended before a ${type} event (events: ${types(events)})`);
        }
        if (event.type === type) {
          matched = event;
          return false;
        }
        return true;
      };
      const poll = (): Promise<void> => step().then((again) => (again ? poll() : undefined));
      await poll();
      if (matched === undefined) {
        throw new Error(`the stream ended before a matched event (events: ${types(events)})`);
      }
      return matched;
    },
    rest: async (timeoutMs) => {
      const start = events.length;
      const collect = async (): Promise<boolean> => (await next(timeoutMs)) !== undefined;
      const poll = (): Promise<void> => collect().then((again) => (again ? poll() : undefined));
      await poll();
      return events.slice(start);
    },
    dispose: async () => {
      // The runner's order (finalizeRun): end the processes first, so a read still pending
      // after a timeout can finish; then close the stream, bounded, since its return() queues
      // behind that read.
      abort.abort();
      await Promise.all(registered.map((agent) => agent.terminate(1_000).catch(() => undefined)));
      await Promise.race([
        (async () => iterator.return?.())().catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, 2_000).unref()),
      ]);
      await Promise.all(registered.map((agent) => agent.terminate(1_000).catch(() => undefined)));
      Reflect.deleteProperty(process.env, RUNNER_ENV_MARKER);
      await rm(workdir, { recursive: true, force: true });
    },
  };
}

/** What the runner's redaction marker is replaced with in tests. */
export const REDACTED = "[redacted]";

/** Replaces each secret, longest first (like the runner's Redactor). */
export function redactWith(secrets: readonly string[], text: string): string {
  let result = text;
  for (const secret of [...secrets].sort((a, b) => b.length - a.length)) {
    if (secret !== "") result = result.replaceAll(secret, REDACTED);
  }
  return result;
}

const types = (events: readonly AdapterEvent[]) => events.map((event) => event.type).join(", ");

/** Text the runner would shorten before it stores the event (it caps every text field). */
function shortened(value: unknown): unknown {
  if (typeof value === "string") {
    return value.length > RUN_EVENT_TEXT_MAX ? value.slice(0, RUN_EVENT_TEXT_MAX) : value;
  }
  if (Array.isArray(value)) return value.map(shortened);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shortened(item)]));
  }
  return value;
}

/**
 * Every event must be a valid `RunEvent` once the runner adds the envelope (and shortens long
 * text), so the server accepts it.
 */
export function checkEvent(event: AdapterEvent): void {
  const result = RunEvent.safeParse({
    ...(shortened(event) as AdapterEvent),
    runId: randomUUID(),
    seq: 0,
    at: new Date().toISOString(),
  });
  if (!result.success) {
    throw new Error(
      `invalid ${event.type} event ${JSON.stringify(event).slice(0, 500)}: ${result.error.message}`,
    );
  }
}

/** Whether every registered process has exited (and its output was read). */
export async function allExited(
  processes: readonly AgentProcess[],
  timeoutMs = 5_000,
): Promise<boolean> {
  const exited = Promise.all(processes.map((agent) => agent.exited)).then(() => true);
  const late = new Promise<boolean>((resolve) => {
    setTimeout(() => {
      resolve(false);
    }, timeoutMs).unref();
  });
  return Promise.race([exited, late]);
}
