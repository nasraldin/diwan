import { chmod, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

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
  process.stdout.write(JSON.stringify({
    service: "running",
    local: "",
    answers: false,
    problem: "the node did not answer within 5m0s",
    data: process.env.APPNODE_ROOT ?? "",
  }));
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
