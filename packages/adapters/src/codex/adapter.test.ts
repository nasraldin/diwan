import { randomUUID } from "node:crypto";
import { access, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import type { RunSpec } from "@diwan/contracts";
import { RunEvent } from "@diwan/contracts";
import { afterEach, describe, expect, it } from "vitest";

import type { AdapterEvent, RunContext } from "../adapter.js";
import type { AgentProcess } from "../process.js";
import { CodexAdapter, APP_CODEX_NOTE } from "./adapter.js";
import { SUPPORTED_CODEX_VERSION } from "./version.js";

const fixtures = fileURLToPath(new URL("./fixtures/", import.meta.url));
const transcript = (name: string) => join(fixtures, SUPPORTED_CODEX_VERSION, `${name}.jsonl`);
const fakeCodex = join(fixtures, "fake-codex.mjs");

interface Harness {
  adapter: CodexAdapter;
  spec: RunSpec;
  context: RunContext;
  abort: AbortController;
  registered: AgentProcess[];
  logged: string[];
  calls: () => Promise<{ args: string[]; stdin: string }[]>;
}

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

async function harness(
  options: { turns?: string[]; env?: Record<string, string>; command?: string; now?: Date } = {},
): Promise<Harness> {
  const dir = await mkdtemp(join(tmpdir(), "app-codex-test-"));
  cleanups.push(() => rm(dir, { recursive: true, force: true }));
  const workdir = join(dir, "work");
  await mkdir(workdir);
  const log = join(dir, "calls.jsonl");
  const abort = new AbortController();
  const registered: AgentProcess[] = [];
  const logged: string[] = [];
  const now = options.now;
  const adapter = new CodexAdapter({
    command: options.command ?? fakeCodex,
    interruptGraceMs: 2_000,
    ...(now === undefined ? {} : { now: () => now }),
  });
  const spec: RunSpec = {
    runId: randomUUID(),
    adapter: "codex",
    providerAccountId: randomUUID(),
    workspace: "personal",
    project: "diwan",
    taskKey: "DIW-110",
    slug: "codex-adapter",
    baseBranch: "main",
    prompt: "Add a greeting to README.md.",
    secrets: [],
    folder: null,
  };
  const context: RunContext = {
    workdir,
    env: {
      PATH: process.env["PATH"] ?? "",
      HOME: dir,
      FAKE_CODEX_LOG: log,
      FAKE_CODEX_TURNS: (options.turns ?? []).map(transcript).join(","),
      ...options.env,
    },
    output: (stream, line) => {
      logged.push(`${stream} ${line}`);
      return Promise.resolve();
    },
    signal: abort.signal,
    redact: (text) => text,
    register: (agent) => {
      registered.push(agent);
    },
  };
  const calls = async () => {
    try {
      return (await readFile(log, "utf8"))
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as { args: string[]; stdin: string });
    } catch {
      return [];
    }
  };
  return { adapter, spec, context, abort, registered, logged, calls };
}

/** Runs the stream to its end; `react` sees each event as it arrives. */
async function collect(
  h: Harness,
  react: (event: AdapterEvent) => Promise<void> | void = () => undefined,
): Promise<AdapterEvent[]> {
  const events: AdapterEvent[] = [];
  for await (const event of h.adapter.start(h.spec, h.context)) {
    // Every event fits the published RunEvent contract once the runner adds its envelope.
    RunEvent.parse({
      ...event,
      runId: h.spec.runId,
      seq: events.length,
      at: new Date().toISOString(),
    });
    events.push(event);
    await react(event);
  }
  return events;
}

/** What every turn runs with, the prompt read from stdin (`-`). */
const execArgs = (workdir: string, schema: string) => [
  "exec",
  "--json",
  "--ignore-user-config",
  "--sandbox",
  "workspace-write",
  "--cd",
  workdir,
  "--output-schema",
  schema,
  "--config",
  'approval_policy="never"',
  "--config",
  "sandbox_workspace_write.network_access=false",
  "-",
];

const types = (events: AdapterEvent[]) => events.map((event) => event.type);

function gone(agent: AgentProcess): boolean {
  try {
    process.kill(-agent.pid, 0);
    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ESRCH";
  }
}

