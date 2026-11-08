import { closeSync, openSync, writeSync } from "node:fs";
import { readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { emptyDataDir } from "../../test/helpers.js";
import { RotatingLog } from "./rotating-log.js";

describe("RotatingLog", () => {
  it("rotates at the size limit and keeps only the newest files", async () => {
    const dir = await emptyDataDir();
    const log = new RotatingLog(join(dir, "app.log"), { maxBytes: 100, keep: 2 });
    for (let line = 0; line < 20; line += 1)
      log.write(`${String(line).padStart(2, "0")} ${"x".repeat(40)}\n`);
    log.close();
    expect((await readdir(dir)).sort()).toEqual(["app.log", "app.log.1", "app.log.2"]);
    for (const name of await readdir(dir)) {
      expect((await readFile(join(dir, name))).length).toBeLessThanOrEqual(100);
    }
    expect(await readFile(join(dir, "app.log"), "utf8")).toContain("19 ");
    expect(await readFile(join(dir, "app.log.2"), "utf8")).toContain("14 ");
  });

  it("appends to an existing file and counts its size", async () => {
    const dir = await emptyDataDir();
    const path = join(dir, "app.log");
    const first = new RotatingLog(path, { maxBytes: 30 });
    first.write("a".repeat(25));
    first.close();
    const second = new RotatingLog(path, { maxBytes: 30 });
    second.write("b".repeat(10));
    second.close();
    expect(await readFile(`${path}.1`, "utf8")).toBe("a".repeat(25));
    expect(await readFile(path, "utf8")).toBe("b".repeat(10));
  });

  it("ignores writes after close", async () => {
    const dir = await emptyDataDir();
    const log = new RotatingLog(join(dir, "app.log"));
    log.close();
    expect(log.write("late")).toBe(false);
  });
});

describe("RotatingLog when writing fails", () => {
  it("drops the line instead of throwing (a full disk must not crash the app)", async () => {
    const dir = await emptyDataDir();
    const path = join(dir, "app.log");
    const log = new RotatingLog(path, { maxBytes: 10 });
    log.write("0123456789");
    // Rotation needs to rename into a folder that is gone now.
    await rm(dir, { recursive: true, force: true });
    expect(() => log.write("more than ten bytes")).not.toThrow();
    expect(log.write("more than ten bytes")).toBe(false);
  });
});

describe("RotatingLog after a failed rotation (R3 regression)", () => {
  it("closes without throwing EBADF", async () => {
    const dir = await emptyDataDir();
    const log = new RotatingLog(join(dir, "app.log"), { maxBytes: 10 });
    log.write("0123456789");
    await rm(dir, { recursive: true, force: true });
    log.write("this write makes it rotate, and the rotation fails");
    expect(() => {
      log.close();
    }).not.toThrow();
    expect(() => {
      log.close();
    }).not.toThrow();
  });

  it("never closes a descriptor the process has reused for another file", async () => {
    const dir = await emptyDataDir();
    const log = new RotatingLog(join(dir, "app.log"), { maxBytes: 10 });
    log.write("0123456789");
    await rm(dir, { recursive: true, force: true });
    log.write("this write makes it rotate, and the rotation fails");
    // The freed descriptor number goes to the next open file.
    const other = await emptyDataDir();
    const fd = openSync(join(other, "other.txt"), "w");
    try {
      log.close();
      expect(() => writeSync(fd, "still mine")).not.toThrow();
    } finally {
      closeSync(fd);
    }
  });
});
