import { tmpdir } from "node:os";

import { describe, expect, it, vi } from "vitest";

import {
  AgentProcess,
  OUTPUT_BUFFER_MAX_BYTES,
  OUTPUT_LINE_MAX_CHARS,
  type OutputLine,
  ProcessGroupError,
} from "./process.js";

const env = { PATH: process.env["PATH"] ?? "" };
const node = process.execPath;

const start = (script: string) => AgentProcess.start(node, ["-e", script], { cwd: tmpdir(), env });

async function collect(agent: AgentProcess): Promise<OutputLine[]> {
  const lines: OutputLine[] = [];
  for await (const line of agent.output()) lines.push(line);
  return lines;
}

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

async function waitFor(predicate: () => boolean, ms = 5_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe("AgentProcess", () => {
  it("a write to an agent that already exited rejects, with no unhandled stream error", async () => {
    const agent = await start("process.exit(0)");
    await agent.exited;
    const big = "x".repeat(4 * 1024 * 1024);
    await expect(
      (async () => {
        await agent.write(big);
        await agent.write(big);
      })(),
    ).rejects.toThrow();
  });

  it("streams stdout and stderr line by line and reports the exit code", async () => {
    const agent = await start(
      "console.log('one'); console.error('warn'); process.stdout.write('two\\nthree'); process.exitCode = 3;",
    );
    const lines = await collect(agent);
    expect(lines.filter((l) => l.stream === "stdout").map((l) => l.line)).toEqual([
      "one",
      "two",
      "three",
    ]);
    expect(lines.filter((l) => l.stream === "stderr").map((l) => l.line)).toEqual(["warn"]);
    expect(await agent.exited).toEqual({ code: 3, signal: null });
  });

  it("reads standard input", async () => {
    const agent = await start(
      "process.stdin.on('data', (d) => { console.log('got ' + d.toString().trim()); process.exit(0); });",
    );
    await agent.write("answer\n");
    expect((await collect(agent)).map((l) => l.line)).toEqual(["got answer"]);
  });

  it("cancels an idle output read without stopping the child or taking its next line", async () => {
    const agent = await start("process.stdin.once('data', () => console.log('received'));");
    const lines = agent.output();
    const pending = lines.next();
    const closed = lines.return(undefined);
    try {
      const result = await Promise.race([
        closed,
        new Promise<"timeout">((resolve) => {
          setTimeout(() => {
            resolve("timeout");
          }, 300);
        }),
      ]);
      expect(result).toEqual({ done: true, value: undefined });
      expect(await pending).toEqual({ done: true, value: undefined });

      await agent.write("continue\n");
      agent.endInput();
      expect(await collect(agent)).toEqual([{ stream: "stdout", line: "received" }]);
      expect(await agent.exited).toMatchObject({ code: 0 });
    } finally {
      await agent.terminate(50);
      await closed;
    }
  });

  it("refuses to start a missing executable", async () => {
    await expect(
      AgentProcess.start("/nonexistent/agent-cli", [], { cwd: tmpdir(), env }),
    ).rejects.toMatchObject({ code: "ENOENT" });
  });

  it.skipIf(process.platform === "win32")(
    "terminate ends the whole process group, children included",
    async () => {
      // The CLI starts a child that would outlive it, like a test runner it launched.
      const agent = await start(
        "const c = require('node:child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' }); console.log(c.pid); setInterval(() => {}, 1000);",
      );
      const lines = agent.output();
      const first = await lines.next();
      if (first.done) throw new Error("The agent exited before reporting its child process");
      const childPid = Number(first.value.line);
      expect(alive(childPid)).toBe(true);
      const status = await agent.terminate(2_000);
      expect(status.signal).toBe("SIGTERM");
      await waitFor(() => !alive(childPid));
    },
  );

  it.skipIf(process.platform === "win32")(
    "kills a process that ignores SIGTERM once the grace period is over",
    async () => {
      const agent = await start(
        "process.on('SIGTERM', () => {}); console.log('ready'); setInterval(() => {}, 1000);",
      );
      await agent.output().next();
      const started = Date.now();
      const status = await agent.terminate(300);
      expect(status.signal).toBe("SIGKILL");
      expect(Date.now() - started).toBeGreaterThanOrEqual(250);
    },
  );

  it.skipIf(process.platform === "win32")("interrupt sends SIGINT", async () => {
    const agent = await start(
      "process.on('SIGINT', () => { console.log('interrupted'); process.exit(130); }); console.log('ready'); setInterval(() => {}, 1000);",
    );
    const lines = agent.output();
    await lines.next();
    agent.interrupt();
    expect((await lines.next()).value).toEqual({ stream: "stdout", line: "interrupted" });
    expect((await agent.exited).code).toBe(130);
  });

  it.skipIf(process.platform === "win32")(
    "terminate twice at once (a stop racing the abort signal) is safe",
    async () => {
      const agent = await start("console.log('ready'); setInterval(() => {}, 1000);");
      await agent.output().next();
      const [first, second] = await Promise.all([agent.terminate(500), agent.terminate(500)]);
      expect(first.signal).toBe("SIGTERM");
      expect(second).toEqual(first);
      // And once more after it has gone.
      expect(await agent.terminate()).toEqual(first);
    },
  );

  it("terminate after exit just returns the status", async () => {
    const agent = await start("process.exit(0)");
    await collect(agent);
    expect(await agent.terminate()).toEqual({ code: 0, signal: null });
  });

  it.skipIf(process.platform === "win32")(
    "terminate kills a grandchild left in the group after the leader already exited (R9)",
    async () => {
      // The leader starts a child with its stdio detached from ours, prints its pid and exits.
      const agent = await start(
        "const c = require('node:child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' }); c.unref(); console.log(c.pid);",
      );
      const lines = await collect(agent);
      const grandchild = Number(lines[0]?.line);
      await agent.exited;
      expect(alive(grandchild)).toBe(true);
      await agent.terminate(500);
      await waitFor(() => !alive(grandchild));
    },
  );

  it("bounds what it buffers while nobody reads, and loses nothing (R8)", async () => {
    // About 20 MB of output; the reader takes nothing for a while.
    const agent = await start(
      "const line = 'x'.repeat(1000); for (let i = 0; i < 20000; i += 1) process.stdout.write(i + ' ' + line + '\\n');",
    );
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(agent.bufferedBytes).toBeLessThanOrEqual(OUTPUT_BUFFER_MAX_BYTES + 64 * 1024);
    let count = 0;
    for await (const line of agent.output()) {
      if (line.stream === "stdout") count += 1;
      expect(agent.bufferedBytes).toBeLessThanOrEqual(OUTPUT_BUFFER_MAX_BYTES + 64 * 1024);
    }
    expect(count).toBe(20000);
  });

  it.skipIf(process.platform === "win32")(
    "never signals a group again once it is gone, however late terminate is called",
    async () => {
      const agent = await start("process.exit(0)");
      await collect(agent);
      await agent.terminate(100);
      const kill = vi.spyOn(process, "kill");
      try {
        await agent.terminate(100);
        await new Promise((resolve) => setTimeout(resolve, 150));
        await agent.terminate(100);
        agent.interrupt();
        // Only liveness probes (signal 0) at most, never a real signal to a reusable PGID.
        const signals = kill.mock.calls.filter(
          ([, signal]) => signal !== 0 && signal !== undefined,
        );
        expect(signals).toEqual([]);
        expect(kill.mock.calls).toHaveLength(0);
      } finally {
        kill.mockRestore();
      }
    },
  );

  it.skipIf(process.platform === "win32")(
    "drains output that was paused when the process ended, without failing",
    async () => {
      const agent = await start(
        // stderr closes first, so one reader is already closed when output pauses and resumes.
        "require('node:fs').closeSync(2); process.on('SIGINT', () => process.exit(0)); const line = 'x'.repeat(1000); setInterval(() => { for (let i = 0; i < 2000; i += 1) process.stdout.write(line + '\\n'); }, 5);",
      );
      await waitFor(() => agent.bufferedBytes > OUTPUT_BUFFER_MAX_BYTES);
      agent.interrupt();
      let count = 0;
      for await (const line of agent.output()) if (line.stream === "stdout") count += 1;
      expect(count).toBeGreaterThan(0);
      expect((await agent.exited).code).toBe(0);
      // An adapter that ends with terminate() (as the runner's do) must not fail here either.
      await expect(agent.terminate(100)).resolves.toMatchObject({ code: 0 });
    },
  );

  it.skipIf(process.platform === "win32")(
    "EPERM from the group while the leader lives: the leader still gets SIGKILL, and terminate fails",
    async () => {
      const agent = await start(
        "process.on('SIGTERM', () => {}); console.log('ready'); setInterval(() => {}, 1000)",
      );
      await agent.output().next();
      const real = process.kill.bind(process);
      // A member the runner may not signal (another uid, a sandbox denial).
      const kill = vi.spyOn(process, "kill").mockImplementation((pid, signal) => {
        if (pid === -agent.pid) {
          throw Object.assign(new Error("kill EPERM"), { code: "EPERM" });
        }
        return real(pid, signal);
      });
      try {
        await expect(agent.terminate(100)).rejects.toBeInstanceOf(ProcessGroupError);
        // The leader itself was killed regardless.
        expect((await agent.exited).signal).toBe("SIGKILL");
      } finally {
        kill.mockRestore();
      }
    },
  );

  it.skipIf(process.platform === "win32")(
    "PG2: EPERM first seen after the leader's exit cannot confirm the group is gone: fails closed",
    async () => {
      const agent = await start("process.exit(0)");
      await collect(agent);
      const real = process.kill.bind(process);
      const kill = vi.spyOn(process, "kill").mockImplementation((pid, signal) => {
        if (pid === -agent.pid) {
          throw Object.assign(new Error("kill EPERM"), { code: "EPERM" });
        }
        return real(pid, signal);
      });
      try {
        await expect(agent.terminate(50)).rejects.toBeInstanceOf(ProcessGroupError);
      } finally {
        kill.mockRestore();
      }
    },
  );

  it.skipIf(process.platform === "win32")(
    "once refused, a later EPERM after the leader exits never turns into success",
    async () => {
      const agent = await start(
        "process.on('SIGTERM', () => {}); console.log('ready'); setInterval(() => {}, 1000)",
      );
      await agent.output().next();
      const real = process.kill.bind(process);
      // Every group signal and probe is refused, before and after the leader is gone.
      const kill = vi.spyOn(process, "kill").mockImplementation((pid, signal) => {
        if (pid === -agent.pid) {
          throw Object.assign(new Error("kill EPERM"), { code: "EPERM" });
        }
        return real(pid, signal);
      });
      try {
        await expect(agent.terminate(100)).rejects.toBeInstanceOf(ProcessGroupError);
        // Later calls (the leader long reaped, probes still refused) must not report success.
        await expect(agent.terminate(50)).rejects.toBeInstanceOf(ProcessGroupError);
      } finally {
        kill.mockRestore();
      }
    },
  );

  it.skipIf(process.platform === "win32")(
    "confirms the group is gone when it exits between a successful probe and a kill",
    async () => {
      const agent = await start("process.exit(0)");
      await collect(agent);
      const real = process.kill.bind(process);
      let probes = 0;
      const kill = vi.spyOn(process, "kill").mockImplementation((pid, signal) => {
        if (pid !== -agent.pid) return real(pid, signal);
        if (signal === 0) {
          probes++;
          if (probes > 2) return true;
          throw Object.assign(new Error("kill EPERM"), { code: "EPERM" });
        }
        throw Object.assign(new Error("kill ESRCH"), { code: "ESRCH" });
      });
      try {
        await expect(agent.terminate(50)).resolves.toMatchObject({ code: 0 });
        expect(kill).toHaveBeenCalledWith(-agent.pid, "SIGKILL");
      } finally {
        kill.mockRestore();
      }
    },
  );

  it("R8: a line with no newline is split at the line limit and never buffers past the cap", async () => {
    // 8 MiB with no newline at all, then a short line.
    const agent = await start(
      "process.stdout.write('z'.repeat(8 * 1024 * 1024)); process.stdout.write('\\nend\\n');",
    );
    await waitFor(() => agent.bufferedBytes > 0);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(agent.bufferedBytes).toBeLessThanOrEqual(
      OUTPUT_BUFFER_MAX_BYTES + OUTPUT_LINE_MAX_CHARS,
    );
    let total = 0;
    let longest = 0;
    let last = "";
    let cuts = 0;
    for await (const line of agent.output()) {
      if (line.cut === true) cuts += 1;
      expect(agent.bufferedBytes).toBeLessThanOrEqual(
        OUTPUT_BUFFER_MAX_BYTES + OUTPUT_LINE_MAX_CHARS,
      );
      total += line.line.length;
      longest = Math.max(longest, line.line.length);
      last = line.line;
    }
    expect(longest).toBeLessThanOrEqual(OUTPUT_LINE_MAX_CHARS);
    expect(total).toBe(8 * 1024 * 1024 + "end".length);
    expect(last).toBe("end");
    expect(cuts).toBe(8);
  });

  it("R8: unfinished lines on both streams never stall the reader", async () => {
    // 650,000 characters with no newline on each stream: together over the cap, each under the
    // line limit.
    const agent = await start(
      "const x = 'x'.repeat(650000); process.stdout.write(x); process.stderr.write(x);",
    );
    let total = 0;
    for await (const line of agent.output()) {
      total += line.line.length;
      expect(agent.bufferedBytes).toBeLessThanOrEqual(
        OUTPUT_BUFFER_MAX_BYTES + OUTPUT_LINE_MAX_CHARS,
      );
    }
    expect(total).toBe(1_300_000);
  });

  it("R8: no piece is longer than the line limit, even when its newline comes late", async () => {
    // Just under the limit, then (in a later write) 20 more characters and the newline.
    const agent = await start(
      `process.stdout.write('a'.repeat(${String(1024 * 1024 - 10)})); setTimeout(() => process.stdout.write('b'.repeat(20) + '\\n'), 100);`,
    );
    const pieces: { length: number; cut: boolean }[] = [];
    for await (const line of agent.output()) {
      pieces.push({ length: line.line.length, cut: line.cut === true });
    }
    expect(Math.max(...pieces.map((piece) => piece.length))).toBeLessThanOrEqual(
      OUTPUT_LINE_MAX_CHARS,
    );
    expect(pieces.reduce((sum, piece) => sum + piece.length, 0)).toBe(1024 * 1024 + 10);
    expect(pieces.every((piece) => piece.cut)).toBe(true);
  });

  it("R8: a reader that drained everything queued still gets the rest while output is paused", async () => {
    // Short lines first (queued), then 900,000 characters without a newline: the cap is crossed
    // with pieces queued, so nothing is cut yet. The process stays alive and writes nothing more.
    const agent = await start(
      "for (let i = 0; i < 3000; i += 1) process.stdout.write('l'.repeat(99) + '\\n'); process.stdout.write('p'.repeat(900000)); process.stdin.once('data', () => { process.stdout.write('\\n'); process.stdin.destroy(); });",
    );
    // Nobody reads until the cap is crossed: the queue holds the lines, the unfinished line the rest.
    await waitFor(() => agent.bufferedBytes > OUTPUT_BUFFER_MAX_BYTES);
    let total = 0;
    const lines = agent.output();
    // Beyond the queued lines, the part of the unfinished line that holds the cap must arrive
    // while the process is still alive and writing nothing (it was stuck here before).
    while (total < 3000 * 99 + 500_000) {
      const next = await lines.next();
      if (next.done === true) break;
      total += next.value.line.length;
    }
    expect(total).toBeGreaterThanOrEqual(3000 * 99 + 500_000);
    // Once the line ends (the process finishes it and exits), the rest arrives.
    await agent.write("done\n");
    for (;;) {
      const next = await lines.next();
      if (next.done === true) break;
      total += next.value.line.length;
    }
    expect(total).toBe(3000 * 99 + 900_000);
  });
});
