import type { RunEvent } from "@diwan/contracts";
import { describe, expect, it } from "vitest";

import { type RunProgress, applyRunEvent, unpricedLegacyUsage } from "./projection.js";

const base: RunProgress = {
  state: "starting",
  activity: "",
  startedAt: null,
  endedAt: null,
  inputTokens: 0,
  outputTokens: 0,
  cacheTokens: 0,
  costMicroUsd: 0,
  usageExact: true,
  costUnpriced: false,
  usageCapped: false,
  checkpointSha: null,
  lastEventSeq: -1,
  pauseReason: null,
  machineDone: false,
};
const runId = "00000000-0000-4000-8000-000000000001";
const event = (seq: number, type: RunEvent["type"], payload: unknown): RunEvent =>
  ({ runId, seq, at: `2026-11-09T10:00:0${String(seq)}Z`, type, payload }) as RunEvent;

describe("applyRunEvent (docs/04 §3.2)", () => {
  it("sums usage in micro-dollars, so many small costs add up exactly (DIW-114)", () => {
    const tenths = Array.from({ length: 10 }, (_, seq) =>
      event(seq, "usage", {
        inputTokens: 1,
        outputTokens: 0,
        cacheTokens: 0,
        costUsd: 0.1,
        exact: true,
      }),
    );
    const total = tenths.reduce(applyRunEvent, base);
    // 0.1 added ten times in floating point is 0.9999999999999999.
    expect(total).toMatchObject({ costMicroUsd: 1_000_000, inputTokens: 10, usageExact: true });
  });

  it("stops a sum at 2^53 − 1 and says so, instead of losing precision silently (DIW-114)", () => {
    const near = {
      ...base,
      inputTokens: Number.MAX_SAFE_INTEGER - 10,
      costMicroUsd: Number.MAX_SAFE_INTEGER - 5,
    };
    const next = applyRunEvent(
      near,
      event(0, "usage", {
        inputTokens: 1_000_000_000,
        outputTokens: 3,
        cacheTokens: 0,
        costUsd: 100_000,
        exact: true,
      }),
    );
    expect(next).toMatchObject({
      inputTokens: Number.MAX_SAFE_INTEGER,
      outputTokens: 3,
      costMicroUsd: Number.MAX_SAFE_INTEGER,
      usageCapped: true,
    });
    expect(Number.isSafeInteger(next.inputTokens)).toBe(true);
    // A sum that fits is exact and not capped.
    expect(
      applyRunEvent(
        base,
        event(0, "usage", {
          inputTokens: 1_000_000_000,
          outputTokens: 0,
          cacheTokens: 0,
          costUsd: 1,
          exact: true,
        }),
      ).usageCapped,
    ).toBe(false);
  });

  it("marks a run's cost unknown when any of its usage has no price (DIW-114)", () => {
    const priced = applyRunEvent(
      base,
      event(0, "usage", {
        inputTokens: 5,
        outputTokens: 1,
        cacheTokens: 0,
        costUsd: 0.2,
        exact: false,
      }),
    );
    expect(priced.costUnpriced).toBe(false);
    const unpriced = applyRunEvent(
      priced,
      event(1, "usage", {
        inputTokens: 7,
        outputTokens: 2,
        cacheTokens: 9,
        costUsd: null,
        exact: false,
      }),
    );
    expect(unpriced).toMatchObject({
      inputTokens: 12,
      outputTokens: 3,
      cacheTokens: 9,
      costMicroUsd: 200_000,
      costUnpriced: true,
      usageExact: false,
    });
  });

  it("follows a run from start to finish", () => {
    const events = [
      event(0, "started", { adapter: "codex", adapterVersion: "1" }),
      event(1, "question", { questionId: runId, text: "Soft or hard delete?" }),
      event(2, "activity", { summary: "Writing tests" }),
      event(3, "usage", {
        inputTokens: 1,
        outputTokens: 2,
        cacheTokens: 3,
        costUsd: 0.1,
        exact: false,
      }),
      event(4, "rate_limited", { resetAt: null }),
      event(5, "finished", { outcome: "failed" }),
    ];
    const states = events.reduce<RunProgress[]>(
      (seen, each) => [...seen, applyRunEvent(seen.at(-1) ?? base, each)],
      [],
    );
    expect(states.map((each) => each.state)).toEqual([
      "running",
      "waiting",
      "running",
      "running",
      "rate_limited",
      "failed",
    ]);
    const last = states.at(-1);
    expect(last).toMatchObject({
      activity: "Writing tests",
      costMicroUsd: 100_000,
      usageExact: false,
      lastEventSeq: 5,
    });
    expect(last?.startedAt?.toISOString()).toBe("2026-11-09T10:00:00.000Z");
    expect(last?.endedAt?.toISOString()).toBe("2026-11-09T10:00:05.000Z");
  });

  it("ignores replays and keeps a paused or ended run as it is", () => {
    const started = applyRunEvent(base, event(0, "started", { adapter: "a", adapterVersion: "1" }));
    expect(applyRunEvent(started, event(0, "activity", { summary: "again" }))).toBe(started);
    const paused = { ...started, state: "paused" as const };
    expect(applyRunEvent(paused, event(1, "activity", { summary: "x" })).state).toBe("paused");
    const ended = { ...started, state: "cancelled" as const };
    const after = applyRunEvent(ended, event(1, "checkpoint", { sha: "abc1234" }));
    expect(after).toMatchObject({ state: "cancelled", checkpointSha: "abc1234" });
    expect(applyRunEvent(ended, event(2, "finished", { outcome: "succeeded" })).state).toBe(
      "cancelled",
    );
  });

  it("pauses a run its machine paused by itself, with the reason, and marks the machine done", () => {
    const running = applyRunEvent(base, event(0, "activity", { summary: "Writing tests" }));
    const paused = applyRunEvent(running, event(1, "paused", { reason: "runner_stopping" }));
    expect(paused).toMatchObject({
      state: "paused",
      pauseReason: "runner_stopping",
      machineDone: true,
    });
  });

  it("keeps the owner's pause reason when the machine's paused event arrives", () => {
    const owner: RunProgress = { ...base, state: "paused", pauseReason: "requested" };
    expect(applyRunEvent(owner, event(0, "paused", { reason: "requested" }))).toMatchObject({
      state: "paused",
      pauseReason: "requested",
      machineDone: true,
    });
  });

  it("R10: pauses a rate-limited run with the reason, so it can be resumed", () => {
    const limited = applyRunEvent(base, event(0, "rate_limited", { resetAt: null }));
    expect(applyRunEvent(limited, event(1, "paused", { reason: "rate_limited" }))).toMatchObject({
      state: "paused",
      pauseReason: "rate_limited",
      machineDone: true,
    });
  });

  it("R13: a question or limit replayed after a pause does not move the run back", () => {
    for (const pauseReason of ["requested", "machine_lost"] as const) {
      const paused: RunProgress = { ...base, state: "paused", pauseReason };
      const replayed = [
        event(0, "question", { questionId: runId, text: "Soft or hard delete?" }),
        event(1, "rate_limited", { resetAt: null }),
        event(2, "activity", { summary: "Still writing" }),
      ].reduce(applyRunEvent, paused);
      expect(replayed).toMatchObject({ state: "paused", pauseReason });
    }
  });

  it("marks the machine done on finished, even for a run the server already ended", () => {
    const cancelled: RunProgress = { ...base, state: "cancelled" };
    expect(applyRunEvent(cancelled, event(0, "finished", { outcome: "failed" }))).toMatchObject({
      state: "cancelled",
      machineDone: true,
    });
  });
});

describe("unpricedLegacyUsage (DIW-114 review)", () => {
  const usage = (costUsd: number | null, exact: boolean) =>
    event(0, "usage", { inputTokens: 900, outputTokens: 40, cacheTokens: 300, costUsd, exact });

  it("reads an older runner's Codex usage (cost 0, not exact) as unpriced, never $0.00", () => {
    const read = unpricedLegacyUsage("codex", usage(0, false));
    expect(read.type === "usage" && read.payload.costUsd).toBeNull();
    expect(applyRunEvent(base, read)).toMatchObject({ costUnpriced: true, costMicroUsd: 0 });
  });

  it("leaves every other usage as it came", () => {
    for (const [adapter, each] of [
      ["codex", usage(0.2, false)],
      ["codex", usage(0, true)],
      ["claude-code", usage(0, false)],
      ["codex", usage(null, false)],
    ] as const) {
      expect(unpricedLegacyUsage(adapter, each)).toBe(each);
    }
    const other = event(1, "activity", { summary: "Reading" });
    expect(unpricedLegacyUsage("codex", other)).toBe(other);
  });
});
