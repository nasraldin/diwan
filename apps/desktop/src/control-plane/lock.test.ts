import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { emptyDataDir } from "../../test/helpers.js";
import { acquireDataDirLock } from "./lock.js";

const LOCK_MODULE = fileURLToPath(new URL("../../dist/control-plane/lock.js", import.meta.url));

async function folder(): Promise<string> {
  const path = join(await emptyDataDir(), "control-plane");
  await mkdir(path);
  return path;
}

/** A separate Node process that takes the lock, says "held", and keeps it until killed. */
function holdInChild(path: string): Promise<ReturnType<typeof spawn>> {
  const child = spawn(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `const { acquireDataDirLock } = await import(${JSON.stringify(LOCK_MODULE)});
       await acquireDataDirLock(${JSON.stringify(path)});
       process.stdout.write("held\\n");
       setInterval(() => {}, 1000);`,
    ],
    // Losers exit with data_dir_locked on stderr; that is expected here.
    { stdio: ["ignore", "pipe", "ignore"] },
  );
  return new Promise((resolve, reject) => {
    child.stdout.once("data", () => {
      resolve(child);
    });
    child.once("exit", (exitCode) => {
      reject(new Error(`holder exited with ${String(exitCode)}`));
    });
  });
}

describe("acquireDataDirLock", () => {
  it("lets one holder in, refuses the next with data_dir_locked, and frees on release", async () => {
    const path = await folder();
    const lock = await acquireDataDirLock(path);
    await expect(acquireDataDirLock(path)).rejects.toMatchObject({ code: "data_dir_locked" });
    await lock.release();
    await lock.release();
    const again = await acquireDataDirLock(path);
    await again.release();
  });

  it("gives a folder to exactly one of many concurrent takers", async () => {
    const path = await folder();
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () => acquireDataDirLock(path)),
    );
    const winners = results.filter((result) => result.status === "fulfilled");
    expect(winners).toHaveLength(1);
    for (const winner of winners) await winner.value.release();
  });

  it("is held across processes, and freed by the kernel when the holder is killed -9", async () => {
    const path = await folder();
    const holder = await holdInChild(path);
    await expect(acquireDataDirLock(path)).rejects.toMatchObject({ code: "data_dir_locked" });
    const exited = new Promise((resolve) => holder.once("exit", resolve));
    holder.kill("SIGKILL");
    await exited;
    // No stale lock to judge: the folder is free at once.
    const lock = await acquireDataDirLock(path);
    await lock.release();
  });

  it("three processes contending: never two holders at once", async () => {
    const path = await folder();
    const contenders = await Promise.allSettled([
      holdInChild(path),
      holdInChild(path),
      holdInChild(path),
    ]);
    const holders = contenders.filter((each) => each.status === "fulfilled");
    expect(holders).toHaveLength(1);
    for (const each of holders) each.value.kill("SIGKILL");
  });
});
