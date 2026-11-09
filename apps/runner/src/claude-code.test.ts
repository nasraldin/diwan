import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ClaudeCodeAdapter } from "@diwan/adapters";
import type { RunEvent } from "@diwan/contracts";
import { pino } from "pino";
import { afterEach, describe, expect, it } from "vitest";

import { homeWithMainClone, runSpec } from "../test/repo.js";
import { FileKeyStore } from "./keystore.js";
import { Outbox } from "./outbox.js";
import { RunManager } from "./runs.js";

/**
 * The claude-code adapter inside the real RunManager (worktree, outbox, checkpoint, handoff
 * check), with a stand-in `claude` that speaks the stream-json protocol the way Claude Code
 * 2.1.319 does (message shapes from packages/adapters/src/claude-code/fixtures/2.1.319).
 */
const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

const INIT = {
  type: "system",
  subtype: "init",
  session_id: "s",
  claude_code_version: "2.1.319",
  apiKeySource: "none",
  cwd: ".",
  tools: [],
};
const RESULT = {
  type: "result",
  subtype: "success",
  is_error: false,
  result: "Done",
  session_id: "s",
  total_cost_usd: 0.25,
  modelUsage: {
    "claude-sonnet": {
      inputTokens: 100,
      outputTokens: 20,
      cacheReadInputTokens: 1000,
      cacheCreationInputTokens: 0,
      costUSD: 0.25,
    },
  },
};
const LIMITED = [
  { type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: 1_794_199_200 } },
  {
    type: "result",
    subtype: "success",
    is_error: true,
    api_error_status: 429,
    result: "You've hit your session limit · resets 3:45pm",
    session_id: "s",
    total_cost_usd: 0,
    modelUsage: {},
  },
];

/** A `claude` stand-in: answers --version, reads the prompt, writes HANDOFF.md, prints `lines`. */
async function fakeClaude(lines: readonly object[]): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "diwan-fake-claude-"));
  cleanups.push(() => rm(folder, { recursive: true, force: true }));
  const program = join(folder, "claude.mjs");
  await writeFile(
    program,
    `import { writeFileSync } from "node:fs";
if (process.argv[2] === "--version") { console.log("2.1.319 (Claude Code)"); process.exit(0); }
let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  const first = input === "";
  input += chunk;
  if (first && input.includes("\\n")) {
    writeFileSync("HANDOFF.md", "# Handoff\\n\\n## Status\\nDone.\\n");
    for (const line of ${JSON.stringify(lines)}) console.log(JSON.stringify(line));
  }
});
process.stdin.on("end", () => process.exit(0));
`,
  );
  const executable = join(folder, "claude");
  await writeFile(executable, `#!/bin/sh\nexec '${process.execPath}' '${program}' "$@"\n`);
  await chmod(executable, 0o755);
  return executable;
}

async function setup(executable: string) {
  const { home, cleanup } = await homeWithMainClone();
  cleanups.push(cleanup);
  const outbox = await Outbox.open(home.outbox);
  cleanups.push(() => outbox.release());
  const runs = new RunManager({
    home,
    outbox,
    adapters: [new ClaudeCodeAdapter({ executable, interruptGraceMs: 500 })],
    maxConcurrency: 1,
    secrets: new FileKeyStore(join(home.internal, "test-secrets")),
    logger: pino({ level: "silent" }),
    machineName: "MacBook",
    shutdownGraceMs: 2_000,
  });
  const events = (runId: string): RunEvent[] => outbox.get(runId)?.pending(100_000) ?? [];
  return { runs, events };
}

describe("claude-code in the runner", () => {
  it("runs to success: started, activity, usage, checkpoint, finished", async () => {
    const { runs, events } = await setup(
      await fakeClaude([
        INIT,
        {
          type: "assistant",
          message: { content: [{ type: "text", text: "Added the refund rules." }] },
        },
        RESULT,
      ]),
    );
    const spec = runSpec({ adapter: "claude-code" });
    expect(await runs.start(spec)).toBeNull();
    await runs.settled(spec.runId);
    const stored = events(spec.runId);
    expect(stored.map((event) => event.type)).toEqual([
      "started",
      "activity",
      "usage",
      "checkpoint",
      "finished",
    ]);
    expect(stored[2]?.payload).toEqual({
      inputTokens: 100,
      outputTokens: 20,
      cacheTokens: 1000,
      costUsd: 0.25,
      exact: false,
    });
    expect(stored.at(-1)?.payload).toEqual({ outcome: "succeeded" });
  });

  it("a usage limit pauses the run: rate_limited, a checkpoint and paused, no finished", async () => {
    const { runs, events } = await setup(await fakeClaude([INIT, ...LIMITED]));
    const spec = runSpec({ adapter: "claude-code" });
    await runs.start(spec);
    await runs.settled(spec.runId);
    const stored = events(spec.runId);
    expect(stored.map((event) => event.type)).toEqual([
      "started",
      "rate_limited",
      "checkpoint",
      "paused",
    ]);
    expect(stored[1]?.payload).toEqual({ resetAt: "2026-11-09T04:40:00.000Z" });
    expect(stored[3]?.payload).toEqual({ reason: "rate_limited" });
  });
});
