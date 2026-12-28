import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { devNull, homedir, tmpdir } from "node:os";
import { join } from "node:path";

import {
  type AdapterEvent,
  type AgentAdapter,
  type AgentProcess,
  ProcessGroupError,
} from "@diwan/adapters";
import {
  RUN_EVENT_TEXT_MAX,
  RunEvent,
  type RunSpec,
  USAGE_EVENT_MAX_COST_USD,
  USAGE_EVENT_MAX_TOKENS,
} from "@diwan/contracts";
import { pino } from "pino";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FakeAdapter } from "../test/fake-adapter.js";
import { fakeGit, withPathFirst } from "../test/fake-git.js";
import { REAL_GIT } from "../test/real-git.js";
import { git, homeWithMainClone, runSpec } from "../test/repo.js";
import { type GitCall, HardenedGit } from "./git.js";
import { FileKeyStore, KeyStoreError } from "./keystore.js";
import { Outbox } from "./outbox.js";
import { REDACTED } from "./redact.js";
import { CLEANUP_TIMEOUT, OUTBOX_FULL, RunManager, type RunManagerOptions } from "./runs.js";

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

const logger = pino({ level: process.env["APP_TEST_LOG"] ?? "silent" });

const WRITE_HANDOFF = `require('node:fs').writeFileSync('HANDOFF.md', '# Handoff\\n\\n## Status\\nDone.\\n');`;
const STARTED = `console.log('{"type":"started","payload":{"adapter":"fake","adapterVersion":"1.0.0"}}');`;
const SUCCEEDED = `console.log('{"type":"finished","payload":{"outcome":"succeeded"}}');`;
const WAIT = "setInterval(() => {}, 1000);";

async function setup(
  script: (spec: RunSpec) => string,
  options: {
    agentArgs?: string[];
    maxConcurrency?: number;
    adapters?: AgentAdapter[];
    extra?: Partial<RunManagerOptions>;
  } = {},
) {
  const { home, mainClone, cleanup } = await homeWithMainClone();
  cleanups.push(cleanup);
  const outbox = await Outbox.open(home.outbox);
  cleanups.push(() => outbox.release());
  const secrets = new FileKeyStore(join(home.internal, "test-secrets"));
  const adapter = new FakeAdapter(script, options.agentArgs);
  const runs = new RunManager({
    home,
    outbox,
    adapters: options.adapters ?? [adapter],
    maxConcurrency: options.maxConcurrency ?? 2,
    secrets,
    logger,
    machineName: "MacBook",
    shutdownGraceMs: 2_000,
    ...options.extra,
  });
  const events = (runId: string): RunEvent[] => outbox.get(runId)?.pending(100_000) ?? [];
  return { home, mainClone, outbox, secrets, adapter, runs, events };
}

const types = (events: RunEvent[]) => events.map((event) => event.type);

