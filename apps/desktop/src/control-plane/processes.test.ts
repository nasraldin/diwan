import { spawn } from "node:child_process";
import { readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { buildWaiter, emptyDataDir } from "../../test/helpers.js";
import {
  commandLine,
  commandOf,
  isAlive,
  isSameProcess,
  startTimeOf,
  terminateIdentified,
} from "./processes.js";
import { reapRecords } from "./records.js";

const started: number[] = [];
afterEach(() => {
  for (const pid of started.splice(0)) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // Already gone.
    }
  }
});

async function run(args: string[]): Promise<{ program: string; pid: number }> {
  const program = await buildWaiter(await emptyDataDir());
  const child = spawn(program, args, { stdio: "ignore" });
  const pid = child.pid ?? 0;
  started.push(pid);
  // Until exec has happened, ps still shows the parent's command line.
  for (
    let tries = 0;
    tries < 100 && (await commandOf(pid)) !== commandLine(program, args);
    tries++
  ) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return { program, pid };
}

describe("process identity (R6 regression)", () => {
  it("is the exact command line: a single argument with a space is not two arguments", async () => {
    // The other control plane's folder is "/x/postgres Other"; ours is "/x/postgres".
    const { program, pid } = await run(["--pgdata=/x/postgres Other"]);
    const startedAt = (await startTimeOf(pid)) ?? "";
    const ours = { pid, command: commandLine(program, ["--pgdata=/x/postgres"]), startedAt };
    expect(await isSameProcess(ours)).toBe(false);

    // A stale record for our folder whose pid now runs the same program for the other folder.
    const dir = await emptyDataDir();
    await writeFile(join(dir, "initdb.1.json"), JSON.stringify(ours));
    expect(await reapRecords(dir, "initdb", ours.command, [["SIGTERM", 500]])).toEqual([]);
    expect(isAlive(pid)).toBe(true);
  });

  it("never signals from a record without a start time", async () => {
    const { program, pid } = await run(["--pgdata=/x/postgres"]);
    const dir = await emptyDataDir();
    const command = commandLine(program, ["--pgdata=/x/postgres"]);
    await writeFile(join(dir, "initdb.1.json"), JSON.stringify({ pid, command }));
    expect(await reapRecords(dir, "initdb", command, [["SIGTERM", 500]])).toEqual([]);
    expect(isAlive(pid)).toBe(true);
  });

  it("never signals a record made for another command line, even if the process matches it", async () => {
    const { program, pid } = await run(["--pgdata=/elsewhere"]);
    const dir = await emptyDataDir();
    const theirs = commandLine(program, ["--pgdata=/elsewhere"]);
    await writeFile(
      join(dir, "initdb.1.json"),
      JSON.stringify({ pid, command: theirs, startedAt: await startTimeOf(pid) }),
    );
    // We expect our own folder's command line: the record is not for it.
    const ours = commandLine(program, ["--pgdata=/ours"]);
    expect(await reapRecords(dir, "initdb", ours, [["SIGTERM", 500]])).toEqual([]);
    expect(isAlive(pid)).toBe(true);
    // Its program still runs exactly as recorded: the record is kept, not cleaned away.
    expect(await readdir(dir)).toEqual(["initdb.1.json"]);
  });

  it("refuses a live pid whose start time differs (a reused pid); stops the real one", async () => {
    const { program, pid } = await run(["30"]);
    const command = commandLine(program, ["30"]);
    const reused = { pid, command, startedAt: "Thu Jan  1 00:00:00 1970" };
    expect(await isSameProcess(reused)).toBe(false);
    await terminateIdentified(reused, [["SIGTERM", 100]]);
    expect(isAlive(pid)).toBe(true);

    const real = { pid, command, startedAt: (await startTimeOf(pid)) ?? "" };
    expect(await isSameProcess(real)).toBe(true);
    await terminateIdentified(real, [["SIGTERM", 2_000]]);
    expect(isAlive(pid)).toBe(false);
  });

  it("a time-zone change makes the stored start time differ: fail-safe, no signal (R10)", async () => {
    const { program, pid } = await run([]);
    const startedAt = (await startTimeOf(pid)) ?? "";
    // What `ps` printed for the same instant in another zone is a different string.
    const elsewhere = await new Promise<string>((resolve) => {
      const ps = spawn("ps", ["-o", "lstart=", "-p", String(pid)], {
        env: { PATH: "/bin:/usr/bin", LC_ALL: "C", TZ: "Pacific/Kiritimati" },
      });
      let out = "";
      ps.stdout.on("data", (chunk: Buffer) => (out += chunk.toString()));
      ps.on("close", () => {
        resolve(out.trim());
      });
    });
    expect(elsewhere).not.toBe(startedAt);
    const stored = { pid, command: commandLine(program, []), startedAt: elsewhere };
    expect(await isSameProcess(stored)).toBe(false);
    await terminateIdentified(stored, [["SIGTERM", 100]]);
    expect(isAlive(pid)).toBe(true);
  });
});

describe("reapRecords goes through every record of a part (R12)", () => {
  it("stops each exact match, removes records whose program is gone, leaves other parts", async () => {
    const dir = await emptyDataDir();
    const a = await run(["--db-filename", "/d/temporal.db"]);
    const b = await run(["--db-filename", "/d/temporal.db"]);
    const command = commandLine(a.program, ["--db-filename", "/d/temporal.db"]);
    const record = async (file: string, pid: number, program: string) => {
      await writeFile(
        join(dir, file),
        JSON.stringify({
          pid,
          command: commandLine(program, ["--db-filename", "/d/temporal.db"]),
          startedAt: await startTimeOf(pid),
        }),
      );
    };
    await record("temporal.aaa.json", a.pid, a.program);
    await record("temporal.bbb.json", b.pid, b.program);
    // A record whose program is gone.
    await writeFile(
      join(dir, "temporal.ccc.json"),
      JSON.stringify({ pid: 999_999, command, startedAt: "Thu Jan  1 00:00:00 1970" }),
    );
    // Another part's record is not touched.
    await writeFile(join(dir, "initdb.ddd.json"), "{}");

    const stoppedA = await reapRecords(dir, "temporal", command, [["SIGTERM", 2_000]]);
    // a matches exactly; b runs a different program file (its own build), so it is kept alive.
    expect(stoppedA).toEqual([a.pid]);
    expect(isAlive(a.pid)).toBe(false);
    expect(isAlive(b.pid)).toBe(true);
    expect((await readdir(dir)).sort()).toEqual(["initdb.ddd.json", "temporal.bbb.json"]);
  });
});
