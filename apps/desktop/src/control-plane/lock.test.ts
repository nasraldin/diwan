import { spawn } from "node:child_process";
import { readFile, utimes, writeFile } from "node:fs/promises";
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

describe("acquireDataDirLock under contention", () => {
  it("gives a stale lock to exactly one of many concurrent takers", async () => {
    const path = join(await emptyDataDir(), "lock");
    await writeFile(path, JSON.stringify({ pid: 999_999, startedAt: "gone" }));
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () => acquireDataDirLock(path)),
    );
    const winners = results.filter((result) => result.status === "fulfilled");
    expect(winners).toHaveLength(1);
    for (const result of results) {
      if (result.status === "rejected") {
        expect(result.reason).toMatchObject({ code: "data_dir_locked" });
      }
    }
  });

  it("gives a free folder to exactly one of many concurrent takers", async () => {
    const path = join(await emptyDataDir(), "lock");
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () => acquireDataDirLock(path)),
    );
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  });

  it("treats a fresh unreadable lock as held, and an old one as stale", async () => {
    const path = join(await emptyDataDir(), "lock");
    await writeFile(path, "");
    await expect(acquireDataDirLock(path)).rejects.toMatchObject({ code: "data_dir_locked" });
    const old = new Date(Date.now() - 60_000);
    await utimes(path, old, old);
    const lock = await acquireDataDirLock(path);
    await lock.release();
  });
});
