import { randomUUID } from "node:crypto";
import { watch } from "node:fs";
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
  const quote = (value: string) => `'${value.replaceAll("'", `'\\''`)}'`;
  await writeFile(
    executable,
    `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(FAKE_CLI)} ${quote(script)} ${quote(record)} "$@"\n`,
  );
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
    until: async (ready, timeoutMs = 15_000) => {
      // Woken by every change in the folder (the fake appends to its record), and checked once
      // at the start in case it is already true.
      const watcher = watch(folder);
      try {
        const deadline = AbortSignal.timeout(timeoutMs);
        for (;;) {
          const record = await read();
          if (ready(record)) return record;
          const changed = new Promise<void>((resolve, reject) => {
            watcher.once("change", () => {
              resolve();
            });
            deadline.addEventListener(
              "abort",
              () => {
                reject(
                  new Error(
                    `the fake CLI's record didn't get there within ${String(timeoutMs)} ms: ${JSON.stringify(record).slice(0, 500)}`,
                  ),
                );
              },
              { once: true },
            );
          });
          await changed;
        }
      } finally {
        watcher.close();
      }
    },
    dispose: () => rm(folder, { recursive: true, force: true }),
  };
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
      output.push({ stream, line });
      return Promise.resolve();
    },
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
      for (;;) {
        const event = await next(timeoutMs);
        if (event === undefined) {
          throw new Error(`the stream ended before a ${type} event (events: ${types(events)})`);
        }
        if (event.type === type) return event;
      }
    },
    rest: async (timeoutMs) => {
      const start = events.length;
      while ((await next(timeoutMs)) !== undefined) {
        // collecting
      }
      return events.slice(start);
    },
    dispose: async () => {
      // The runner's order (finalizeRun): end the processes first, so a read still pending
      // after a timeout can finish; then close the stream, bounded, since its return() queues
      // behind that read.
      abort.abort();
      for (const agent of registered) await agent.terminate(1_000).catch(() => undefined);
      await Promise.race([
        (async () => iterator.return?.())().catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, 2_000).unref()),
      ]);
      for (const agent of registered) await agent.terminate(1_000).catch(() => undefined);
      Reflect.deleteProperty(process.env, RUNNER_ENV_MARKER);
      await rm(workdir, { recursive: true, force: true });
    },
  };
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
