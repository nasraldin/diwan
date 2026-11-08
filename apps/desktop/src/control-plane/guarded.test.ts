import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { GUARD_SOURCE, emptyDataDir } from "../../test/helpers.js";
import { childEnvironment, spawnGuarded } from "./guarded.js";
import { isAlive } from "./processes.js";
import { RotatingLog } from "./rotating-log.js";

const runtime = { nodePath: process.execPath, guardPath: GUARD_SOURCE };

async function guardedShell(script: string, graceMs = 5_000, marker: string | null = null) {
  const log = new RotatingLog(join(await emptyDataDir(), "child.log"));
  return spawnGuarded({
    ...runtime,
    program: "/bin/sh",
    args: ["-c", script],
    stopSignal: "SIGTERM",
    graceMs,
    env: childEnvironment(),
    log,
    marker,
  });
}

describe("spawnGuarded", () => {
  it("reports the program's pid and exit code", async () => {
    const child = await guardedShell("exit 3");
    expect(await child.pid).toBeGreaterThan(0);
    expect(await child.exited).toEqual({ code: 3, signal: null });
  });

  it("stops the program with its stop signal", async () => {
    const child = await guardedShell("exec sleep 60");
    const pid = await child.pid;
    const exit = await child.stop();
    expect(exit.code).toBe(128 + 15);
    expect(isAlive(pid)).toBe(false);
  });

  it("SIGKILLs a program that ignores its stop signal after the grace period", async () => {
    const child = await guardedShell("trap '' TERM; while :; do sleep 0.1; done", 300);
    const pid = await child.pid;
    // Let the shell install its trap first.
    await new Promise((resolve) => setTimeout(resolve, 200));
    const started = Date.now();
    const exit = await child.stop();
    expect(Date.now() - started).toBeGreaterThanOrEqual(250);
    expect(exit.code).toBe(128 + 9);
    expect(isAlive(pid)).toBe(false);
  });

  it("passes no Electron or Node switches to the program", () => {
    process.env["ELECTRON_RUN_AS_NODE"] = "1";
    process.env["NODE_OPTIONS"] = "--inspect";
    try {
      const env = childEnvironment();
      expect(env["ELECTRON_RUN_AS_NODE"]).toBeUndefined();
      expect(env["NODE_OPTIONS"]).toBeUndefined();
      expect(env["LC_ALL"]).toBe("C");
    } finally {
      delete process.env["ELECTRON_RUN_AS_NODE"];
      delete process.env["NODE_OPTIONS"];
    }
  });
});

describe("spawnGuarded when the guard itself dies (R4 regression)", () => {
  it("stops the program when its guard is killed -9 while the app lives", async () => {
    // A program that keeps its own command line (as postgres and temporal do; `exec` would not).
    const child = await guardedShell("while :; do sleep 0.1; done");
    const pid = await child.pid;
    const guardPid = await child.guardPid;
    // Let the shell settle so `ps` sees it as it will stay.
    await new Promise((resolve) => setTimeout(resolve, 200));
    process.kill(guardPid, "SIGKILL");
    await child.exited;
    // `exited` resolves only once the program is gone too: no orphan, even without the guard.
    expect(isAlive(pid)).toBe(false);
  });

  it("stop() after the guard died still stops the program", async () => {
    const child = await guardedShell("while :; do sleep 0.1; done");
    const pid = await child.pid;
    await new Promise((resolve) => setTimeout(resolve, 200));
    process.kill(await child.guardPid, "SIGKILL");
    await child.stop();
    expect(isAlive(pid)).toBe(false);
  });
});

describe("guard-death cleanup checks identity first (R6 regression)", () => {
  it("never signals a process that runs the same program for another data folder", async () => {
    // The pid's command line has the program, but not this run's data-folder marker: a reused
    // pid running the same executable for another control plane must be left alone.
    const child = await guardedShell(
      "while :; do sleep 0.1; done",
      5_000,
      "-D /data/of/this/control-plane",
    );
    const pid = await child.pid;
    await new Promise((resolve) => setTimeout(resolve, 200));
    try {
      process.kill(await child.guardPid, "SIGKILL");
      await child.exited;
      expect(isAlive(pid)).toBe(true);
    } finally {
      process.kill(pid, "SIGKILL");
    }
  });
});
