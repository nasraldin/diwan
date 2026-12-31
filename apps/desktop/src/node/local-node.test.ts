import { chmod, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, inject, it, vi } from "vitest";

import { LocalNode } from "./local-node.js";
import * as windowsService from "./windows-service.js";

const onUnix = process.platform !== "win32";

describe.skipIf(!onUnix)("LocalNode", () => {
  it("installs when nothing is installed and does not stop the service when the app leaves", async () => {
    const dir = await mkdtemp(join(tmpdir(), "diwan-node-"));
    const log = join(dir, "calls.log");
    const binary = join(dir, "diwan");
    await writeFile(
      binary,
      `#!/usr/bin/env node
const { appendFileSync } = require("node:fs");
appendFileSync(process.env.LOG, process.argv.slice(2).join(" ") + "\\n");
const cmd = process.argv[2];
if (cmd === "status") {
  process.stdout.write(JSON.stringify({ service: "not_installed", answers: false, local: "", data: "" }));
  process.exit(0);
}
if (cmd === "install") {
  process.stdout.write(JSON.stringify({
    service: "running",
    desktopVersion: 2,
    local: "/tmp/diwan-test.sock",
    listen: "127.0.0.1:4317",
    answers: true,
    data: process.env.DIWAN_NODE_ROOT ?? "",
  }));
  process.exit(0);
}
process.exit(1);
`,
    );
    await chmod(binary, 0o755);
    const node = new LocalNode({
      binary,
      root: join(dir, "root"),
      rpId: "diwan.localhost",
      origins: ["https://app.diwan.localhost", "https://diwan.localhost"],
      env: { ...process.env, LOG: log },
    });
    expect(node.status().phase).toBe("stopped");
    await node.start();
    expect(node.status().phase).toBe("ready");
    expect(node.status().components.map((each) => each.name)).toEqual(["server"]);
    expect(node.serverUrl()).toBe("http://127.0.0.1:4317");
    expect(node.socketPath()).toBe("/tmp/diwan-test.sock");
    expect(node.setupCode()).toBeNull();
    await node.stop();
    const calls = await readFile(log, "utf8");
    expect(calls).toContain("install");
    expect(calls).toContain("--rp-id diwan.localhost");
    expect(calls).toContain("--origin https://app.diwan.localhost");
    expect(calls).not.toContain("\nstop");
    expect(calls.startsWith("stop")).toBe(false);
  });

  it("refuses the earlier beta before installing, configuring or starting a service", async () => {
    const dir = await mkdtemp(join(inject("testRoot"), "previous-beta-"));
    const log = join(dir, "calls.log");
    const binary = join(dir, "diwan");
    await writeFile(
      binary,
      `#!/usr/bin/env node
require("node:fs").appendFileSync(process.env.LOG, process.argv[2] + "\\n");
process.stdout.write(JSON.stringify({ service: "install_blocked", problem: "previous beta" }));
`,
      { mode: 0o755 },
    );
    const node = new LocalNode({
      binary,
      rpId: "diwan.localhost",
      origins: [],
      env: { ...process.env, LOG: log },
    });
    await node.start();
    expect(node.status().error?.code).toBe("install_blocked");
    expect((await node.retry()).error?.code).toBe("install_blocked");
    expect(await readFile(log, "utf8")).toBe("status\nstatus\n");
  });

  it("reports a missing program as binary_missing", async () => {
    const node = new LocalNode({
      binary: join(tmpdir(), "no-such-diwan"),
      rpId: "diwan.localhost",
      origins: [],
    });
    await node.start();
    expect(node.status().phase).toBe("failed");
    expect(node.status().error?.code).toBe("binary_missing");
  });

  it("keeps polling status when install exits before the unit answers", async () => {
    const dir = await mkdtemp(join(tmpdir(), "diwan-node-late-"));
    const log = join(dir, "calls.log");
    const count = join(dir, "status.count");
    const binary = join(dir, "diwan");
    // install returns without answers (Linux enable --now race); a later status answers.
    await writeFile(
      binary,
      `#!/usr/bin/env node
const { appendFileSync, readFileSync, writeFileSync } = require("node:fs");
appendFileSync(process.env.LOG, process.argv.slice(2).join(" ") + "\\n");
const cmd = process.argv[2];
if (cmd === "status") {
  let n = 0;
  try { n = Number(readFileSync(process.env.COUNT, "utf8")) || 0; } catch { /* first */ }
  n += 1;
  writeFileSync(process.env.COUNT, String(n));
  if (n === 1) {
    process.stdout.write(JSON.stringify({ service: "not_installed", answers: false, local: "", data: "" }));
  } else {
    process.stdout.write(JSON.stringify({
      service: "running",
      desktopVersion: 2,
      local: "/tmp/diwan-late.sock",
      listen: "127.0.0.1:4318",
      answers: true,
      data: process.env.DIWAN_NODE_ROOT ?? "",
    }));
  }
  process.exit(0);
}
if (cmd === "install") {
  // Zero-value Health: enable --now started the unit, then Install returned before waitHealthy.
  process.stdout.write(JSON.stringify({ service: "", answers: false, local: "", data: "" }));
  process.exit(1);
}
process.exit(1);
`,
    );
    await chmod(binary, 0o755);
    const node = new LocalNode({
      binary,
      root: join(dir, "root"),
      rpId: "diwan.localhost",
      origins: ["https://diwan.localhost"],
      env: { ...process.env, LOG: log, COUNT: count },
    });
    await node.start();
    expect(node.status().phase).toBe("ready");
    expect(node.socketPath()).toBe("/tmp/diwan-late.sock");
    const calls = await readFile(log, "utf8");
    expect(calls).toContain("install");
    expect(calls.split("\n").filter((line) => line.startsWith("status")).length).toBeGreaterThan(1);
  });
});

