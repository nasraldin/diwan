import { chmod, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, inject, it } from "vitest";

import { LocalNode } from "./local-node.js";

const onUnix = process.platform !== "win32";

describe.skipIf(!onUnix)("LocalNode", () => {
  it("installs when nothing is installed and does not stop the service when the app leaves", async () => {
    const dir = await mkdtemp(join(tmpdir(), "diwan-node-"));
    const log = join(dir, "calls.log");
    const binary = join(dir, "appnode");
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
    local: "/tmp/diwan-test.sock",
    listen: "127.0.0.1:4317",
    answers: true,
    data: process.env.APPNODE_ROOT ?? "",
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

  it("reports a missing program as binary_missing", async () => {
    const node = new LocalNode({
      binary: join(tmpdir(), "no-such-appnode"),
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
    const binary = join(dir, "appnode");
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
      local: "/tmp/diwan-late.sock",
      listen: "127.0.0.1:4318",
      answers: true,
      data: process.env.APPNODE_ROOT ?? "",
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
    desktopVersion: 1,
    rpId: "localhost",
    origins: ["https://localhost"],
    listen: "127.0.0.1:4317",
    local: "/tmp/existing.sock",
  };
  async function installed(status: string, result = JSON.stringify(healthy), exitCode = 0) {
    const dir = await mkdtemp(join(inject("testRoot"), "installed-"));
    const binary = join(dir, "appnode");
    const log = join(dir, "commands");
    await writeFile(
      binary,
      `#!/usr/bin/env node
const { appendFileSync } = require("node:fs");
const cmd = process.argv[2];
appendFileSync(process.env.LOG, cmd + "\\n");
process.stdout.write(cmd === "status" ? process.env.STATUS : process.env.RESULT);
if (cmd !== "status") process.exitCode = Number(process.env.EXIT_CODE);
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
        STATUS: status,
        RESULT: result,
        EXIT_CODE: String(exitCode),
      },
    });
    return { node, commands: () => readFile(log, "utf8") };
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

  it.each([
    { status: { ...healthy, answers: false, service: "stopped" }, command: "start" },
    { status: { ...healthy, desktopVersion: 0, listen: "" }, command: "configure-desktop" },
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
    "",
    "unavailable",
    "warning {bad response}",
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
