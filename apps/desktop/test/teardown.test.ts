import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, describe, expect, inject, it } from "vitest";

import { commandLine, commandOf, isAlive, startTimeOf } from "./processes.js";
import { buildWaiter, emptyDataDir } from "./helpers.js";
import {
  registerProcess,
  registeredIdentities,
  stopRegistered,
  unregisteredMentions,
} from "./teardown.js";

const spawned: number[] = [];
afterEach(() => {
  for (const pid of spawned.splice(0)) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // Already gone.
    }
  }
});

async function start(program: string, args: string[]): Promise<{ pid: number; command: string }> {
  const child = spawn(program, args, { stdio: "ignore" });
  const pid = child.pid ?? 0;
  spawned.push(pid);
  const command = commandLine(program, args);
  for (let tries = 0; tries < 100 && (await commandOf(pid)) !== command; tries++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return { pid, command };
}

/** Review finding R5: teardown selected by scanning and signalled processes it did not start. */
describe("test teardown stops only what the run registered (R5 regression)", () => {
  it("stops a registered process and a guard-recorded one, never an observer of the root", async () => {
    // A private root, so this test does not touch the run's real registry.
    const root = join(await emptyDataDir(), "root");
    await mkdir(join(root, "cp-1", "control-plane", "run"), { recursive: true });
    await mkdir(join(root, "cp-2", "node", "data", "run"), { recursive: true });
    const waiter = await buildWaiter(await emptyDataDir());

    const fixture = await start(waiter, [`${root}/cp-1`]);
    await registerProcess(root, { ...fixture, startedAt: (await startTimeOf(fixture.pid)) ?? "" });

    const recorded = await start(waiter, ["--pgdata", `${root}/cp-1/control-plane/postgres`]);
    await writeFile(
      join(root, "cp-1", "control-plane", "run", "postgres.json"),
      JSON.stringify({ ...recorded, startedAt: await startTimeOf(recorded.pid) }),
    );

    // DIW-975 node record shape (argv + Unix-ms start). Identity kill needs matching ps
    // lstart, so this one is only checked as discoverable; uninstall covers stopping it.
    const nodeRecorded = await start(waiter, ["--pgdata", `${root}/cp-2/node/data/postgres`]);
    await writeFile(
      join(root, "cp-2", "node", "data", "run", "postgres.1.json"),
      JSON.stringify({
        format: 1,
        service: "postgres",
        pid: nodeRecorded.pid,
        command: nodeRecorded.command.split(" "),
        startedAtUnixMs: Date.now(),
      }),
    );

    // An independent Node process that only reads a file under the root.
    const observer = await start(process.execPath, [
      "-e",
      "setInterval(() => {}, 1000)",
      `${root}/cp-1/logs/control-plane.log`,
    ]);

    expect((await registeredIdentities(root)).map((each) => each.pid).sort()).toEqual(
      [fixture.pid, recorded.pid, nodeRecorded.pid].sort(),
    );
    const stopped = await stopRegistered(root);
    expect(stopped.map((each) => each.pid).sort()).toEqual([fixture.pid, recorded.pid].sort());
    expect(isAlive(fixture.pid)).toBe(false);
    expect(isAlive(recorded.pid)).toBe(false);
    expect(isAlive(nodeRecorded.pid)).toBe(true);
    expect(isAlive(observer.pid)).toBe(true);
    process.kill(nodeRecorded.pid, "SIGKILL");
  });

  it("only reports processes that mention the root but were not registered", () => {
    const root = inject("testRoot");
    const lines = [
      { pid: 1, command: `/x/postgres -D ${root}/cp/control-plane/postgres` },
      { pid: 2, command: `/usr/bin/tail -f ${root}/cp/logs/control-plane.log` },
      { pid: 3, command: "/usr/bin/true" },
    ];
    expect(unregisteredMentions(lines, root, new Set([1])).map((each) => each.pid)).toEqual([2]);
  });
});
