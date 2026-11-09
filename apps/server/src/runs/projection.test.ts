import type { RunEvent } from "@diwan/contracts";
import { describe, expect, it } from "vitest";

import { type RunProgress, applyRunEvent } from "./projection.js";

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
  checkpointSha: null,
  lastEventSeq: -1,
  pauseReason: null,
  machineDone: false,
};
const runId = "00000000-0000-4000-8000-000000000001";
const event = (seq: number, type: RunEvent["type"], payload: unknown): RunEvent =>
  ({ runId, seq, at: `2026-11-09T10:00:0${String(seq)}Z`, type, payload }) as RunEvent;

describe("applyRunEvent (docs/04 §3.2)", () => {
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
