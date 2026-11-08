import { spawn } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { emptyDataDir } from "../../test/helpers.js";
import { acquireDataDirLock } from "./lock.js";
import { startTimeOf } from "./processes.js";

describe("acquireDataDirLock", () => {
  it("lets one holder in and refuses the next with data_dir_locked", async () => {
    const path = join(await emptyDataDir(), "lock");
    const lock = await acquireDataDirLock(path);
    await expect(acquireDataDirLock(path)).rejects.toMatchObject({ code: "data_dir_locked" });
    await lock.release();
    const again = await acquireDataDirLock(path);
    await again.release();
  });

  it("takes over a lock whose process is gone", async () => {
    const path = join(await emptyDataDir(), "lock");
    const child = spawn("/usr/bin/true");
    const pid = child.pid ?? 0;
    await new Promise((resolve) => child.once("exit", resolve));
    await writeFile(path, JSON.stringify({ pid, startedAt: "Mon Jan  1 00:00:00 2026" }));
    const lock = await acquireDataDirLock(path);
    expect(JSON.parse(await readFile(path, "utf8"))).toMatchObject({ pid: process.pid });
    await lock.release();
  });

  it("takes over a lock whose pid now belongs to another process", async () => {
    const path = join(await emptyDataDir(), "lock");
    // A live pid, but with a different start time than recorded: reused, not the holder.
    await writeFile(
      path,
      JSON.stringify({ pid: process.ppid, startedAt: "Thu Jan  1 00:00:00 1970" }),
    );
    const lock = await acquireDataDirLock(path);
    await lock.release();
  });

  it("respects a live holder that matches its start time", async () => {
    const path = join(await emptyDataDir(), "lock");
    const startedAt = (await startTimeOf(process.ppid)) ?? "";
    await writeFile(path, JSON.stringify({ pid: process.ppid, startedAt }));
    await expect(acquireDataDirLock(path)).rejects.toMatchObject({ code: "data_dir_locked" });
  });

  it("does not remove a lock that someone else took over", async () => {
    const path = join(await emptyDataDir(), "lock");
    const lock = await acquireDataDirLock(path);
    await writeFile(path, JSON.stringify({ pid: 1, startedAt: "other" }));
    await lock.release();
    expect(JSON.parse(await readFile(path, "utf8"))).toMatchObject({ pid: 1 });
  });
});
