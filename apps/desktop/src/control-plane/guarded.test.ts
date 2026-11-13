import { spawn } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { GUARD_SOURCE, emptyDataDir, eventually } from "../../test/helpers.js";
import { childEnvironment, spawnGuarded } from "./guarded.js";
import { isAlive, startTimeOf } from "./processes.js";
import { RotatingLog } from "./rotating-log.js";

const runtime = { nodePath: process.execPath, guardPath: GUARD_SOURCE };

async function guardedShell(script: string, graceMs = 5_000) {
  const log = new RotatingLog(join(await emptyDataDir(), "child.log"));
  return spawnGuarded({
    ...runtime,
    program: "/bin/sh",
    args: ["-c", script],
    stopSignal: "SIGTERM",
    graceMs,
    env: childEnvironment(),
    log,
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

const GUARDED_MODULE = fileURLToPath(
  new URL("../../dist/control-plane/guarded.js", import.meta.url),
);

describe("a program that cannot start (R8 regression)", () => {
  it("fails once through `exited`, with no unhandled rejection, in plain Node", async () => {
    const script = `
      const { spawnGuarded, childEnvironment } = await import(${JSON.stringify(GUARDED_MODULE)});
      const child = spawnGuarded({
        nodePath: process.execPath,
        guardPath: ${JSON.stringify(GUARD_SOURCE)},
        program: "/nonexistent/diwan-program",
        args: [],
        stopSignal: "SIGTERM",
        graceMs: 20,
        env: childEnvironment(),
        log: { write() { return true; } },
      });
      const exit = await child.exited;
      await new Promise((resolve) => setTimeout(resolve, 200));
      process.stdout.write(JSON.stringify(exit));
    `;
    const result = await new Promise<{ code: number | null; stdout: string }>((resolve) => {
      const node = spawn(process.execPath, ["--input-type=module", "-e", script], {
        stdio: ["ignore", "pipe", "pipe"],
      });
      let stdout = "";
      node.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
      node.on("close", (code) => {
        resolve({ code, stdout });
      });
    });
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ code: 127, signal: null });
  });
});

describe("a record the guard cannot publish (R9 regression)", () => {
  it("makes the guard stop its program and exit non-zero", async () => {
    const dir = await emptyDataDir();
    const record = join(dir, "record.json");
    await mkdir(record); // a folder where the record file should go: the rename fails
    const pidFile = join(dir, "program.pid");
    const guard = spawn(
      process.execPath,
      [
        GUARD_SOURCE,
        "--record",
        record,
        "SIGTERM",
        "2000",
        "/bin/sh",
        "-c",
        `echo $$ > ${pidFile}; while :; do sleep 0.1; done`,
      ],
      { stdio: ["ignore", "ignore", "ignore", "ipc"] },
    );
    const exit = await new Promise<number | null>((resolve) => guard.once("exit", resolve));
    expect(exit).toBe(70);
    const pid = Number((await readFile(pidFile, "utf8").catch(() => "0")).trim());
    if (pid > 0) {
      const alive = isAlive(pid);
      if (alive) process.kill(pid, "SIGKILL");
      expect(alive).toBe(false);
    }
    expect(await readdir(dir)).toEqual(
      expect.not.arrayContaining([expect.stringMatching(/\.tmp$/)]),
    );
  });

  it("publishes a complete record (pid, start time, exact command line) at its own path", async () => {
    const dir = await emptyDataDir();
    const start = () =>
      spawnGuarded({
        ...runtime,
        program: "/bin/sleep",
        args: ["30"],
        stopSignal: "SIGTERM",
        graceMs: 2_000,
        env: childEnvironment(),
        log: new RotatingLog(join(dir, "child.log")),
        record: { dir, name: "sleep" },
      });
    const first = start();
    const second = start();
    // Two guards for the same part never share a record file.
    expect(first.recordPath).toMatch(/\/sleep\.[0-9a-f-]{36}\.json$/);
    expect(first.recordPath).not.toBe(second.recordPath);
    const identity = await first.identity;
    await second.identity;
    expect(JSON.parse(await readFile(first.recordPath ?? "", "utf8"))).toEqual(identity);
    expect(identity.command).toBe("/bin/sleep 30");
    expect(identity.startedAt).toBe(await startTimeOf(identity.pid));
    await Promise.all([first.stop(), second.stop()]);
    // Each owner removed its own record once its guard had exited.
    expect(await readdir(dir)).toEqual(["child.log"]);
  });
});

const GUARD_PARENT = fileURLToPath(
  new URL("../../test/fixtures/guard-parent.mjs", import.meta.url),
);
const SLOW_PRELOAD = fileURLToPath(
  new URL("../../test/fixtures/slow-identity-preload.mjs", import.meta.url),
);

describe("the app dies before the guard reports its program (R11 regression)", () => {
  it("the guard stops its program and exits instead of crashing on the dead IPC channel", async () => {
    const dir = await emptyDataDir();
    const flag = join(dir, "inside-ps");
    const record = join(dir, "record.json");
    const parent = spawn(
      process.execPath,
      [GUARD_PARENT, GUARD_SOURCE, SLOW_PRELOAD, record, flag, "/bin/sleep", "60"],
      { stdio: ["ignore", "pipe", "ignore"] },
    );
    const guardPid = Number(
      (
        await new Promise<string>((resolve) =>
          parent.stdout.once("data", (chunk: Buffer) => {
            resolve(chunk.toString());
          }),
        )
      ).trim(),
    );
    // Wait until the guard is inside its start-time lookup, then kill its parent. The preload
    // holds for 1.5 s; under a busy turbo verify that hand-off can take longer than a short
    // fixed poll, so wait until the flag is set (or 30 s).
    const programPid = await eventually(async () => {
      const value = Number((await readFile(flag, "utf8").catch(() => "0")).trim());
      return value > 0 ? value : false;
    }, 30_000);
    // R11 only if the kill lands inside the lookup: the hold has not ended yet.
    const holdEnded = await readFile(`${flag}.done`).then(
      () => true,
      () => false,
    );
    expect(holdEnded).toBe(false);
    parent.kill("SIGKILL");
    await new Promise((resolve) => parent.once("exit", resolve));

    // The guard finishes its lookup, finds the channel gone, stops the program and leaves.
    let leftover: number[] | undefined;
    try {
      await eventually(() => {
        if (isAlive(guardPid) || isAlive(programPid)) return Promise.resolve(false);
        return Promise.resolve(true);
      }, 30_000);
    } finally {
      leftover = [guardPid, programPid].filter((pid) => isAlive(pid));
      for (const pid of leftover) process.kill(pid, "SIGKILL");
    }
    expect(leftover).toEqual([]);
  });
});

const REMOVAL_BARRIER = fileURLToPath(
  new URL("../../test/fixtures/record-removal-barrier.mjs", import.meta.url),
);

describe("a guard whose app is gone never deletes a record (R12 regression)", () => {
  it("leaves a replacement guard's record at the same path untouched", async () => {
    const dir = await emptyDataDir();
    // The worst case on purpose: both guards get the same record path.
    const record = join(dir, "temporal.json");
    const paused = join(dir, "paused");
    const resume = join(dir, "resume");
    const launch = (barrier: boolean) => {
      const guard = spawn(
        process.execPath,
        [
          ...(barrier ? ["--import", REMOVAL_BARRIER] : []),
          GUARD_SOURCE,
          "--record",
          record,
          "SIGTERM",
          "500",
          "/bin/sleep",
          "60",
        ],
        {
          stdio: ["ignore", "ignore", "ignore", "ipc"],
          env: {
            ...process.env,
            DIWAN_TEST_RECORD: record,
            DIWAN_TEST_PAUSED: paused,
            DIWAN_TEST_RESUME: resume,
          },
        },
      );
      const spawned = new Promise<number>((resolve) =>
        guard.once("message", (message: { pid: number }) => {
          resolve(message.pid);
        }),
      );
      return { guard, spawned };
    };

    // The old guard: its app goes away; it stops its program.
    const old = launch(true);
    const oldProgram = await old.spawned;
    const oldExit = new Promise((resolve) => old.guard.once("exit", resolve));
    old.guard.disconnect();
    for (let tries = 0; tries < 200 && isAlive(oldProgram); tries++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(isAlive(oldProgram)).toBe(false);

    // The restarted app's replacement guard publishes its record at the same path.
    const replacement = launch(false);
    const newProgram = await replacement.spawned;
    try {
      // Let the old guard go on (if it was pinned at a removal) and finish.
      await writeFile(resume, "go");
      await oldExit;
      const kept = JSON.parse(await readFile(record, "utf8").catch(() => "null")) as {
        pid: number;
      } | null;
      expect(kept?.pid).toBe(newProgram);
    } finally {
      const exited = new Promise((resolve) => replacement.guard.once("exit", resolve));
      replacement.guard.disconnect();
      await exited;
    }
    expect(isAlive(newProgram)).toBe(false);
  });
});
