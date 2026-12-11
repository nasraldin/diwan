import { spawn } from "node:child_process";
import { once } from "node:events";
import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

import { ClaudeCodeAdapter } from "../claude-code/adapter.js";
import { EventEmitter } from "node:events";
import type { FSWatcher, watch } from "node:fs";
import { appendFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { allExited, fakeCli, type FakeRecord, startRun, waitForRecord } from "./harness.js";

const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const dispose of cleanup.splice(0).reverse()) await dispose();
});

describe("contract harness", () => {
  it("drains a real CLI probe’s stderr before returning its exit code", async () => {
    const folder = await mkdtemp(join(tmpdir(), "diwan-probe-"));
    cleanup.push(() => rm(folder, { recursive: true, force: true }));
    const script = join(folder, "response.jsonl");
    const output = `${"x".repeat(512 * 1024)}\nprobe finished\n`;
    await writeFile(
      script,
      JSON.stringify({
        respond: { args: ["--version"], stdout: "1.2.3\n", stderr: output, exit: 9 },
      }),
    );
    const entry = fileURLToPath(new URL("./fake-cli.ts", import.meta.url));
    const child = spawn(
      process.execPath,
      [entry, script, join(folder, "record.jsonl"), "--version"],
      {
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    try {
      const closed = once(child, "close");
      // Let the small stdout finish while the pipe on stderr still has undelivered writes.
      const stdout = await text(child.stdout);
      const stderr = await text(child.stderr);
      expect(await closed).toEqual([9, null]);
      expect(stdout).toBe("1.2.3\n");
      expect(stderr).toHaveLength(output.length);
      expect(stderr.endsWith("probe finished\n")).toBe(true);
    } finally {
      child.kill();
    }
  });

  it("takes the final unterminated stdin line before satisfying the EOF step", async () => {
    const folder = await mkdtemp(join(tmpdir(), "diwan-cli-input-"));
    cleanup.push(() => rm(folder, { recursive: true, force: true }));
    const script = join(folder, "input.jsonl");
    await writeFile(
      script,
      [
        { stdin: { contains: ["first request"] } },
        { stdout: "ready for the final request" },
        { stdin: { contains: ["final request"] } },
        { stdinEnd: true },
        { stdout: "complete" },
        { exit: 0 },
      ]
        .map((step) => JSON.stringify(step))
        .join("\n"),
    );
    const cli = await fakeCli(script);
    cleanup.push(() => cli.dispose());
    const child = spawn(cli.executable, { stdio: ["pipe", "pipe", "pipe"] });
    try {
      const closed = once(child, "close");
      const stdout = text(child.stdout);
      const stderr = text(child.stderr);
      child.stdin.write("first request\nfinal ");
      await cli.until((record) => record.stdin.length === 1);
      child.stdin.end("request");
      expect(await closed).toEqual([0, null]);
      expect(await stdout).toBe("ready for the final request\ncomplete\n");
      expect(await stderr).toBe("");
      expect(await cli.read()).toMatchObject({
        stdin: ["first request", "final request"],
        stdinEnded: true,
      });
    } finally {
      child.kill();
    }
  });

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

  const record = (stdin: string[]): FakeRecord => ({ starts: [], stdin, stdinEnded: false });

  it("the readiness barrier sees a change that lands while it is reading", async () => {
    const folder = await mkdtemp(join(tmpdir(), "diwan-barrier-"));
    cleanup.push(() => rm(folder, { recursive: true, force: true }));
    let reads = 0;
    const read = async () => {
      reads += 1;
      if (reads === 1) {
        // The fake appends its record while this read is in flight; the read returns before it.
        await appendFile(join(folder, "record.jsonl"), "{}\n");
        await new Promise((resolve) => setTimeout(resolve, 50));
        return record([]);
      }
      return record(["prompt"]);
    };
    const started = Date.now();
    const result = await waitForRecord(folder, read, (r) => r.stdin.length > 0, 5_000);
    expect(result.stdin).toEqual(["prompt"]);
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  /** A watcher that is created fine but never reports anything (a missed or late event). */
  const silentWatch = (() => {
    const watcher = new EventEmitter() as FSWatcher;
    watcher.close = () => watcher;
    return watcher;
  }) as unknown as typeof watch;

  it("the readiness barrier still looks again when a working watcher stays silent (R5)", async () => {
    let reads = 0;
    const read = () => {
      reads += 1;
      return Promise.resolve(record(reads >= 3 ? ["prompt"] : []));
    };
    const started = Date.now();
    const result = await waitForRecord(
      "/unused",
      read,
      (r) => r.stdin.length > 0,
      5_000,
      silentWatch,
    );
    expect(result.stdin).toEqual(["prompt"]);
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  it("the readiness barrier reads again after a change reported during a deferred read (R5)", async () => {
    let listener: (() => void) | undefined;
    const watching = ((_folder: string, callback: () => void) => {
      listener = callback;
      const watcher = new EventEmitter() as FSWatcher;
      watcher.close = () => watcher;
      return watcher;
    }) as unknown as typeof watch;
    let reads = 0;
    const read = async () => {
      reads += 1;
      if (reads === 1) {
        // The change is reported while this read is still in flight; the read returns stale.
        await new Promise((resolve) => setTimeout(resolve, 20));
        listener?.();
        await new Promise((resolve) => setTimeout(resolve, 20));
        return record([]);
      }
      return record(["prompt"]);
    };
    const started = Date.now();
    const result = await waitForRecord("/unused", read, (r) => r.stdin.length > 0, 5_000, watching);
    expect(result.stdin).toEqual(["prompt"]);
    expect(reads).toBe(2);
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  it("the readiness barrier polls when the folder can't be watched", async () => {
    let reads = 0;
    const read = () => {
      reads += 1;
      return Promise.resolve(record(reads >= 3 ? ["prompt"] : []));
    };
    const result = await waitForRecord(
      "/nonexistent/diwan-barrier",
      read,
      (r) => r.stdin.length > 0,
      5_000,
    );
    expect(result.stdin).toEqual(["prompt"]);
  });

  it("the readiness barrier gives up after its timeout with what it saw", async () => {
    await expect(
      waitForRecord(
        "/nonexistent/diwan-barrier",
        () => Promise.resolve(record([])),
        () => false,
        100,
      ),
    ).rejects.toThrow(/didn't get there within 100 ms/);
  });
});
