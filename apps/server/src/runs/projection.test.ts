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
});
