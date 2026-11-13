import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, it } from "vitest";

import { describeAdapterContract } from "../contract/index.js";
import { ClaudeCodeAdapter } from "./adapter.js";

/** Transcripts captured from (or built on captures of) Claude Code 2.1.319: see fixtures/README.md. */
const used = new Set<string>();
const fixture = (name: string) => {
  const path = fileURLToPath(new URL(`./fixtures/2.1.319/${name}.jsonl`, import.meta.url));
  used.add(path);
  return path;
};

// A missing transcript would make the fake CLI fail its scenario for an unrelated reason.
it("plays only transcripts that exist", () => {
  expect(used.size).toBeGreaterThan(0);
  for (const path of used) expect(existsSync(path), path).toBe(true);
});

describeAdapterContract({
  name: "claude-code",
  makeAdapter: (executable) =>
    new ClaudeCodeAdapter({ executable, interruptGraceMs: 1_000, probeTimeoutMs: 5_000 }),
  scenarios: {
    finish: fixture("ok"),
    activity: {
      script: fixture("tools"),
      expect: [
        { type: "tool_call", payload: { tool: "Write", summary: "note.txt" } },
        { type: "tool_call", payload: { tool: "Bash", summary: "Print 42 using Node.js" } },
        {
          type: "file_changed",
          payload: { path: "note.txt", change: "added", previousPath: null },
        },
        {
          type: "activity",
          payload: { summary: expectString("Step 1 is done: I created `note.txt`") },
        },
      ],
    },
    question: { script: fixture("question"), answer: "Tea", text: "Do you prefer tea or coffee?" },
    usage: {
      script: fixture("usage-two-turns.synthesised"),
      // Turn 1 is ok.jsonl's real result (claude-haiku-5-5: 2 in, 4 out, 12,932 cache reads,
      // 18,231 cache writes, $0.0037777200000000005, subscription). Turn 2's cumulative totals
      // are 10 in, 30 out, 68,231 cache tokens, $0.01, so it reports the difference.
      expect: [
        {
          inputTokens: 2,
          outputTokens: 4,
          cacheTokens: 31_163,
          costUsd: 0.0037777200000000005,
          exact: false,
        },
        {
          inputTokens: 8,
          outputTokens: 26,
          cacheTokens: 37_068,
          costUsd: 0.01 - 0.0037777200000000005,
          exact: false,
        },
      ],
    },
    rateLimited: {
      script: fixture("rate-limited.synthesised"),
      resetAt: new Date(1_794_199_200 * 1000).toISOString(),
    },
    agentError: { script: fixture("signed-out"), retryable: false },
    crash: fixture("crash.synthesised"),
    malformedLine: fixture("malformed-line.synthesised"),
    longLine: {
      script: fixture("long-line.synthesised"),
      expect: { type: "activity", payload: { summary: `Long: ${"a".repeat(1_572_864)}` } },
    },
    cancel: fixture("interrupt"),
    cancelUnresponsive: fixture("unresponsive.synthesised"),
    pause: fixture("interrupt"),
    unsupportedVersion: fixture("unsupported-version.synthesised"),
  },
});

/** A partial-match helper for text that starts with `prefix`. */
function expectString(prefix: string): string {
  return expect.stringMatching(
    new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`),
  ) as string;
}