describe("CodexAdapter", () => {
  it.each(["answer", "pause", "abort"] as const)(
    "wakes a suspended question when the owner chooses %s",
    async (action) => {
      const h = await harness({ turns: ["question", "answer"] });
      const stream = h.adapter.start(h.spec, h.context)[Symbol.asyncIterator]();
      let question = await stream.next();
      while (!question.done && question.value.type !== "question") question = await stream.next();
      if (question.done) throw new Error("Codex ended the stream before the question");

      const next = stream.next();
      try {
        expect(await Promise.race([next, setImmediate("waiting")])).toBe("waiting");
        expect(await h.calls()).toHaveLength(1);
        if (action === "pause") {
          await h.adapter.pause(h.spec.runId);
          expect((await next).done).toBe(true);
          expect(await h.calls()).toHaveLength(1);
        } else if (action === "abort") {
          h.abort.abort();
          expect((await next).value).toEqual({
            type: "finished",
            payload: { outcome: "cancelled" },
          });
          expect(await h.calls()).toHaveLength(1);
        } else {
          await h.adapter.send(h.spec.runId, "Use the existing README.");
          const events = [];
          for (let step = await next; !step.done; step = await stream.next())
            events.push(step.value);
          expect(events.at(-1)).toEqual({ type: "finished", payload: { outcome: "succeeded" } });
          expect((await h.calls())[1]?.stdin).toBe("Use the existing README.");
        }
      } finally {
        h.abort.abort();
        await stream.return?.();
      }
    },
  );

  it("start · activity · command · usage · finish: runs codex exec and maps its events", async () => {
    const h = await harness({ turns: ["command"] });
    const events = await collect(h);
    expect(events[0]).toEqual({
      type: "started",
      payload: { adapter: "codex", adapterVersion: h.adapter.version },
    });
    expect(types(events)).toContain("activity");
    expect(types(events)).toContain("command");
    expect(events.filter((event) => event.type === "usage")).toHaveLength(1);
    expect(events.at(-1)).toEqual({ type: "finished", payload: { outcome: "succeeded" } });

    const [call] = await h.calls();
    const schema = call?.args[call.args.indexOf("--output-schema") + 1] ?? "";
    // The exact argv: only Diwan's flags decide sandbox, approvals and config (docs/06 §3a).
    expect(call?.args).toEqual(execArgs(h.context.workdir, schema));
    // The prompt (task content, AGENTS.md instructions included) arrives on stdin.
    expect(call?.stdin).toBe(`${h.spec.prompt}${APP_CODEX_NOTE}`);
    expect(schema.startsWith(h.context.workdir)).toBe(false);
    await expect(access(schema)).rejects.toThrow();
    // The version probe and the turn were both registered, and both are gone.
    expect(h.registered).toHaveLength(2);
    for (const agent of h.registered) expect(gone(agent)).toBe(true);
    expect(h.logged.some((line) => line.startsWith("stdout {"))).toBe(true);
  });

  it("question: asks, waits for send(), resumes the same thread with the answer, then finishes", async () => {
    const h = await harness({ turns: ["question", "answer"] });
    const events = await collect(h, async (event) => {
      if (event.type === "question") await h.adapter.send(h.spec.runId, "Call it hello.txt.");
    });
    const question = events.find((event) => event.type === "question");
    expect(question?.payload).toMatchObject({ text: expect.stringMatching(/\?/) as unknown });
    // Codex reports the thread's running total; each Diwan usage event is that turn's share.
    expect(events.filter((event) => event.type === "usage").map((event) => event.payload)).toEqual([
      { inputTokens: 1108, outputTokens: 29, cacheTokens: 22656, costUsd: null, exact: false },
      { inputTokens: 258, outputTokens: 28, cacheTokens: 23552, costUsd: null, exact: false },
    ]);
    expect(events.at(-1)).toEqual({ type: "finished", payload: { outcome: "succeeded" } });

    const calls = await h.calls();
    expect(calls).toHaveLength(2);
    const threadId = JSON.parse(
      (await readFile(transcript("question"), "utf8")).split("\n")[0] ?? "{}",
    ) as { thread_id: string };
    const resume = calls[1]?.args ?? [];
    const schema = resume[resume.indexOf("--output-schema") + 1] ?? "";
    expect(resume).toEqual([
      ...execArgs(h.context.workdir, schema).slice(0, -1),
      "resume",
      threadId.thread_id,
      "-",
    ]);
    expect(calls[1]?.stdin).toBe("Call it hello.txt.");
  });

  it("rate_limited: the real usage-limit transcript ends the stream without finished", async () => {
    const h = await harness({ turns: ["rate-limited"], now: new Date(2026, 10, 9, 4, 5) });
    const events = await collect(h);
    expect(types(events)).toEqual(["started", "rate_limited"]);
    expect(events[1]).toEqual({
      type: "rate_limited",
      payload: { resetAt: new Date(2026, 10, 9, 4, 50).toISOString() },
    });
  });

  it("signed out: a non-retryable error that says to run codex login, then failed", async () => {
    const h = await harness({ turns: ["signed-out"] });
    const events = await collect(h);
    expect(events.slice(-2)).toEqual([
      {
        type: "error",
        payload: {
          message:
            "Codex isn't signed in on this machine, or its sign-in has expired. Run `codex login` on this machine, then retry the run.",
          retryable: false,
          code: null,
        },
      },
      { type: "finished", payload: { outcome: "failed" } },
    ]);
    // Codex's own retries (“Reconnecting… 2/5”) are not reported as errors of their own.
    expect(events.filter((event) => event.type === "error")).toHaveLength(1);
  });

  it("refuses another Codex CLI version with an actionable error, before running anything", async () => {
    const h = await harness({
      turns: ["command"],
      env: { FAKE_CODEX_VERSION: "codex-cli 0.166.1" },
    });
    const events = await collect(h);
    expect(events).toEqual([
      {
        type: "error",
        payload: {
          message: `This machine has Codex CLI 0.166.1, and Diwan supports ${SUPPORTED_CODEX_VERSION}. Install it with \`npm install -g @openai/codex@${SUPPORTED_CODEX_VERSION}\`, then retry the run.`,
          retryable: false,
          code: null,
        },
      },
      { type: "finished", payload: { outcome: "failed" } },
    ]);
    expect(await h.calls()).toEqual([]);
  });

  it("says how to install Codex when it is not on PATH", async () => {
    const h = await harness({ command: "codex-not-installed-for-diwan-tests" });
    const events = await collect(h);
    expect(events[0]).toMatchObject({
      type: "error",
      payload: {
        message: expect.stringContaining("can't find the Codex CLI") as unknown,
        retryable: false,
      },
    });
    expect(events.at(-1)).toEqual({ type: "finished", payload: { outcome: "failed" } });
  });

  it("stop mid-turn ends the process group and finishes cancelled", async () => {
    const h = await harness({ turns: ["command"], env: { FAKE_CODEX_HOLD: "4" } });
    let acted = false;
    const events = await collect(h, async (event) => {
      // The first activity comes from the held turn: Codex is mid-turn.
      if (event.type === "activity" && !acted) {
        acted = true;
        await h.adapter.stop(h.spec.runId);
      }
    });
    expect(events.at(-1)).toEqual({ type: "finished", payload: { outcome: "cancelled" } });
    for (const agent of h.registered) expect(gone(agent)).toBe(true);
  });

  it("pause mid-turn interrupts Codex (SIGINT) and ends the stream without finished", async () => {
    const h = await harness({ turns: ["command"], env: { FAKE_CODEX_HOLD: "4" } });
    let acted = false;
    const events = await collect(h, async (event) => {
      if (event.type === "activity" && !acted) {
        acted = true;
        await h.adapter.pause(h.spec.runId);
      }
    });
    expect(types(events)).not.toContain("finished");
    for (const agent of h.registered) expect(gone(agent)).toBe(true);
  });

  it("a message sent mid-turn interrupts the turn and resumes the thread with it", async () => {
    const h = await harness({ turns: ["command", "answer"], env: { FAKE_CODEX_HOLD: "4" } });
    let sent = false;
    const events = await collect(h, async (event) => {
      if (!sent && event.type === "activity") {
        sent = true;
        await h.adapter.send(h.spec.runId, "Stop and write the test first.");
      }
    });
    const calls = await h.calls();
    expect(calls).toHaveLength(2);
    expect(calls[1]?.args).toContain("resume");
    expect(calls[1]?.stdin).toBe("Stop and write the test first.");
    expect(events.at(-1)).toEqual({ type: "finished", payload: { outcome: "succeeded" } });
  });

  it("a stop that lands while the last turn's usage is delivered finishes cancelled (R1)", async () => {
    const h = await harness({ turns: ["command"] });
    const events = await collect(h, async (event) => {
      if (event.type === "usage") await h.adapter.stop(h.spec.runId);
    });
    expect(events.at(-1)).toEqual({ type: "finished", payload: { outcome: "cancelled" } });
    expect(events.filter((event) => event.type === "finished")).toHaveLength(1);
  });

  it("a message that lands while the final summary is delivered resumes the thread (R1)", async () => {
    const h = await harness({ turns: ["command", "answer"] });
    let sent = false;
    const events = await collect(h, async (event) => {
      if (!sent && event.type === "activity" && event.payload.summary.startsWith("`ls` lists")) {
        sent = true;
        await h.adapter.send(h.spec.runId, "Now list hidden files too.");
      }
    });
    const calls = await h.calls();
    expect(calls).toHaveLength(2);
    expect(calls[1]?.args).toContain("resume");
    expect(calls[1]?.stdin).toBe("Now list hidden files too.");
    expect(events.filter((event) => event.type === "finished")).toEqual([
      { type: "finished", payload: { outcome: "succeeded" } },
    ]);
  });

  it("a message sent mid-turn reaches a Codex that ignores SIGINT: bounded, then resumed (R2)", async () => {
    const h = await harness({
      turns: ["command", "answer"],
      env: { FAKE_CODEX_HOLD: "4", FAKE_CODEX_IGNORE_SIGINT: "1" },
    });
    let sent = false;
    const started = Date.now();
    const events = await collect(h, async (event) => {
      if (!sent && event.type === "activity") {
        sent = true;
        await h.adapter.send(h.spec.runId, "Stop and write the test first.");
      }
    });
    const calls = await h.calls();
    expect(calls).toHaveLength(2);
    expect(calls[1]?.stdin).toBe("Stop and write the test first.");
    expect(events.at(-1)).toEqual({ type: "finished", payload: { outcome: "succeeded" } });
    // interruptGraceMs (2 s in this harness) and the terminate grace, not forever.
    expect(Date.now() - started).toBeLessThan(10_000);
    for (const agent of h.registered) expect(gone(agent)).toBe(true);
  });

  it("stop while waiting for an answer, and the abort signal, finish cancelled", async () => {
    const stopped = await harness({ turns: ["question"] });
    const viaStop = await collect(stopped, async (event) => {
      if (event.type === "question") await stopped.adapter.stop(stopped.spec.runId);
    });
    expect(viaStop.at(-1)).toEqual({ type: "finished", payload: { outcome: "cancelled" } });

    const aborted = await harness({ turns: ["question"] });
    const viaAbort = await collect(aborted, (event) => {
      if (event.type === "question") aborted.abort.abort();
    });
    expect(viaAbort.at(-1)).toEqual({ type: "finished", payload: { outcome: "cancelled" } });
  });

  it("honours stop and pause that arrive before anything started", async () => {
    const stopped = await harness({ turns: ["command"] });
    const stream = stopped.adapter.start(stopped.spec, stopped.context);
    await stopped.adapter.stop(stopped.spec.runId);
    const events: AdapterEvent[] = [];
    for await (const event of stream) events.push(event);
    expect(events).toEqual([{ type: "finished", payload: { outcome: "cancelled" } }]);

    const paused = await harness({ turns: ["command"] });
    const pausedStream = paused.adapter.start(paused.spec, paused.context);
    await paused.adapter.pause(paused.spec.runId);
    const pausedEvents: AdapterEvent[] = [];
    for await (const event of pausedStream) pausedEvents.push(event);
    expect(pausedEvents).toEqual([]);
    expect(stopped.registered).toEqual([]);
    expect(paused.registered).toEqual([]);
  });

  it("throws for runs it does not know", async () => {
    const h = await harness();
    await expect(h.adapter.send(randomUUID(), "hi")).rejects.toThrow(/no run/);
    await expect(h.adapter.pause(randomUUID())).rejects.toThrow(/no run/);
    await expect(h.adapter.stop(randomUUID())).rejects.toThrow(/no run/);
  });

  it("detect: installed, version and sign-in state, with only the allow-listed environment", async () => {
    const previous = { home: process.env["CODEX_HOME"] };
    try {
      process.env["CODEX_HOME"] = "/nonexistent/codex-home";
      expect(await new CodexAdapter({ command: fakeCodex }).detect()).toEqual({
        id: "codex",
        installed: true,
        version: SUPPORTED_CODEX_VERSION,
        signedIn: true,
      });
      process.env["CODEX_HOME"] = "/nonexistent/logged-out";
      expect((await new CodexAdapter({ command: fakeCodex }).detect()).signedIn).toBe(false);
    } finally {
      if (previous.home === undefined) delete process.env["CODEX_HOME"];
      else process.env["CODEX_HOME"] = previous.home;
    }
    expect(
      await new CodexAdapter({ command: "codex-not-installed-for-diwan-tests" }).detect(),
    ).toEqual({
      id: "codex",
      installed: false,
      version: null,
      signedIn: false,
    });
  });
});
