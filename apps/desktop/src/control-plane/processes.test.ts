import { spawn } from "node:child_process";

import { describe, expect, it } from "vitest";

import {
  commandMatches,
  isAlive,
  isSameProcess,
  startTimeOf,
  terminateIdentified,
} from "./processes.js";

describe("commandMatches", () => {
  const postgres = "/app/vendor/postgres";
  it.each([
    [`${postgres} -D /data/control-plane/postgres -p 5432`, true],
    [`${postgres} -D /data/control-plane/postgres`, true],
    // Path boundary: another folder that only starts with the same text.
    [`${postgres} -D /data/control-plane/postgres-other -p 5432`, false],
    [`${postgres} -D /data-outside/control-plane/postgres -p 5432`, false],
    // Another program that only mentions the path.
    [`/usr/bin/tail -f /data/control-plane/postgres -D /data/control-plane/postgres`, false],
    [`${postgres}-fake -D /data/control-plane/postgres`, false],
  ])("%s → %s", (command, expected) => {
    expect(commandMatches(command, postgres, "-D /data/control-plane/postgres")).toBe(expected);
  });

  it("accepts a script run through its interpreter", () => {
    expect(commandMatches("/bin/sh /x/initdb.sh --pgdata=/d", "/x/initdb.sh", "--pgdata=/d")).toBe(
      true,
    );
  });
});

describe("isSameProcess / terminateIdentified", () => {
  it("refuses a live pid whose start time differs (a reused pid), and never signals it", async () => {
    const child = spawn("/bin/sleep", ["30"]);
    const pid = child.pid ?? 0;
    try {
      const identity = {
        pid,
        program: "/bin/sleep",
        marker: "30",
        startedAt: "Thu Jan  1 00:00:00 1970",
      };
      expect(await isSameProcess(identity)).toBe(false);
      await terminateIdentified(identity, [["SIGTERM", 100]]);
      expect(isAlive(pid)).toBe(true);

      const real = { ...identity, startedAt: await startTimeOf(pid) };
      expect(await isSameProcess(real)).toBe(true);
      await terminateIdentified(real, [["SIGTERM", 2_000]]);
      expect(isAlive(pid)).toBe(false);
    } finally {
      child.kill("SIGKILL");
    }
  });
});
