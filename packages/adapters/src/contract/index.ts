import type { RunUsageDelta } from "@diwan/contracts";
import { afterEach, describe, expect, it } from "vitest";

import type { AdapterEvent, AgentAdapter } from "../adapter.js";
import {
  allExited,
  CONTRACT_PROMPT,
  type ContractRun,
  type FakeCli,
  fakeCli,
  RUN_ENV_MARKER,
  RUNNER_ENV_MARKER,
  startRun,
} from "./harness.js";

export { checkEvent, CONTRACT_PROMPT, fakeCli, startRun } from "./harness.js";
export type { ContractRun, FakeCli, FakeRecord } from "./harness.js";

/**
 * One adapter under the shared contract (docs/13, docs/16 §3: “every adapter implements
 * AgentAdapter and passes the shared contract suite”). The suite is adapter-agnostic: it knows
 * only `AgentAdapter`, `RunEvent` and the fake CLI. Each adapter brings transcripts of its own
 * CLI as fake-CLI scripts (real captures where possible) and says what they must produce.
 */
export interface AdapterContractSubject {
  /** Shown in the test names. */
  name: string;
  /**
   * The adapter under test, running `executable` instead of its real CLI. Keep its grace
   * periods short (a second or less) so the cancel and pause cases run fast.
   */
  makeAdapter(executable: string): AgentAdapter;
  scenarios: {
    /**
     * A run that does a little and finishes successfully. The prompt (`CONTRACT_PROMPT`) must
     * reach the CLI (argv or stdin), and the script should check that it was sent.
     */
    finish: string;
    /** Agent activity; `expect` lists events that must appear in this order (partial match). */
    activity: { script: string; expect: AdapterEvent[] };
    /**
     * The agent asks the owner a question, waits for `answer` (the script should check that it
     * arrived), then finishes successfully. `null` only for a CLI with no way to ask the owner
     * while it runs; the cases that need it are then skipped, visibly.
     */
    question: { script: string; answer: string; text: string | RegExp } | null;
    /**
     * Exactly these `usage` events, in order: each is the usage since the previous one. The
     * script must report usage at least twice (two turns, or cumulative totals that grow), so
     * the delta rule is really exercised.
     */
    usage: {
      script: string;
      expect: RunUsageDelta[];
      /**
       * For a CLI that reports usage once per turn and can only start another turn when the
       * owner answers (Codex): the answer the suite sends when the script asks a question.
       */
      answer?: string;
    };
    /** The provider's usage limit: `rate_limited`, then the stream ends without `finished`. */
    rateLimited: { script: string; resetAt: string | null };
    /** The agent reports a failure (signed out, say): an `error`, then `finished { failed }`. */
    agentError: { script: string; retryable: boolean };
    /** The CLI exits with an error code and no final result. */
    crash: string;
    /** A successful run whose output has a line that is not protocol (not JSON). */
    malformedLine: string;
    /**
     * A successful run with one stdout line longer than AgentProcess's line limit (1 Mi
     * characters), so it arrives in `cut` pieces; `expect` is the event that line makes.
     */
    longLine: { script: string; expect: AdapterEvent };
    /** A run that keeps going until it is stopped (`stop`, or the run's abort signal). */
    cancel: string;
    /** A CLI that ignores every polite request to stop (`hang`): stop must still end it. */
    cancelUnresponsive: string;
    /** A run that keeps going until it is paused. */
    pause: string;
    /** The CLI reports a version the adapter doesn't support; `null` when it pins none. */
    unsupportedVersion: string | null;
  };
}

const MISSING_CLI = "/nonexistent/diwan-contract/agent-cli";

/**
 * Registers the contract suite for one adapter. Call it from that adapter's test file:
 *
 * ```ts
 * describeAdapterContract({ name: "codex", makeAdapter: (cli) => new CodexAdapter({ executable: cli }), scenarios });
 * ```
 */