describe.skipIf(!onUnix)("reusing an installed node", () => {
  const healthy = {
    service: "running",
    answers: true,
    desktopVersion: 2,
    rpId: "localhost",
    origins: ["https://localhost"],
    listen: "127.0.0.1:4317",
    local: "/tmp/existing.sock",
  };
  async function installed(status: string, result = JSON.stringify(healthy), exitCode = 0) {
    const dir = await mkdtemp(join(inject("testRoot"), "installed-"));
    const binary = join(dir, "diwan");
    const log = join(dir, "commands");
    const statusFile = join(dir, "status.json");
    await writeFile(statusFile, status);
    await writeFile(
      binary,
      `#!/usr/bin/env node
const { appendFileSync, readFileSync, writeFileSync } = require("node:fs");
const cmd = process.argv[2];
appendFileSync(process.env.LOG, cmd + "\\n");
if (cmd === "status") {
  process.stdout.write(readFileSync(process.env.STATUS_FILE));
} else if (process.env.TEST_ELEVATED === "1") {
  process.exitCode = Number(process.env.EXIT_CODE);
  if (process.exitCode === 0) writeFileSync(process.env.STATUS_FILE, process.env.RESULT);
} else {
  process.stdout.write(process.env.RESULT);
  process.exitCode = Number(process.env.EXIT_CODE);
}
`,
      { mode: 0o755 },
    );
    const node = new LocalNode({
      binary,
      rpId: healthy.rpId,
      origins: healthy.origins,
      packaged: true,
      env: {
        ...process.env,
        LOG: log,
        STATUS_FILE: statusFile,
        RESULT: result,
        EXIT_CODE: String(exitCode),
      },
    });
    return { node, binary, commands: () => readFile(log, "utf8") };
  }

  it("shares concurrent starts, accepts status after a CLI warning, and unsubscribes listeners", async () => {
    const { node, commands } = await installed("startup warning\n" + JSON.stringify(healthy));
    const phases: string[] = [];
    const unsubscribe = node.subscribe((status) => phases.push(status.phase));
    expect(node.socketFetch()).toBeUndefined();
    await Promise.all([node.start(), node.start()]);
    expect(await commands()).toBe("status\n");
    expect(phases).toEqual(["starting", "ready"]);
    expect(node.socketFetch()).toBeTypeOf("function");
    unsubscribe();
    expect((await node.retry()).phase).toBe("ready");
    expect(phases).toEqual(["starting", "ready"]);
  });

  it.each([undefined, 0, 1, 3])(
    "refuses service configuration version %s without starting or rewriting it",
    async (desktopVersion) => {
      const { node, commands } = await installed(JSON.stringify({ ...healthy, desktopVersion }));
      await node.start();
      expect(await commands()).toBe("status\n");
      expect(node.status().error?.code).toBe("install_blocked");
      expect(node.socketPath()).toBeNull();
      expect(node.serverUrl()).toBeNull();
    },
  );

  it("rechecks the version before publishing a newly started endpoint", async () => {
    const { node, commands } = await installed(
      JSON.stringify({ ...healthy, service: "stopped", answers: false }),
      JSON.stringify({ ...healthy, desktopVersion: 1 }),
    );
    await node.start();
    expect(await commands()).toBe("status\nstart\n");
    expect(node.status().error?.code).toBe("install_blocked");
    expect(node.socketPath()).toBeNull();
  });

  it.each([
    { status: { ...healthy, answers: false, service: "stopped" }, command: "start" },
    { status: { ...healthy, origins: [] }, command: "configure-desktop" },
    { status: { ...healthy, origins: undefined }, command: "configure-desktop" },
    { status: { ...healthy, listen: "" }, command: "configure-desktop" },
  ])("uses $command for the installed service", async ({ status, command }) => {
    const { node, commands } = await installed(JSON.stringify(status));
    await node.start();
    expect(await commands()).toBe(`status\n${command}\n`);
    expect(node.socketPath()).toBe(healthy.local);
  });

  it("uses the socket when the configured node is healthy without a TCP listener", async () => {
    const socketOnly = JSON.stringify({ ...healthy, listen: "" });
    const { node } = await installed(socketOnly, socketOnly);
    await node.start();
    expect(node.status().phase).toBe("ready");
    expect(node.serverUrl()).toBe("http://127.0.0.1");
    expect(node.socketPath()).toBe(healthy.local);
  });

  it("reports incompatible desktop configuration without publishing an endpoint", async () => {
    const { node, commands } = await installed(
      JSON.stringify({ ...healthy, rpId: "other.localhost" }),
      JSON.stringify({ problem: "incompatible relying party" }),
      1,
    );
    await node.start();
    expect(await commands()).toBe("status\nconfigure-desktop\n");
    expect(node.status().error?.code).toBe("start_failed");
    expect(node.serverUrl()).toBeNull();
  });

  it("stops polling after two status checks confirm the install never registered", async () => {
    const missing = JSON.stringify({ service: "not_installed", answers: false });
    const { node, commands } = await installed(missing, missing, 1);
    await node.start();
    expect(await commands()).toBe("status\ninstall\nstatus\nstatus\n");
    expect(node.status().error?.code).toBe("start_timeout");
    expect(node.socketFetch()).toBeUndefined();
  });

  it.each([
    { service: "not_installed", operation: "install", exit: 1 },
    { service: "stopped", operation: "start", exit: 1 },
    { service: "stopped", operation: "start", exit: 0 },
  ])(
    "handles a Windows service $operation helper exiting $exit",
    async ({ service, operation, exit }) => {
      const status = JSON.stringify({ ...healthy, service, answers: false });
      const { node, binary, commands } = await installed(status, JSON.stringify(healthy), exit);
      // Substitute the elevation boundary. The helper updates service state; a separate status
      // process must observe it before the desktop publishes the endpoint.
      const helper = vi
        .spyOn(windowsService, "windowsServiceCommand")
        .mockImplementation((args) => ({
          binary,
          args,
          env: { TEST_ELEVATED: "1" },
        }));
      vi.stubGlobal("process", Object.create(process, { platform: { value: "win32" } }));
      try {
        await node.start();
        expect(helper.mock.calls[0]?.[0][0]).toBe(operation);
      } finally {
        vi.unstubAllGlobals();
        helper.mockRestore();
      }
      expect(await commands()).toBe(
        exit === 0 ? "status\nstart\nstatus\n" : `status\n${operation}\n`,
      );
      if (exit === 0) {
        expect(node.socketPath()).toBe(healthy.local);
      } else {
        expect(node.status().error?.code).toBe("start_failed");
        expect(node.socketPath()).toBeNull();
      }
    },
  );

  it("reports a setup failure when the Windows helper command cannot be prepared", async () => {
    const { node, commands } = await installed(
      JSON.stringify({ ...healthy, service: "not_installed" }),
    );
    vi.stubGlobal("process", Object.create(process, { platform: { value: "win32" } }));
    vi.stubEnv("SystemRoot", undefined);
    try {
      await node.start();
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
    expect(await commands()).toBe("status\n");
    expect(node.status().error?.code).toBe("start_failed");
    expect(node.socketPath()).toBeNull();
  });

  it("reports an installed program that the OS cannot execute and can retry after repair", async () => {
    const { node, binary } = await installed(JSON.stringify(healthy));
    await chmod(binary, 0o600);
    await node.start();
    expect(node.status().error?.code).toBe("start_failed");
    expect(node.socketPath()).toBeNull();
    await chmod(binary, 0o755);
    expect((await node.retry()).phase).toBe("ready");
  });

  it.each([undefined, ""])(
    "never publishes a ready status without a usable socket",
    async (local) => {
      const incomplete = JSON.stringify({ ...healthy, local });
      const { node, commands } = await installed(incomplete);
      const start = Date.now();
      // The service claims to answer, but the startup budget expires before it provides a socket.
      const time = vi
        .spyOn(Date, "now")
        .mockReturnValue(start + 360_001)
        .mockReturnValueOnce(start);
      try {
        await node.start();
      } finally {
        time.mockRestore();
      }
      expect(await commands()).toBe("status\n");
      expect(node.status().error?.code).toBe("start_timeout");
      expect(node.serverUrl()).toBeNull();
      expect(node.socketFetch()).toBeUndefined();
    },
  );

  it.each([
    "",
    "unavailable",
    '{"service":"","answers":false}',
    "warning {bad response}",
    "warning {",
    "[]",
    '{"answers":true,"local":42}',
    'warning {"problem":5}',
  ])("reports an unreadable status response", async (status) => {
    const { node, commands } = await installed(status);
    await node.start();
    expect(await commands()).toBe("status\n");
    expect(node.status().error?.code).toBe("start_failed");
  });
});
