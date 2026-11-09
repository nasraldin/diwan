import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

import { ClaudeCodeAdapter } from "../claude-code/adapter.js";
import { allExited, fakeCli, startRun } from "./harness.js";

const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const dispose of cleanup.splice(0).reverse()) await dispose();
});

describe("contract harness", () => {
  it("dispose ends the CLI even while a read is still pending after a timeout", async () => {
    const script = fileURLToPath(
      new URL("../claude-code/fixtures/2.1.319/unresponsive.synthesised.jsonl", import.meta.url),
    );
    const cli = await fakeCli(script);
    cleanup.push(() => cli.dispose());
    const run = await startRun(
      new ClaudeCodeAdapter({ executable: cli.executable, interruptGraceMs: 60_000 }),
    );
    await run.until("started");
    // The fake hangs, so the next read never comes back.
    await expect(run.next(200)).rejects.toThrow(/no event within/);
    const started = Date.now();
    await run.dispose();
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(await allExited(run.registered, 1_000)).toBe(true);
  });
});