describe("RunManager", () => {
  it("runs an agent in its sandbox, stamps seq, checkpoints and finishes", async () => {
    const { home, mainClone, runs, events } = await setup(
      () =>
        `${STARTED} console.log('compiling…'); console.log('{"type":"activity","payload":{"summary":"Writing refund rules"}}'); require('node:fs').writeFileSync('refund.ts', 'export {};\\n'); ${WRITE_HANDOFF} ${SUCCEEDED}`,
    );
    const spec = runSpec();
    const headBefore = git(mainClone, "rev-parse", "HEAD");
    expect(await runs.start(spec)).toBeNull();
    expect(runs.activeRuns()).toEqual([spec.runId]);
    await runs.settled(spec.runId);

    const stored = events(spec.runId);
    expect(types(stored)).toEqual(["started", "activity", "checkpoint", "finished"]);
    expect(stored.map((event) => event.seq)).toEqual([0, 1, 2, 3]);
    expect(stored.every((event) => event.runId === spec.runId)).toBe(true);
    expect(stored.at(-1)?.payload).toEqual({ outcome: "succeeded" });

    const sandbox = home.worktreePath("ajrly", "AJR-142", "refund-rules");
    const checkpoint = stored[2];
    expect(checkpoint?.type === "checkpoint" && checkpoint.payload.sha).toBe(
      git(sandbox, "rev-parse", "HEAD"),
    );
    expect(git(sandbox, "log", "-1", "--format=%s")).toBe("chore(AJR-142): checkpoint");
    expect(git(sandbox, "status", "--porcelain")).toBe("");
    // FR-54: the main copy is untouched.
    expect(git(mainClone, "rev-parse", "HEAD")).toBe(headBefore);
    expect(git(mainClone, "status", "--porcelain")).toBe("");

    const log = await readFile(home.logFile("ajrly", spec.runId), "utf8");
    expect(log).toMatch(/ stdout compiling…\n/);
    expect(runs.activeRuns()).toEqual([]);
  });

  it("uses a valid fallback author for a machine name written entirely in Arabic", async () => {
    const { home, mainClone, runs } = await setup(
      () => `${STARTED} ${WRITE_HANDOFF} ${SUCCEEDED}`,
      {
        extra: { machineName: "جهاز الاختبار" },
      },
    );
    git(mainClone, "config", "--local", "user.email", "");
    const spec = runSpec();
    expect(await runs.start(spec)).toBeNull();
    await runs.settled(spec.runId);
    const worktree = home.worktreePath("ajrly", spec.taskKey, spec.slug);
    expect(git(worktree, "log", "-1", "--format=%ae")).toBe("runner@machine.diwan.invalid");
  });

  it("fails a run that did not update HANDOFF.md", async () => {
    const { runs, events } = await setup(
      () => `${STARTED} require('node:fs').writeFileSync('refund.ts', '');  ${SUCCEEDED}`,
    );
    const spec = runSpec();
    await runs.start(spec);
    await runs.settled(spec.runId);
    const stored = events(spec.runId);
    expect(types(stored)).toEqual(["started", "checkpoint", "error", "finished"]);
    expect(stored.at(-1)?.payload).toEqual({ outcome: "failed" });
    const handoffError = stored[2]?.payload as { message: string; retryable: boolean };
    expect(handoffError.message).toMatch(/HANDOFF\.md/);
    expect(handoffError.retryable).toBe(false);
  });

  it("stop cancels: the agent process ends and the run finishes cancelled", async () => {
    const { runs, adapter, events } = await setup(() => `${STARTED} ${WAIT}`);
    const spec = runSpec();
    await runs.start(spec);
    await expect.poll(() => types(events(spec.runId))).toEqual(["started"]);
    const pid = adapter.processes.get(spec.runId)?.pid ?? 0;
    expect(await runs.stop(spec.runId)).toBeNull();
    await runs.settled(spec.runId);
    expect(types(events(spec.runId))).toEqual(["started", "finished"]);
    expect(events(spec.runId).at(-1)?.payload).toEqual({ outcome: "cancelled" });
    expect(() => process.kill(pid, 0)).toThrow();
  });

  it("pause stops at a safe point: checkpoint, then paused (requested), and no finished", async () => {
    const { runs, events } = await setup(
      () => `process.on('SIGINT', () => process.exit(0)); ${STARTED} ${WRITE_HANDOFF} ${WAIT}`,
    );
    const spec = runSpec();
    await runs.start(spec);
    await expect.poll(() => types(events(spec.runId))).toEqual(["started"]);
    expect(await runs.pause(spec.runId)).toBeNull();
    await runs.settled(spec.runId);
    expect(types(events(spec.runId))).toEqual(["started", "checkpoint", "paused"]);
    expect(events(spec.runId).at(-1)?.payload).toEqual({ reason: "requested" });
  });

  it("delivers messages to the agent", async () => {
    const { runs, events } = await setup(
      () =>
        `${STARTED} ${WRITE_HANDOFF} process.stdin.on('data', (d) => { console.log(JSON.stringify({ type: 'activity', payload: { summary: 'Heard: ' + d.toString().trim() } })); ${SUCCEEDED} process.stdin.destroy(); });`,
    );
    const spec = runSpec();
    await runs.start(spec);
    await expect.poll(() => types(events(spec.runId))).toEqual(["started"]);
    expect(await runs.send(spec.runId, "Use a 30-day window")).toBeNull();
    await runs.settled(spec.runId);
    expect(events(spec.runId)[1]?.payload).toEqual({ summary: "Heard: Use a 30-day window" });
  });

  it("fills secrets from the keychain and redacts them from the log and events", async () => {
    const secret = "sk-test-0123456789abcdef";
    const { home, runs, secrets, events } = await setup(
      () =>
        `${STARTED} console.log('key is ' + process.env.PROVIDER_KEY); console.log(JSON.stringify({ type: 'activity', payload: { summary: 'Using ' + process.env.PROVIDER_KEY } })); ${WRITE_HANDOFF} ${SUCCEEDED}`,
    );
    await secrets.set("claude-api", secret);
    const spec = runSpec({ secrets: [{ env: "PROVIDER_KEY", ref: "claude-api" }] });
    await runs.start(spec);
    await runs.settled(spec.runId);
    expect(events(spec.runId)[1]?.payload).toEqual({ summary: `Using ${REDACTED}` });
    const log = await readFile(home.logFile("ajrly", spec.runId), "utf8");
    expect(log).toContain(`key is ${REDACTED}`);
    expect(log).not.toContain(secret);
    expect(JSON.stringify(events(spec.runId))).not.toContain(secret);

    expect(
      await runs.start(runSpec({ secrets: [{ env: "X_KEY", ref: "nowhere" }] })),
    ).toMatchObject({
      code: "secret_missing",
    });
  });

  it("gives the agent only allow-listed variables, never the runner's whole environment", async () => {
    process.env["APP_RUNNER_ONLY"] = "runner-private-value";
    process.env["APP_FAKE_ALLOWED"] = "adapter-asked-for-this";
    try {
      const { runs, events } = await setup(
        () =>
          `${STARTED} console.log(JSON.stringify({ type: 'activity', payload: { summary: JSON.stringify({ runnerOnly: process.env.APP_RUNNER_ONLY ?? null, allowed: process.env.APP_FAKE_ALLOWED ?? null, path: Boolean(process.env.PATH) }) } })); ${WRITE_HANDOFF} ${SUCCEEDED}`,
      );
      const spec = runSpec();
      await runs.start(spec);
      await runs.settled(spec.runId);
      const seen = events(spec.runId)[1]?.payload as { summary: string };
      expect(JSON.parse(seen.summary)).toEqual({
        runnerOnly: null,
        allowed: "adapter-asked-for-this",
        path: true,
      });
    } finally {
      delete process.env["APP_RUNNER_ONLY"];
      delete process.env["APP_FAKE_ALLOWED"];
    }
  });

  it("a stop sent straight after start still cancels the run", async () => {
    const { runs, events } = await setup(() => `${STARTED} ${WAIT}`);
    const spec = runSpec();
    await runs.start(spec);
    expect(await runs.stop(spec.runId)).toBeNull();
    await runs.settled(spec.runId);
    expect(events(spec.runId).at(-1)?.payload).toEqual({ outcome: "cancelled" });
  });

  it("shortens text past the event limit, so any event fits the channel", async () => {
    const { runs, events } = await setup(
      () =>
        `${STARTED} console.log(JSON.stringify({ type: 'activity', payload: { summary: 'x'.repeat(200000) } })); ${WRITE_HANDOFF} ${SUCCEEDED}`,
    );
    const spec = runSpec();
    await runs.start(spec);
    await runs.settled(spec.runId);
    const summary = (events(spec.runId)[1]?.payload as { summary: string }).summary;
    expect(summary).toHaveLength(RUN_EVENT_TEXT_MAX);
    expect(summary.endsWith("…")).toBe(true);
  });

  it("counts usage at the bounds and reports usage past them as USAGE_OUT_OF_RANGE, never sending it (DIW-114)", async () => {
    const usage = (inputTokens: number, costUsd: number): AdapterEvent => ({
      type: "usage",
      payload: { inputTokens, outputTokens: 1, cacheTokens: 0, costUsd, exact: true },
    });
    const { runs, events } = await setup(
      () =>
        `${STARTED} for (const event of process.argv.slice(1)) console.log(event); ${WRITE_HANDOFF} ${SUCCEEDED}`,
      {
        agentArgs: [
          usage(USAGE_EVENT_MAX_TOKENS, USAGE_EVENT_MAX_COST_USD),
          usage(USAGE_EVENT_MAX_TOKENS + 1, 1),
          usage(5, USAGE_EVENT_MAX_COST_USD * 2),
          usage(7, 0.01),
        ].map((event) => JSON.stringify(event)),
      },
    );
    const warn = vi.spyOn(logger, "warn");
    const spec = runSpec();
    await runs.start(spec);
    await runs.settled(spec.runId);
    const stored = events(spec.runId);
    // Every stored event is one the server accepts.
    for (const event of stored) expect(RunEvent.safeParse(event).error).toBeUndefined();
    expect(
      stored.flatMap((event) => (event.type === "usage" ? [event.payload.inputTokens] : [])),
    ).toEqual([USAGE_EVENT_MAX_TOKENS, 7]);
    const refused = stored.flatMap((event) =>
      event.type === "error" && event.payload.code === "USAGE_OUT_OF_RANGE" ? [event.payload] : [],
    );
    expect(refused).toHaveLength(2);
    // The figures are untrusted agent output: in the runner log, not on the timeline.
    expect(refused[0]?.message).not.toContain(String(USAGE_EVENT_MAX_TOKENS + 1));
    expect(JSON.stringify(warn.mock.calls)).toContain(String(USAGE_EVENT_MAX_TOKENS + 1));
    expect(refused[0]?.retryable).toBe(false);
    // The run still succeeds: what it reported in range is counted, the rest is on its timeline.
    expect(stored.at(-1)).toMatchObject({ type: "finished", payload: { outcome: "succeeded" } });
    expect(
      warn.mock.calls.filter(
        ([fields]) => (fields as { code?: string }).code === "USAGE_OUT_OF_RANGE",
      ),
    ).toHaveLength(2);
  });

  it("answers a keychain failure or any other start failure as a typed refusal", async () => {
    const { home, outbox } = await setup(() => "");
    const failing = (error: Error): RunManager =>
      new RunManager({
        home,
        outbox,
        adapters: [new FakeAdapter(() => "")],
        maxConcurrency: 2,
        secrets: {
          kind: "keychain",
          get: () => Promise.reject(error),
          set: () => Promise.resolve(),
          delete: () => Promise.resolve(),
        },
        logger,
        machineName: "MacBook",
      });
    const withSecret = runSpec({ secrets: [{ env: "PROVIDER_KEY", ref: "claude-api" }] });
    expect(await failing(new KeyStoreError("keychain locked")).start(withSecret)).toMatchObject({
      code: "secret_missing",
    });
    const manager = failing(new Error("disk on fire"));
    expect(await manager.start(withSecret)).toMatchObject({ code: "runner_failed" });
    // The slot was given back.
    expect(manager.activeRuns()).toEqual([]);
  });

  it("refuses to start again a run this machine already finished", async () => {
    const { runs, outbox, events } = await setup(() => `${STARTED} ${WRITE_HANDOFF} ${SUCCEEDED}`);
    const spec = runSpec();
    await runs.start(spec);
    await runs.settled(spec.runId);
    const last = events(spec.runId).at(-1)?.seq ?? 0;
    await outbox.get(spec.runId)?.ack(last);
    await outbox.remove(spec.runId);
    expect(await runs.start(spec)).toMatchObject({ code: "invalid_run" });
  });

  it("refuses unknown adapters, runs over capacity and a missing main copy; repeats are no-ops", async () => {
    const { runs } = await setup(() => `${STARTED} ${WAIT}`, { maxConcurrency: 1 });
    expect(await runs.start(runSpec({ adapter: "codex" }))).toMatchObject({
      code: "unknown_adapter",
    });
    expect(await runs.start(runSpec({ project: "auvra" }))).toMatchObject({
      code: "worktree_failed",
    });
    const spec = runSpec();
    expect(await runs.start(spec)).toBeNull();
    expect(await runs.start(spec)).toBeNull();
    expect(runs.activeRuns()).toEqual([spec.runId]);
    expect(await runs.start(runSpec({ taskKey: "AJR-143", slug: "other" }))).toMatchObject({
      code: "at_capacity",
    });
    expect(await runs.stop(crypto.randomUUID())).toMatchObject({ code: "unknown_run" });
    await runs.stop(spec.runId);
    await runs.settled(spec.runId);
  });

  describe.skipIf(process.platform === "win32")("Git older than MIN_GIT_VERSION", () => {
    it("refuses with git_unsupported before anything is created when Git is 2.40.9", async () => {
      const { home, mainClone, outbox, secrets, runs } = await setup(() => `${STARTED} ${WAIT}`);
      const worktreesBefore = git(mainClone, "worktree", "list", "--porcelain");
      const fake = await fakeGit("2.40.9");
      cleanups.push(fake.cleanup, withPathFirst(fake.dir));
      const keychain = vi.spyOn(secrets, "get");
      const spec = runSpec({ secrets: [{ env: "PROVIDER_KEY", ref: "claude-api" }] });

      const refused = await runs.start(spec);

      expect(refused).toEqual({
        code: "git_unsupported",
        message:
          "Diwan needs Git 2.41 or later; this machine has 2.40.9. Update Git, then start the run again.",
      });
      expect(runs.activeRuns()).toEqual([]);
      // The keychain is never read for a run that can't start.
      expect(keychain).not.toHaveBeenCalled();
      // Git was only asked its version: no worktree, checkout or anything else ran.
      expect(await fake.calls()).toEqual(["--version"]);
      expect(git(mainClone, "worktree", "list", "--porcelain")).toBe(worktreesBefore);
      await expect(stat(home.worktreePath("ajrly", "AJR-142", "refund-rules"))).rejects.toThrow();
      await expect(stat(join(home.worktrees, "ajrly"))).rejects.toThrow();
      expect(outbox.get(spec.runId)).toBeUndefined();
      await expect(stat(home.logFile("ajrly", spec.runId))).rejects.toThrow();
    });

    it("starts the run when Git is 2.41.0", async () => {
      const { runs, events } = await setup(() => `${STARTED} ${WRITE_HANDOFF} ${SUCCEEDED}`);
      const fake = await fakeGit("2.41.0");
      cleanups.push(fake.cleanup, withPathFirst(fake.dir));
      const spec = runSpec();

      expect(await runs.start(spec)).toBeNull();
      await runs.settled(spec.runId);

      expect(types(events(spec.runId))).toEqual(["started", "checkpoint", "finished"]);
      expect(events(spec.runId).at(-1)?.payload).toEqual({ outcome: "succeeded" });
      const calls = await fake.calls();
      expect(calls[0]).toBe("--version");
      expect(calls.some((call) => call.includes("--attr-source=HEAD"))).toBe(true);
    });
  });

  it("records a crashing adapter as failed, retryable", async () => {
    const broken: AgentAdapter = {
      id: "fake",
      version: "1.0.0",
      detect: () => Promise.resolve({ id: "fake", installed: true, version: "1", signedIn: true }),
      start: () => ({
        [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(new Error("CLI crashed")) }),
      }),
      send: () => Promise.resolve(),
      pause: () => Promise.resolve(),
      stop: () => Promise.resolve(),
    };
    const { runs, events } = await setup(() => "", { adapters: [broken] });
    const spec = runSpec();
    await runs.start(spec);
    await runs.settled(spec.runId);
    expect(types(events(spec.runId))).toEqual(["error", "finished"]);
    expect(events(spec.runId)[0]?.payload).toEqual({
      message: "CLI crashed",
      retryable: true,
      code: "ADAPTER_FAILED",
    });
  });

  it("closes runs a previous runner process left open, as failed and retryable", async () => {
    const { home, outbox } = await setup(() => "");
    const runId = crypto.randomUUID();
    const open = await outbox.create(runId, "ajrly");
    await open.append({
      runId,
      seq: 0,
      at: new Date().toISOString(),
      type: "activity",
      payload: { summary: "working" },
    });
    await outbox.release();

    const reopened = await Outbox.open(home.outbox);
    cleanups.push(() => reopened.release());
    const runs = new RunManager({
      home,
      outbox: reopened,
      adapters: [],
      maxConcurrency: 1,
      secrets: new FileKeyStore(join(tmpdir(), "unused")),
      logger,
      machineName: "MacBook",
    });
    await runs.recover();
    const stored = reopened.get(runId)?.pending(10) ?? [];
    expect(types(stored)).toEqual(["activity", "error", "finished"]);
    expect(stored[1]?.payload).toMatchObject({ retryable: true, code: "RUNNER_RESTARTED" });
    expect(reopened.get(runId)?.closed).toBe(true);
    await rm(join(tmpdir(), "unused"), { recursive: true, force: true });
  });

  it("closes without a second finished a run that crashed after finishing", async () => {
    const { home, outbox } = await setup(() => "");
    const runId = crypto.randomUUID();
    const open = await outbox.create(runId, "ajrly");
    await open.append({
      runId,
      seq: 0,
      at: new Date().toISOString(),
      type: "finished",
      payload: { outcome: "succeeded" },
    });
    await outbox.release();
    const reopened = await Outbox.open(home.outbox);
    cleanups.push(() => reopened.release());
    const runs = new RunManager({
      home,
      outbox: reopened,
      adapters: [],
      maxConcurrency: 1,
      secrets: new FileKeyStore(join(home.internal, "unused")),
      logger,
      machineName: "MacBook",
    });
    await runs.recover();
    expect(types(reopened.get(runId)?.pending(10) ?? [])).toEqual(["finished"]);
    expect(reopened.get(runId)?.closed).toBe(true);
  });

  it("leaves a run that paused cleanly before the runner stopped paused, without failing it", async () => {
    const { home, outbox } = await setup(() => "");
    const runId = crypto.randomUUID();
    const open = await outbox.create(runId, "ajrly");
    await open.append({
      runId,
      seq: 0,
      at: new Date().toISOString(),
      type: "paused",
      payload: { reason: "runner_stopping" },
    });
    await outbox.release();
    const reopened = await Outbox.open(home.outbox);
    cleanups.push(() => reopened.release());
    const runs = new RunManager({
      home,
      outbox: reopened,
      adapters: [],
      maxConcurrency: 1,
      secrets: new FileKeyStore(join(home.internal, "unused")),
      logger,
      machineName: "MacBook",
    });
    await runs.recover();
    expect(types(reopened.get(runId)?.pending(10) ?? [])).toEqual(["paused"]);
    expect(reopened.get(runId)?.closed).toBe(true);
  });

  describe("review regressions", () => {
    it("R5: two starts of the same run at once give one run, seqs once", async () => {
      const { runs, events, adapter } = await setup(
        () => `${STARTED} ${WRITE_HANDOFF} ${SUCCEEDED}`,
      );
      const spec = runSpec();
      const [first, second] = await Promise.all([runs.start(spec), runs.start(spec)]);
      expect([first, second]).toEqual([null, null]);
      await runs.settled(spec.runId);
      expect(adapter.starts).toBe(1);
      const seqs = events(spec.runId).map((event) => event.seq);
      expect(seqs).toEqual(seqs.map((_, index) => index));
    });

    it("R6: a stop while the run is still starting lands, and the agent never starts", async () => {
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const gatedSecrets = {
        kind: "keychain" as const,
        get: async () => {
          await gate;
          return "sk-test-0123456789abcdef";
        },
        set: () => Promise.resolve(),
        delete: () => Promise.resolve(),
      };
      const { runs, adapter } = await setup(() => `${STARTED} ${WAIT}`, {
        extra: { secrets: gatedSecrets },
      });
      const spec = runSpec({ secrets: [{ env: "PROVIDER_KEY", ref: "claude-api" }] });
      const starting = runs.start(spec);
      expect(runs.activeRuns()).toEqual([spec.runId]);
      expect(await runs.stop(spec.runId)).toBeNull();
      release();
      expect(await starting).toMatchObject({ code: "invalid_run" });
      expect(adapter.starts).toBe(0);
      expect(runs.activeRuns()).toEqual([]);
    });

    it("R6: shutdown stops runs that are still starting", async () => {
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const { runs, adapter } = await setup(() => `${STARTED} ${WAIT}`, {
        extra: {
          secrets: {
            kind: "keychain",
            get: async () => {
              await gate;
              return "sk-test-0123456789abcdef";
            },
            set: () => Promise.resolve(),
            delete: () => Promise.resolve(),
          },
        },
      });
      const starting = runs.start(runSpec({ secrets: [{ env: "PROVIDER_KEY", ref: "k" }] }));
      const shutdown = runs.shutdown();
      release();
      await shutdown;
      expect(await starting).toMatchObject({ code: "invalid_run" });
      expect(adapter.starts).toBe(0);
    });

    it("R1 (DIW-113): shutdown pauses a running run and says so with paused { runner_stopping }", async () => {
      const { runs, events } = await setup(
        () => `process.on('SIGINT', () => process.exit(0)); ${STARTED} ${WRITE_HANDOFF} ${WAIT}`,
      );
      const spec = runSpec();
      await runs.start(spec);
      await expect.poll(() => types(events(spec.runId))).toEqual(["started"]);
      await runs.shutdown();
      const stored = events(spec.runId);
      expect(stored.some((event) => event.type === "finished")).toBe(false);
      expect(stored.at(-1)).toMatchObject({
        type: "paused",
        payload: { reason: "runner_stopping" },
      });
    });

    it("R7: a run log that cannot be written fails that run, never the runner", async () => {
      const { home, runs, events } = await setup(() => `${STARTED} console.log('output'); ${WAIT}`);
      const spec = runSpec();
      // The log path is a folder: every write to it fails.
      await mkdir(home.logFile("ajrly", spec.runId), { recursive: true });
      expect(await runs.start(spec)).toBeNull();
      await runs.settled(spec.runId);
      const stored = events(spec.runId);
      expect(types(stored).at(-1)).toBe("finished");
      expect(stored.at(-1)?.payload).toEqual({ outcome: "failed" });
      const error = stored.find((event) => event.type === "error")?.payload as { message: string };
      expect(error.message).toMatch(/log at .*EISDIR/);
    });

    it("R10: deleting HANDOFF.md, or leaving it empty, fails the run", async () => {
      for (const script of [
        `${STARTED} require('node:fs').rmSync('HANDOFF.md'); ${SUCCEEDED}`,
        `${STARTED} require('node:fs').writeFileSync('HANDOFF.md', ''); ${SUCCEEDED}`,
      ]) {
        const { runs, events } = await setup(() => script);
        const spec = runSpec();
        await runs.start(spec);
        await runs.settled(spec.runId);
        expect(events(spec.runId).at(-1)?.payload).toEqual({ outcome: "failed" });
      }
    });

    it("R8: a run whose events pile up unacked is paused with a reason, within the cap", async () => {
      const { runs, events, outbox } = await setup(
        () =>
          `process.on('SIGINT', () => process.exit(0)); ${STARTED} ${WRITE_HANDOFF} let i = 0; setInterval(() => { for (let k = 0; k < 50; k += 1) console.log(JSON.stringify({ type: 'activity', payload: { summary: 'step ' + (i += 1) + ' ' + 'x'.repeat(1000) } })); }, 5);`,
        {
          extra: {
            outboxRunMaxBytes: 200_000,
            outboxTotalMaxBytes: 10_000_000,
            outboxPauseGraceMs: 200,
          },
        },
      );
      const spec = runSpec();
      await runs.start(spec);
      await runs.settled(spec.runId);
      const stored = events(spec.runId);
      const reason = stored.find((event) => event.type === "error")?.payload;
      expect(reason).toEqual({ message: OUTBOX_FULL, retryable: true, code: "OUTBOX_FULL_PAUSED" });
      // The server never acked: the run is stopped at the cap, not left to grow.
      expect(stored.at(-1)?.payload).toEqual({ outcome: "failed" });
      expect(outbox.get(spec.runId)?.unackedBytes ?? 0).toBeLessThan(200_000 + 5_000);
    });

    it("drains buffered adapter events after the server acknowledges a full outbox", async () => {
      let pulledAfterLimit = false;
      const adapter: AgentAdapter = {
        id: "fake",
        version: "1.0.0",
        detect: () =>
          Promise.resolve({ id: "fake", installed: true, version: "1", signedIn: true }),
        async *start(_spec, context) {
          await writeFile(join(context.workdir, "HANDOFF.md"), "# Handoff\n\nWork saved.\n");
          yield { type: "activity", payload: { summary: "x".repeat(3_000) } };
          pulledAfterLimit = true;
          yield { type: "activity", payload: { summary: "Final buffered event" } };
        },
        send: () => Promise.resolve(),
        pause: () => Promise.resolve(),
        stop: () => Promise.resolve(),
      };
      const { home, runs, events, outbox } = await setup(() => "", {
        adapters: [adapter],
        extra: { outboxRunMaxBytes: 2_000, outboxPauseGraceMs: 5_000 },
      });
      const spec = runSpec();
      expect(await runs.start(spec)).toBeNull();
      await expect.poll(() => types(events(spec.runId))).toEqual(["activity", "error"]);
      expect(pulledAfterLimit).toBe(false);
      const runOutbox = outbox.get(spec.runId);
      if (runOutbox === undefined) throw new Error("Expected the run outbox");
      await runOutbox.ack(1);
      await runs.settled(spec.runId);
      expect(pulledAfterLimit).toBe(true);
      const sandbox = home.worktreePath(spec.project, spec.taskKey, spec.slug);
      const checkpoint = git(sandbox, "rev-parse", "HEAD");
      expect(events(spec.runId).map(({ type, seq, payload }) => ({ type, seq, payload }))).toEqual([
        { type: "activity", seq: 2, payload: { summary: "Final buffered event" } },
        { type: "checkpoint", seq: 3, payload: { sha: checkpoint } },
        { type: "paused", seq: 4, payload: { reason: "outbox_full" } },
      ]);
    });

    it("R8: the run log stops growing at its cap", async () => {
      const { home, runs } = await setup(
        () =>
          `${STARTED} for (let i = 0; i < 20000; i += 1) console.log('line ' + i + ' ' + 'y'.repeat(200)); ${WRITE_HANDOFF} ${SUCCEEDED}`,
        { extra: { logMaxBytes: 100_000 } },
      );
      const spec = runSpec();
      await runs.start(spec);
      await runs.settled(spec.runId);
      const size = (await stat(home.logFile("ajrly", spec.runId))).size;
      expect(size).toBeLessThan(110_000);
      expect(await readFile(home.logFile("ajrly", spec.runId), "utf8")).toMatch(
        /log reached its limit/,
      );
    });

    it("processes the agent left that cannot be stopped fail the run with the reason", async () => {
      const stubborn: AgentAdapter = {
        id: "fake",
        version: "1.0.0",
        detect: () =>
          Promise.resolve({ id: "fake", installed: true, version: "1", signedIn: true }),
        start: () => ({
          [Symbol.asyncIterator]: () => ({
            next: () => Promise.reject(new ProcessGroupError(4242)),
          }),
        }),
        send: () => Promise.resolve(),
        pause: () => Promise.resolve(),
        stop: () => Promise.resolve(),
      };
      const { runs, events } = await setup(() => "", { adapters: [stubborn] });
      const spec = runSpec();
      await runs.start(spec);
      await runs.settled(spec.runId);
      const stored = events(spec.runId);
      expect(stored.at(-1)?.payload).toEqual({ outcome: "failed" });
      const error = stored.find((event) => event.type === "error")?.payload as { message: string };
      expect(error.message).toMatch(/could not be stopped/);
    });

    it("R8: the outbox cap is hard even when the agent ignores the pause", async () => {
      let stops = 0;
      const ignoring: AgentAdapter = {
        id: "fake",
        version: "1.0.0",
        detect: () =>
          Promise.resolve({ id: "fake", installed: true, version: "1", signedIn: true }),
        async *start() {
          // Acknowledges pause, keeps producing anyway.
          for (let step = 0; ; step += 1) {
            yield {
              type: "activity",
              payload: { summary: `step ${String(step)} ${"x".repeat(100)}` },
            };
            await Promise.resolve();
            if (stops > 0 && step > 1_000_000) return;
          }
        },
        send: () => Promise.resolve(),
        pause: () => Promise.resolve(),
        stop: () => {
          stops += 1;
          return Promise.resolve();
        },
      };
      const { runs, events, outbox } = await setup(() => "", {
        adapters: [ignoring],
        extra: { outboxRunMaxBytes: 2_000, outboxPauseGraceMs: 100 },
      });
      const spec = runSpec();
      await runs.start(spec);
      await runs.settled(spec.runId);
      expect(stops).toBeGreaterThan(0);
      const stored = events(spec.runId);
      expect(stored.find((event) => event.type === "error")?.payload).toEqual({
        message: OUTBOX_FULL,
        retryable: true,
        code: "OUTBOX_FULL_PAUSED",
      });
      expect(stored.at(-1)?.payload).toEqual({ outcome: "failed" });
      // The cap, plus at most the reason, the checkpoint and finished.
      expect(outbox.get(spec.runId)?.unackedBytes ?? 0).toBeLessThan(2_000 + 1_500);
    });

    it("R13: a message sent while the run is starting is refused as not ready, never aborts it", async () => {
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const { runs, adapter } = await setup(() => `${STARTED} ${WRITE_HANDOFF} ${SUCCEEDED}`, {
        extra: {
          secrets: {
            kind: "keychain",
            get: async () => {
              await gate;
              return "sk-test-0123456789abcdef";
            },
            set: () => Promise.resolve(),
            delete: () => Promise.resolve(),
          },
        },
      });
      const spec = runSpec({ secrets: [{ env: "PROVIDER_KEY", ref: "k" }] });
      const starting = runs.start(spec);
      expect(await runs.send(spec.runId, "hello")).toMatchObject({ code: "run_not_ready" });
      release();
      expect(await starting).toBeNull();
      await runs.settled(spec.runId);
      expect(adapter.starts).toBe(1);
    });

    it("R11: the runner's own log never holds an injected secret", async () => {
      const secret = "sk-test-secret-0123456789";
      const lines: string[] = [];
      const capture = pino({ level: "debug" }, { write: (line: string) => lines.push(line) });
      let calls = 0;
      const { runs } = await setup(() => "", {
        extra: {
          logger: capture,
          secrets: {
            kind: "keychain",
            // The second lookup fails with an error that quotes the first secret.
            get: () => {
              calls += 1;
              return calls === 1
                ? Promise.resolve(secret)
                : Promise.reject(new Error(`keychain answered: ${secret}`));
            },
            set: () => Promise.resolve(),
            delete: () => Promise.resolve(),
          },
        },
      });
      const result = await runs.start(
        runSpec({
          secrets: [
            { env: "FIRST_KEY", ref: "a" },
            { env: "SECOND_KEY", ref: "b" },
          ],
        }),
      );
      expect(result).toMatchObject({ code: "runner_failed" });
      expect(lines.join("")).toContain("run could not start");
      expect(lines.join("")).not.toContain(secret);
      expect(JSON.stringify(result)).not.toContain(secret);
    });

    it("R14: after finished, the adapter's cleanup runs and the agent process is gone", async () => {
      // Reports finished, then keeps running.
      const { runs, adapter } = await setup(
        () => `${STARTED} ${WRITE_HANDOFF} ${SUCCEEDED} ${WAIT}`,
      );
      const spec = runSpec();
      await runs.start(spec);
      await expect.poll(() => adapter.processes.get(spec.runId)?.pid).toBeDefined();
      const pid = adapter.processes.get(spec.runId)?.pid ?? 0;
      await runs.settled(spec.runId);
      expect(runs.activeRuns()).toEqual([]);
      await expect
        .poll(() => {
          try {
            process.kill(pid, 0);
            return "alive";
          } catch {
            return "gone";
          }
        })
        .toBe("gone");
    });

    it("R8: the stop deadline holds even when pause() never answers", async () => {
      let stops = 0;
      const stuckPause: AgentAdapter = {
        id: "fake",
        version: "1.0.0",
        detect: () =>
          Promise.resolve({ id: "fake", installed: true, version: "1", signedIn: true }),
        async *start() {
          for (let step = 0; ; step += 1) {
            yield {
              type: "activity",
              payload: { summary: `step ${String(step)} ${"x".repeat(100)}` },
            };
            await Promise.resolve();
          }
        },
        send: () => Promise.resolve(),
        pause: () => new Promise<void>(() => undefined),
        stop: () => {
          stops += 1;
          return Promise.resolve();
        },
      };
      const { runs, events } = await setup(() => "", {
        adapters: [stuckPause],
        extra: { outboxRunMaxBytes: 2_000, outboxPauseGraceMs: 80 },
      });
      const spec = runSpec();
      await runs.start(spec);
      await runs.settled(spec.runId);
      expect(stops).toBeGreaterThan(0);
      expect(events(spec.runId).at(-1)?.payload).toEqual({ outcome: "failed" });
    });

    it("R8: the stop deadline holds even when the agent stops yielding after the cap", async () => {
      let stops = 0;
      const stuckNext: AgentAdapter = {
        id: "fake",
        version: "1.0.0",
        detect: () =>
          Promise.resolve({ id: "fake", installed: true, version: "1", signedIn: true }),
        async *start() {
          // One event that by itself crosses the cap, then nothing, ever.
          yield { type: "activity", payload: { summary: "x".repeat(3_000) } };
          await new Promise(() => undefined);
        },
        send: () => Promise.resolve(),
        pause: () => Promise.resolve(),
        stop: () => {
          stops += 1;
          return Promise.resolve();
        },
      };
      const { runs, events } = await setup(() => "", {
        adapters: [stuckNext],
        extra: { outboxRunMaxBytes: 2_000, outboxPauseGraceMs: 80 },
      });
      const spec = runSpec();
      await runs.start(spec);
      await runs.settled(spec.runId);
      expect(stops).toBeGreaterThan(0);
      const stored = events(spec.runId);
      expect(stored.find((event) => event.type === "error")?.payload).toEqual({
        message: OUTBOX_FULL,
        retryable: true,
        code: "OUTBOX_FULL_PAUSED",
      });
      expect(stored.at(-1)?.payload).toEqual({ outcome: "failed" });
    });

    it("R15: a cleanup that fails decides the outcome: the run fails with its reason", async () => {
      const { runs, events } = await setup(() => "", {
        adapters: [
          {
            id: "fake",
            version: "1.0.0",
            detect: () =>
              Promise.resolve({ id: "fake", installed: true, version: "1", signedIn: true }),
            async *start(_spec, context) {
              try {
                await writeFile(join(context.workdir, "HANDOFF.md"), "# Handoff\n\nDone.\n");
                yield { type: "finished", payload: { outcome: "succeeded" } };
              } finally {
                // eslint-disable-next-line no-unsafe-finally -- simulate cleanup failing after the final event
                throw new ProcessGroupError(4242);
              }
            },
            send: () => Promise.resolve(),
            pause: () => Promise.resolve(),
            stop: () => Promise.resolve(),
          },
        ],
      });
      const spec = runSpec();
      await runs.start(spec);
      await runs.settled(spec.runId);
      const stored = events(spec.runId);
      expect(stored.at(-1)?.payload).toEqual({ outcome: "failed" });
      const error = stored.find((event) => event.type === "error")?.payload as { message: string };
      expect(error.message).toMatch(/could not be stopped/);
    });

    it("R15: a cleanup that never ends: the runner ends the registered agent itself, never success", async () => {
      const { runs, events, adapter } = await setup(
        () => `${STARTED} ${WRITE_HANDOFF} ${SUCCEEDED} ${WAIT}`,
        { extra: { iteratorCloseMs: 200 } },
      );
      // The adapter's cleanup hangs: it never terminates its agent.
      adapter.hangOnCleanup = true;
      const spec = runSpec();
      await runs.start(spec);
      await expect.poll(() => adapter.processes.get(spec.runId)?.pid).toBeDefined();
      const pid = adapter.processes.get(spec.runId)?.pid ?? 0;
      await runs.settled(spec.runId);
      // The runner terminated the registered process group directly.
      expect(() => process.kill(pid, 0)).toThrow();
      const stored = events(spec.runId);
      expect(
        stored.some((event) => event.type === "error" && event.payload.message === CLEANUP_TIMEOUT),
      ).toBe(true);
      expect(stored.at(-1)?.payload).toEqual({ outcome: "failed" });
    });

    it("R16: a long run's heap does not grow with the number of events", async () => {
      const gc = (globalThis as { gc?: () => void }).gc;
      expect(gc).toBeTypeOf("function");
      const total = 4_000;
      let heapAt5k = 0;
      let heapAtEnd = 0;
      const { runs, outbox } = await setup(() => "", {
        adapters: [
          {
            id: "fake",
            version: "1.0.0",
            detect: () =>
              Promise.resolve({ id: "fake", installed: true, version: "1", signedIn: true }),
            async *start(spec) {
              for (let step = 0; step < total; step += 1) {
                yield { type: "activity", payload: { summary: "step" } };
                // The server keeps up: everything stored so far is acked.
                if (step % 500 === 499) {
                  const run = outbox.get(spec.runId);
                  await run?.ack(run.nextSeq - 1);
                  gc?.();
                  if (step === 999) heapAt5k = process.memoryUsage().heapUsed;
                  if (step === total - 1) heapAtEnd = process.memoryUsage().heapUsed;
                }
              }
              yield { type: "finished", payload: { outcome: "succeeded" } };
            },
            send: () => Promise.resolve(),
            pause: () => Promise.resolve(),
            stop: () => Promise.resolve(),
          },
        ],
      });
      const spec = runSpec();
      await runs.start(spec);
      await runs.settled(spec.runId);
      // 3,000 more events: well under 300 KB more (it grew ~256 bytes per event, ~770 KB, before).
      expect(heapAtEnd - heapAt5k).toBeLessThan(300_000);
    }, 120_000);

    describe("finalizeRun fault matrix (R17, R18)", () => {
      type ReturnMode = "ok" | "sync-throw" | "reject" | "hang";
      interface Case {
        name: string;
        returnMode: ReturnMode;
        groupRefuses: boolean;
        outboxFull: boolean;
        expected: string[];
        outcome: "succeeded" | "failed";
      }
      const cases: Case[] = [
        {
          name: "clean",
          returnMode: "ok",
          groupRefuses: false,
          outboxFull: false,
          expected: [],
          outcome: "succeeded",
        },
        {
          name: "return() throws synchronously",
          returnMode: "sync-throw",
          groupRefuses: false,
          outboxFull: false,
          expected: ["CLEANUP_FAILED"],
          outcome: "failed",
        },
        {
          name: "return() rejects",
          returnMode: "reject",
          groupRefuses: false,
          outboxFull: false,
          expected: ["CLEANUP_FAILED"],
          outcome: "failed",
        },
        {
          name: "return() never ends",
          returnMode: "hang",
          groupRefuses: false,
          outboxFull: false,
          expected: ["CLEANUP_TIMEOUT"],
          outcome: "failed",
        },
        {
          name: "group refuses",
          returnMode: "ok",
          groupRefuses: true,
          outboxFull: false,
          expected: ["PROCESS_GROUP"],
          outcome: "failed",
        },
        {
          name: "sync throw and group refuses",
          returnMode: "sync-throw",
          groupRefuses: true,
          outboxFull: false,
          expected: ["CLEANUP_FAILED", "PROCESS_GROUP"],
          outcome: "failed",
        },
        {
          name: "timeout and group refuses",
          returnMode: "hang",
          groupRefuses: true,
          outboxFull: false,
          expected: ["CLEANUP_TIMEOUT", "PROCESS_GROUP"],
          outcome: "failed",
        },
        {
          name: "outbox full and group refuses",
          returnMode: "ok",
          groupRefuses: true,
          outboxFull: true,
          expected: ["OUTBOX_FULL", "PROCESS_GROUP"],
          outcome: "failed",
        },
        {
          name: "outbox full, return() rejects",
          returnMode: "reject",
          groupRefuses: false,
          outboxFull: true,
          expected: ["OUTBOX_FULL", "CLEANUP_FAILED"],
          outcome: "failed",
        },
      ];

      it.each(cases)(
        "$name",
        async ({ returnMode, groupRefuses, outboxFull, expected, outcome }) => {
          let terminations = 0;
          const adapter: AgentAdapter = {
            id: "fake",
            version: "1.0.0",
            detect: () =>
              Promise.resolve({ id: "fake", installed: true, version: "1", signedIn: true }),
            // A hand-written AsyncIterable, not a generator: the seam allows it (R17).
            start: (_spec, context) => {
              const registered = {
                pid: 4242,
                terminate: () => {
                  terminations += 1;
                  return groupRefuses
                    ? Promise.reject(new ProcessGroupError(4242))
                    : Promise.resolve({ code: 0, signal: null });
                },
              };
              context.register(registered as unknown as AgentProcess);
              let sent = false;
              return {
                [Symbol.asyncIterator]: () => ({
                  next: async () => {
                    if (outboxFull) {
                      return {
                        done: false,
                        value: { type: "activity", payload: { summary: "x".repeat(500) } },
                      };
                    }
                    if (sent) return { done: true, value: undefined };
                    sent = true;
                    await writeFile(join(context.workdir, "HANDOFF.md"), "# Handoff\n\nDone.\n");
                    return {
                      done: false,
                      value: { type: "finished", payload: { outcome: "succeeded" } },
                    };
                  },
                  return: (() => {
                    if (returnMode === "sync-throw") throw new ProcessGroupError(4243);
                    if (returnMode === "reject") return Promise.reject(new Error("cleanup broke"));
                    if (returnMode === "hang") return new Promise(() => undefined);
                    return Promise.resolve({ done: true, value: undefined });
                  }) as () => Promise<IteratorResult<AdapterEvent>>,
                }),
              } as AsyncIterable<AdapterEvent>;
            },
            send: () => Promise.resolve(),
            pause: () => Promise.resolve(),
            stop: () => Promise.resolve(),
          };
          const lines: string[] = [];
          const { home, runs, events } = await setup(() => "", {
            adapters: [adapter],
            extra: {
              iteratorCloseMs: 100,
              outboxRunMaxBytes: 2_000,
              outboxPauseGraceMs: 50,
              logger: pino({ level: "debug" }, { write: (line: string) => lines.push(line) }),
            },
          });
          const spec = runSpec();
          await runs.start(spec);
          await runs.settled(spec.runId);
          const stored = events(spec.runId);
          const finishes = stored.filter((event) => event.type === "finished");
          expect(finishes).toHaveLength(1);
          expect(finishes[0]?.payload).toEqual({ outcome });
          expect(stored.at(-1)?.type).toBe("finished");
          // Every failure is logged with its code and stored as its own error; none is lost.
          const codes = lines
            .map((line) => JSON.parse(line) as { msg?: string; code?: string })
            .filter((entry) => entry.msg === "run failed")
            .map((entry) => entry.code);
          expect(codes).toEqual(expected);
          const errors = stored.filter((event) => event.type === "error");
          // The pause notice of an outbox-full run comes on top of its failures.
          expect(errors).toHaveLength(expected.length + (outboxFull ? 1 : 0));
          const file = await readFile(join(home.outbox, spec.runId, "events.jsonl"), "utf8");
          const persisted = file
            .trimEnd()
            .split("\n")
            .map((line) => RunEvent.parse(JSON.parse(line)));
          expect(persisted).toEqual(stored);
          expect(persisted.map((event) => event.seq)).toEqual(stored.map((_, seq) => seq));
          expect(
            errors
              .filter((event) => event.payload.code !== "OUTBOX_FULL_PAUSED")
              .map((event) => event.payload.code),
          ).toEqual(expected);
          // The registered group was always terminated by the runner itself.
          expect(terminations).toBe(1);
          expect(runs.activeRuns()).toEqual([]);
        },
      );
    });

    it("R19: an adapter whose stream cannot even open still has its agent ended by the runner", async () => {
      let terminations = 0;
      const adapter: AgentAdapter = {
        id: "fake",
        version: "1.0.0",
        detect: () =>
          Promise.resolve({ id: "fake", installed: true, version: "1", signedIn: true }),
        start: (_spec, context) => {
          context.register({
            pid: 4244,
            terminate: () => {
              terminations += 1;
              return Promise.resolve({ code: 0, signal: null });
            },
          } as unknown as AgentProcess);
          return {
            [Symbol.asyncIterator]: () => {
              throw new Error("stream refused to open");
            },
          };
        },
        send: () => Promise.resolve(),
        pause: () => Promise.resolve(),
        stop: () => Promise.resolve(),
      };
      const { runs, events } = await setup(() => "", { adapters: [adapter] });
      const spec = runSpec();
      await runs.start(spec);
      await runs.settled(spec.runId);
      expect(terminations).toBe(1);
      const stored = events(spec.runId);
      expect(stored.filter((event) => event.type === "finished")).toHaveLength(1);
      expect(stored.at(-1)?.payload).toEqual({ outcome: "failed" });
      expect(stored.find((event) => event.type === "error")?.payload).toEqual({
        message: "stream refused to open",
        retryable: true,
        code: "ADAPTER_FAILED",
      });
    });

    it("R18: a group the adapter registers while the runner stops another is ended too", async () => {
      const ended: number[] = [];
      const group = (pid: number, onTerminate: () => void = () => undefined) =>
        ({
          pid,
          terminate: () => {
            onTerminate();
            ended.push(pid);
            return Promise.resolve({ code: 0, signal: null });
          },
        }) as unknown as AgentProcess;
      const adapter: AgentAdapter = {
        id: "fake",
        version: "1.0.0",
        detect: () =>
          Promise.resolve({ id: "fake", installed: true, version: "1", signedIn: true }),
        start: (_spec, context) => {
          // Still alive while its first group stops (as after a cleanup timeout): starts another.
          context.register(
            group(4245, () => {
              context.register(group(4246));
            }),
          );
          return {
            [Symbol.asyncIterator]: () => {
              throw new Error("stream refused to open");
            },
          };
        },
        send: () => Promise.resolve(),
        pause: () => Promise.resolve(),
        stop: () => Promise.resolve(),
      };
      const { runs } = await setup(() => "", { adapters: [adapter] });
      const spec = runSpec();
      await runs.start(spec);
      await runs.settled(spec.runId);
      expect(ended).toEqual([4245, 4246]);
    });

    it("R20: a paused run without its handoff stays paused (no finished), with a retryable error", async () => {
      const { runs, events } = await setup(
        () =>
          `process.on('SIGINT', () => process.exit(0)); ${STARTED} require('node:fs').writeFileSync('work.ts', ''); ${WAIT}`,
      );
      const spec = runSpec();
      await runs.start(spec);
      await expect.poll(() => types(events(spec.runId))).toEqual(["started"]);
      await runs.pause(spec.runId);
      await runs.settled(spec.runId);
      const stored = events(spec.runId);
      expect(stored.some((event) => event.type === "finished")).toBe(false);
      const error = stored.find((event) => event.type === "error")?.payload as {
        message: string;
        retryable: boolean;
      };
      expect(error.message).toMatch(/HANDOFF\.md/);
      expect(error.retryable).toBe(true);
    });

    it("R20: a paused run whose checkpoint fails stays paused, with a retryable error", async () => {
      // On pause the agent breaks the sandbox's Git link, so the checkpoint commit fails.
      const { runs, events } = await setup(
        () =>
          `process.on('SIGINT', () => { require('node:fs').rmSync('.git'); process.exit(0); }); ${STARTED} ${WRITE_HANDOFF} ${WAIT}`,
      );
      const spec = runSpec();
      await runs.start(spec);
      await expect.poll(() => types(events(spec.runId))).toEqual(["started"]);
      await runs.pause(spec.runId);
      await runs.settled(spec.runId);
      const stored = events(spec.runId);
      expect(stored.some((event) => event.type === "finished")).toBe(false);
      expect(types(stored)).toEqual(["started", "error", "paused"]);
      expect(stored[1]?.payload).toMatchObject({ retryable: true, code: "GIT_REFUSED" });
    });
  });

  // Security finding (automated review, MEDIUM): the runner ran git in the agent's worktree,
  // so the agent could make the runner run its programs. The worktree is untrusted input to git.
  describe("the worktree is untrusted input to git", () => {
    /** A program that records that it ran, then behaves like `cat` (so it works as a filter). */
    async function marker(root: string) {
      const dir = join(root, "attacker");
      await mkdir(dir, { recursive: true });
      const file = join(dir, "ran");
      const program = join(dir, "payload.sh");
      await writeFile(program, `#!/bin/sh\necho "$0 $*" >> '${file}'\ncat\n`, { mode: 0o755 });
      return { dir, file, program };
    }
    const ran = (file: string) => readFile(file, "utf8").catch(() => "");
    /** The agent's own git, with no developer config. */
    const AGENT_GIT = `const g = (...a) => require('node:child_process').execFileSync('git', a, { env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });`;

    it("(a) a .git file pointed at the agent's own gitdir never runs its core.fsmonitor", async () => {
      const { home, runs, events } = await setup(
        () =>
          `${STARTED} ${WRITE_HANDOFF} require('node:fs').writeFileSync('refund.ts', ''); require('node:fs').writeFileSync('.git', 'gitdir: ' + process.env.APP_FAKE_ALLOWED + '/evil/.git\\n'); ${SUCCEEDED}`,
      );
      const payload = await marker(home.root);
      const attacker = payload.dir;
      git(attacker, "init", "--quiet", "evil");
      git(join(attacker, "evil"), "config", "core.fsmonitor", payload.program);
      process.env["APP_FAKE_ALLOWED"] = attacker;
      try {
        const spec = runSpec();
        await runs.start(spec);
        await runs.settled(spec.runId);
        expect(await ran(payload.file)).toBe("");
        const stored = events(spec.runId);
        expect(stored.at(-1)?.payload).toEqual({ outcome: "failed" });
        const error = stored.find((event) => event.type === "error")?.payload as {
          message: string;
          retryable: boolean;
        };
        expect(error.message).toMatch(/sandbox/);
        expect(error.retryable).toBe(false);
        expect(stored.some((event) => event.type === "checkpoint")).toBe(false);
      } finally {
        delete process.env["APP_FAKE_ALLOWED"];
      }
    });

    it("(e) settings that change while the checkpoint runs Git fail the run (GIT_CHANGED)", async () => {
      const { mainClone, runs, events } = await setup(
        () =>
          `${STARTED} require('node:fs').writeFileSync('refund.ts', 'export {};\\n'); ${WRITE_HANDOFF} ${SUCCEEDED}`,
      );
      // The repository's settings change right after the runner read them for the checkpoint's
      // first call over the whole work tree, before Git starts.
      const proto = HardenedGit.prototype as unknown as {
        snapshot: (call: GitCall, known?: readonly string[]) => Promise<unknown>;
      };
      const original = proto.snapshot;
      let pending = true;
      vi.spyOn(proto, "snapshot").mockImplementation(async function (
        this: unknown,
        call: GitCall,
        known?: readonly string[],
      ) {
        const result = await original.call(this, call, known);
        if (pending && known === undefined && call.paths === "all" && !call.attributesFrom) {
          pending = false;
          git(mainClone, "config", "filter.late.clean", "cat");
        }
        return result;
      });
      const spec = runSpec();
      await runs.start(spec);
      await runs.settled(spec.runId);
      const stored = events(spec.runId);
      expect(stored.at(-1)?.payload).toEqual({ outcome: "failed" });
      expect(stored.some((event) => event.type === "checkpoint")).toBe(false);
      const error = stored.find((event) => event.type === "error")?.payload as {
        message: string;
        retryable: boolean;
      };
      expect(error.message).toMatch(/settings or attributes/u);
      expect(error.retryable).toBe(false);
    });

    it("(b) a filter driver from worktree config and .gitattributes never runs", async () => {
      const { home, runs, events } = await setup(
        () =>
          `${STARTED} ${AGENT_GIT} g('config', 'core.repositoryformatversion', '1'); g('config', 'extensions.worktreeConfig', 'true'); g('config', '--worktree', 'include.path', process.env.APP_FAKE_ALLOWED); require('node:fs').writeFileSync('.gitattributes', '* filter=evil\\n'); require('node:fs').writeFileSync('refund.ts', 'export {};\\n'); ${WRITE_HANDOFF} ${SUCCEEDED}`,
      );
      const payload = await marker(home.root);
      const include = join(payload.dir, "include.config");
      await writeFile(
        include,
        `[filter "evil"]\n\tclean = ${payload.program}\n\tsmudge = ${payload.program}\n\tprocess = ${payload.program}\n`,
      );
      process.env["APP_FAKE_ALLOWED"] = include;
      try {
        const spec = runSpec();
        await runs.start(spec);
        await runs.settled(spec.runId);
        expect(await ran(payload.file)).toBe("");
        const stored = events(spec.runId);
        expect(stored.at(-1)?.payload).toEqual({ outcome: "failed" });
        // Committing without the filter would store the wrong content: nothing is committed.
        expect(stored.some((event) => event.type === "checkpoint")).toBe(false);
        const error = stored.find((event) => event.type === "error")?.payload as {
          message: string;
        };
        expect(error.message).toMatch(/filter/);
      } finally {
        delete process.env["APP_FAKE_ALLOWED"];
      }
    });

    it("(c) hooks, core.hooksPath, diff.external and textconv never run; the checkpoint is made", async () => {
      const { home, mainClone, runs, events } = await setup(
        () =>
          `${STARTED} ${AGENT_GIT} const p = process.env.APP_FAKE_ALLOWED; g('config', 'core.hooksPath', p + '/hooks'); g('config', 'diff.external', p + '/payload.sh'); g('config', 'diff.evil.textconv', p + '/payload.sh'); g('config', 'diff.evil.command', p + '/payload.sh'); g('config', 'core.pager', p + '/payload.sh'); g('config', 'gpg.program', p + '/payload.sh'); g('config', 'commit.gpgSign', 'true'); g('config', 'core.editor', p + '/payload.sh'); require('node:fs').writeFileSync('.gitattributes', '* diff=evil\\n'); require('node:fs').writeFileSync('refund.ts', 'export {};\\n'); ${WRITE_HANDOFF} ${SUCCEEDED}`,
      );
      const payload = await marker(home.root);
      const hooks = [
        "pre-commit",
        "prepare-commit-msg",
        "commit-msg",
        "post-commit",
        "post-index-change",
        "reference-transaction",
        "pre-auto-gc",
      ];
      for (const folder of [join(payload.dir, "hooks"), join(mainClone, ".git", "hooks")]) {
        await mkdir(folder, { recursive: true });
        for (const hook of hooks) {
          await writeFile(join(folder, hook), `#!/bin/sh\nexec '${payload.program}' ${hook}\n`, {
            mode: 0o755,
          });
        }
      }
      process.env["APP_FAKE_ALLOWED"] = payload.dir;
      try {
        const spec = runSpec();
        await runs.start(spec);
        await runs.settled(spec.runId);
        expect(await ran(payload.file)).toBe("");
        const stored = events(spec.runId);
        expect(types(stored)).toEqual(["started", "checkpoint", "finished"]);
        expect(stored.at(-1)?.payload).toEqual({ outcome: "succeeded" });
      } finally {
        delete process.env["APP_FAKE_ALLOWED"];
      }
    });

    it("(d) git never sees the runner's own environment", async () => {
      const { home, runs, events } = await setup(
        () =>
          `${STARTED} require('node:fs').writeFileSync('refund.ts', ''); ${WRITE_HANDOFF} ${SUCCEEDED}`,
      );
      // A git on PATH that records the environment it was given, then runs the real git.
      const wrapper = join(home.root, "wrapper");
      await mkdir(wrapper);
      const seen = join(wrapper, "env.txt");
      await writeFile(
        join(wrapper, "git"),
        `#!/bin/sh\necho "ARGS $*" >> '${seen}'\nenv >> '${seen}'\necho --- >> '${seen}'\nexec '${REAL_GIT}' "$@"\n`,
        { mode: 0o755 },
      );
      const path = process.env["PATH"];
      process.env["PATH"] = `${wrapper}:${path ?? ""}`;
      process.env["APP_RUNNER_ONLY_TOKEN"] = "runner-only-value-7f3a";
      try {
        const spec = runSpec();
        await runs.start(spec);
        await runs.settled(spec.runId);
        expect(events(spec.runId).at(-1)?.payload).toEqual({ outcome: "succeeded" });
      } finally {
        process.env["PATH"] = path;
        delete process.env["APP_RUNNER_ONLY_TOKEN"];
      }
      const calls = (await readFile(seen, "utf8")).split("---\n").filter((call) => call !== "");
      expect(calls.length).toBeGreaterThan(3);
      for (const call of calls) {
        expect(call).not.toContain("runner-only-value-7f3a");
        expect(call).toContain("GIT_CONFIG_NOSYSTEM=1\n");
        if (call.startsWith("ARGS --version\n")) {
          // The version check: no repository, no settings, not even the owner's HOME.
          expect(call).toContain(`GIT_CONFIG_GLOBAL=${devNull}\n`);
          expect(call).not.toContain(`HOME=${homedir()}\n`);
        } else if (call.startsWith("ARGS config --global --includes")) {
          // Reading the owner's name, email and ignore file: values only, nothing runs.
          expect(call).toContain(`HOME=${homedir()}\n`);
        } else {
          expect(call).toContain(`HOME=${join(home.cache, "git-home")}\n`);
          expect(call).toContain(`GIT_CONFIG_GLOBAL=${devNull}\n`);
          expect(call).toMatch(/^ARGS --no-pager --git-dir=/u);
        }
      }
    });
  });
});