export function describeAdapterContract(subject: AdapterContractSubject): void {
  const { scenarios } = subject;

  describe(`${subject.name} · adapter contract`, { timeout: 30_000 }, () => {
    const cleanup: (() => Promise<void>)[] = [];
    afterEach(async () => {
      const disposers = cleanup.splice(0).reverse();
      let index = 0;
      const disposeNext = async (): Promise<boolean> => {
        if (index >= disposers.length) return false;
        const dispose = disposers[index];
        index += 1;
        if (dispose === undefined) return false;
        await dispose();
        return true;
      };
      const __poll_disposeNext = (): Promise<void> =>
        disposeNext().then((again) => (again ? __poll_disposeNext() : undefined));
      await __poll_disposeNext();
    });

    async function begin(
      script: string,
    ): Promise<{ run: ContractRun; cli: FakeCli; adapter: AgentAdapter }> {
      const cli = await fakeCli(script);
      cleanup.push(() => cli.dispose());
      const adapter = subject.makeAdapter(cli.executable);
      const run = await startRun(adapter);
      cleanup.push(() => run.dispose());
      return { run, cli, adapter };
    }

    const last = (events: readonly AdapterEvent[]) => events.at(-1);

    it("start: reports `started` first and runs the CLI in the worktree with the run's environment only", async () => {
      const { run, cli, adapter } = await begin(scenarios.finish);
      const first = await run.next();
      expect(first).toEqual({
        type: "started",
        payload: {
          adapter: adapter.id,
          adapterVersion: expect.stringContaining(adapter.version) as string,
        },
      });
      await run.rest();
      const record = await cli.read();
      expect(record.starts.length).toBeGreaterThan(0);
      for (const start of record.starts) {
        expect(start.cwd).toBe(run.context.workdir);
        expect(start.env).toContain(RUN_ENV_MARKER);
        expect(start.env).not.toContain(RUNNER_ENV_MARKER);
      }
      const sent = [...record.starts.flatMap((start) => start.argv), ...record.stdin].join("\n");
      expect(sent).toContain(CONTRACT_PROMPT);
      // Every process the CLI was started as was registered, and nothing else was.
      expect(run.registered.length).toBe(record.starts.length);
      const byPid = (left: number, right: number) => left - right;
      expect(run.registered.map((agent) => agent.pid).sort(byPid)).toEqual(
        record.starts.map((start) => start.pid).sort(byPid),
      );
    });

    it("start: every process it started is registered and gone when the stream ends", async () => {
      const { run } = await begin(scenarios.finish);
      await run.rest();
      expect(await allExited(run.registered)).toBe(true);
    });

    it("start: writes the CLI's raw output to the run log", async () => {
      const { run } = await begin(scenarios.finish);
      await run.rest();
      expect(run.output.filter((entry) => entry.stream === "stdout").length).toBeGreaterThan(0);
    });

    it("activity: translates the agent's work into activity events, in order", async () => {
      const { run } = await begin(scenarios.activity.script);
      const events = await run.rest();
      let from = 0;
      for (const wanted of scenarios.activity.expect) {
        const index = events.findIndex(
          (event, position) => position >= from && matches(event, wanted),
        );
        expect(
          index,
          `expected ${JSON.stringify(wanted)} after event ${String(from)} in ${JSON.stringify(events)}`,
        ).toBeGreaterThanOrEqual(0);
        from = index + 1;
      }
      expect(last(events)).toEqual({ type: "finished", payload: { outcome: "succeeded" } });
    });

    const question = scenarios.question;
    it.skipIf(question === null)(
      "question: asks the owner, takes the answer through send(), and carries on",
      async () => {
        if (question === null) return;
        const { run, adapter, cli } = await begin(question.script);
        const event = await run.until("question");
        if (event.type !== "question") throw new Error("unreachable");
        expect(event.payload.questionId).toMatch(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
        );
        const { text } = question;
        if (typeof text === "string") expect(event.payload.text).toContain(text);
        else expect(event.payload.text).toMatch(text);
        await adapter.send(run.spec.runId, question.answer);
        const rest = await run.rest();
        expect(last(rest)).toEqual({ type: "finished", payload: { outcome: "succeeded" } });
        expect((await cli.read()).stdin.join("\n")).toContain(question.answer);
      },
    );

    it.skipIf(question === null)(
      "question: a stop while a question is open cancels the run",
      async () => {
        if (question === null) return;
        const { run, adapter } = await begin(question.script);
        await run.until("question");
        await adapter.stop(run.spec.runId);
        const events = await run.rest();
        expect(last(events)).toEqual({ type: "finished", payload: { outcome: "cancelled" } });
        expect(await allExited(run.registered)).toBe(true);
      },
    );

    it("usage: reports token counts and cost as usage events (deltas that sum to the run's total)", async () => {
      const { run, adapter } = await begin(scenarios.usage.script);
      const { answer } = scenarios.usage;
      if (answer !== undefined) {
        await run.until("question");
        await adapter.send(run.spec.runId, answer);
      }
      await run.rest();
      const events = run.events;
      const usage = events.flatMap((event) => (event.type === "usage" ? [event.payload] : []));
      expect(scenarios.usage.expect.length).toBeGreaterThanOrEqual(2);
      expect(usage).toEqual(scenarios.usage.expect);
    });

    it("rate_limited: reports the limit with its reset time and ends without finished", async () => {
      const { run } = await begin(scenarios.rateLimited.script);
      const events = await run.rest();
      expect(events).toContainEqual({
        type: "rate_limited",
        payload: { resetAt: scenarios.rateLimited.resetAt },
      });
      expect(events.some((event) => event.type === "finished")).toBe(false);
      expect(events.some((event) => event.type === "error")).toBe(false);
      expect(await allExited(run.registered)).toBe(true);
    });

    it("finish: ends with finished { succeeded } and nothing after it", async () => {
      const { run } = await begin(scenarios.finish);
      const events = await run.rest();
      expect(events.filter((event) => event.type === "finished")).toHaveLength(1);
      expect(last(events)).toEqual({ type: "finished", payload: { outcome: "succeeded" } });
      expect(events.some((event) => event.type === "error")).toBe(false);
    });

    it("finish: an error the agent reports ends the run failed, with the reason", async () => {
      const { run } = await begin(scenarios.agentError.script);
      const events = await run.rest();
      const errors = events.filter((event) => event.type === "error");
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0]).toMatchObject({ payload: { retryable: scenarios.agentError.retryable } });
      expect(last(events)).toEqual({ type: "finished", payload: { outcome: "failed" } });
    });

    it("failure: a CLI that isn't installed fails the run with an actionable, non-retryable error", async () => {
      const adapter = subject.makeAdapter(MISSING_CLI);
      const run = await startRun(adapter);
      cleanup.push(() => run.dispose());
      const events = await run.rest();
      expect(events).toEqual([
        { type: "error", payload: { message: expect.any(String) as string, retryable: false } },
        { type: "finished", payload: { outcome: "failed" } },
      ]);
      const info = await adapter.detect();
      expect(info).toMatchObject({
        id: adapter.id,
        installed: false,
        version: null,
        signedIn: false,
      });
    });

    const unsupported = scenarios.unsupportedVersion;
    it.skipIf(unsupported === null)(
      "failure: an unsupported CLI version fails the run before the agent gets the task",
      async () => {
        if (unsupported === null) return;
        const { run, cli } = await begin(unsupported);
        const events = await run.rest();
        expect(last(events)).toEqual({ type: "finished", payload: { outcome: "failed" } });
        expect(events.find((event) => event.type === "error")).toMatchObject({
          payload: { retryable: false },
        });
        const record = await cli.read();
        const sent = [...record.starts.flatMap((start) => start.argv), ...record.stdin].join("\n");
        expect(sent).not.toContain(CONTRACT_PROMPT);
      },
    );

    it("failure: a CLI that crashes without finishing fails the run", async () => {
      const { run } = await begin(scenarios.crash);
      const events = await run.rest();
      expect(events.some((event) => event.type === "error")).toBe(true);
      expect(last(events)).toEqual({ type: "finished", payload: { outcome: "failed" } });
      expect(await allExited(run.registered)).toBe(true);
    });

    it("failure: a line that isn't protocol is logged and skipped, not fatal", async () => {
      const { run } = await begin(scenarios.malformedLine);
      const events = await run.rest();
      expect(last(events)).toEqual({ type: "finished", payload: { outcome: "succeeded" } });
      expect(run.output.some((entry) => entry.stream === "stdout" && !isJson(entry.line))).toBe(
        true,
      );
    });

    it("failure: a line longer than the line limit (cut pieces) is put back together", async () => {
      const { run } = await begin(scenarios.longLine.script);
      const events = await run.rest(20_000);
      expect(events.some((event) => matches(event, scenarios.longLine.expect))).toBe(true);
      expect(last(events)).toEqual({ type: "finished", payload: { outcome: "succeeded" } });
    });

    it("cancel: stop() ends the agent and the stream with finished { cancelled }", async () => {
      const { run, adapter } = await begin(scenarios.cancel);
      await run.until("started");
      await adapter.stop(run.spec.runId);
      const events = await run.rest();
      expect(last(events)).toEqual({ type: "finished", payload: { outcome: "cancelled" } });
      expect(await allExited(run.registered)).toBe(true);
    });

    it("cancel: stop() ends a CLI that ignores it, after the adapter's grace period", async () => {
      const { run, adapter } = await begin(scenarios.cancelUnresponsive);
      await run.until("started");
      await adapter.stop(run.spec.runId);
      const events = await run.rest();
      expect(last(events)).toEqual({ type: "finished", payload: { outcome: "cancelled" } });
      expect(await allExited(run.registered)).toBe(true);
    });

    it("cancel: aborting the run's signal ends it the same way", async () => {
      const { run } = await begin(scenarios.cancel);
      await run.until("started");
      run.abort.abort();
      const events = await run.rest();
      expect(last(events)).toEqual({ type: "finished", payload: { outcome: "cancelled" } });
      expect(await allExited(run.registered)).toBe(true);
    });

    it("cancel: a stop before the stream is read means the agent never starts", async () => {
      const { run, adapter, cli } = await begin(scenarios.cancel);
      await adapter.stop(run.spec.runId);
      const events = await run.rest();
      expect(events).toEqual([{ type: "finished", payload: { outcome: "cancelled" } }]);
      expect((await cli.read()).starts).toHaveLength(0);
    });

    it("pause: pause() ends the agent and the stream without finished", async () => {
      const { run, adapter } = await begin(scenarios.pause);
      await run.until("started");
      await adapter.pause(run.spec.runId);
      const events = await run.rest();
      expect(events.some((event) => event.type === "finished")).toBe(false);
      expect(events.some((event) => event.type === "error")).toBe(false);
      expect(await allExited(run.registered)).toBe(true);
    });

    it("send, pause and stop for a run the adapter doesn't know throw", async () => {
      const adapter = subject.makeAdapter(MISSING_CLI);
      const unknown = "00000000-0000-4000-8000-000000000000";
      await expect(adapter.send(unknown, "hello")).rejects.toThrow();
      await expect(adapter.pause(unknown)).rejects.toThrow();
      await expect(adapter.stop(unknown)).rejects.toThrow();
    });
  });
}

/** `wanted` is a partial event: its type must be equal and its payload fields must match. */
function matches(event: AdapterEvent, wanted: AdapterEvent): boolean {
  try {
    expect(event).toMatchObject(wanted);
    return true;
  } catch {
    return false;
  }
}

function isJson(line: string): boolean {
  try {
    JSON.parse(line);
    return true;
  } catch {
    return false;
  }
}
