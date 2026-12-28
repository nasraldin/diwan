import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  CI_GUESTS,
  prepareScript,
  runRegisteredGuest,
  serveJob,
  startScript,
  waitForLostRunner,
} from "./ci-runner.mjs";
import { runCommand } from "./tart.mjs";

describe("CI runner guests", () => {
  it("records a SHA-256 and a GitHub release URL for every download (the values are the publishers')", () => {
    for (const guest of Object.values(CI_GUESTS)) {
      for (const pin of [...Object.values(guest.runner), ...Object.values(guest.git ?? {})]) {
        assert.match(pin.sha256, /^[0-9a-f]{64}$/);
        assert.match(
          pin.url,
          /^https:\/\/github\.com\/(actions\/runner|git-for-windows\/git)\/releases\/download\//,
        );
      }
    }
  });

  it("keeps the Linux desktop runner off jobs for the container runners", () => {
    for (const labels of Object.values(CI_GUESTS.linux.labels)) {
      assert.ok(labels.includes("linux-desktop"));
      assert.ok(!labels.some((label) => label.toLowerCase() === "linux"));
    }
    assert.deepEqual(CI_GUESTS.windows.labels.aarch64, ["self-hosted", "Windows", "ARM64"]);
  });

  it("checks each download before installing it", () => {
    const windows = prepareScript("windows", "aarch64");
    assert.ok(windows.includes(CI_GUESTS.windows.git.aarch64.sha256));
    assert.ok(windows.includes(CI_GUESTS.windows.runner.aarch64.sha256));
    // Fetch refuses a file whose hash differs, and each download goes through it with its pin.
    assert.match(
      windows,
      /\(Get-FileHash \$file -Algorithm SHA256\)\.Hash\.ToLower\(\) -ne \$sha\) \{ throw /,
    );
    const { git, runner } = CI_GUESTS.windows;
    const fetchGit = `Fetch "${git.aarch64.url}" "${git.aarch64.sha256}"`;
    const fetchRunner = `Fetch "${runner.aarch64.url}" "${runner.aarch64.sha256}"`;
    assert.ok(windows.indexOf(fetchGit) !== -1);
    assert.ok(windows.indexOf(fetchGit) < windows.indexOf("Start-Process $git"));
    assert.ok(windows.indexOf(fetchRunner) < windows.indexOf("Expand-Archive"));
    assert.ok(windows.includes("PathOption=CmdTools"));
    const linux = prepareScript("linux", "x86_64");
    assert.ok(linux.includes(`${CI_GUESTS.linux.runner.x86_64.sha256}  runner.tar.gz`));
    assert.ok(linux.indexOf("sha256sum -c") < linux.indexOf("tar -xzf"));
  });

  it("reads the runner config from stdin, never from its command line", () => {
    assert.match(startScript("windows"), /^\$jit = \[Console\]::In\.ReadLine\(\)/);
    assert.ok(startScript("windows").includes("run.cmd --jitconfig $jit"));
    assert.match(startScript("linux"), /^read -r jit\n/);
    assert.ok(startScript("linux").includes("WAYLAND_DISPLAY=wayland-0"));
  });

  it("installs the repository-pinned Go on each Linux runner image and makes it available to jobs", () => {
    const version = readFileSync(new URL("../../.go-version", import.meta.url), "utf8").trim();
    for (const [system, arch] of [
      ["aarch64", "arm64"],
      ["x86_64", "amd64"],
    ]) {
      const prepare = prepareScript("linux", system);
      assert.ok(prepare.includes(`file="go${version}.linux-${arch}.tar.gz"`));
      const checksum = /echo "[a-f0-9]{64} {2}\$file" \| sha256sum -c -/.exec(prepare);
      assert.ok(checksum && checksum.index < prepare.indexOf('tar -xzf "$file"'));
      assert.match(prepare, /"\$HOME\/\.e2e-go\/bin\/go" version/);
    }
    assert.match(
      startScript("linux"),
      /export PATH="\$HOME\/\.e2e-go\/bin:\$PATH"[\s\S]*exec \.\/run\.sh/,
    );
  });
});

describe("CI runner recovery", () => {
  it("releases a lost registration only after four consecutive observations and an idle guest check", async () => {
    const checks = [];
    const statuses = [true, true, new Error("GitHub unavailable"), true, true, true, true, true];
    await waitForLostRunner({
      unavailable: () => {
        checks.push("GitHub");
        const status = statuses.shift();
        return status instanceof Error ? Promise.reject(status) : Promise.resolve(status);
      },
      guestIdle: () => {
        checks.push("guest");
        return Promise.resolve(true);
      },
      intervalMs: 1,
      signal: AbortSignal.timeout(1000),
    });
    assert.deepEqual(checks, [...Array(7).fill("GitHub"), "guest", "GitHub"]);
  });

  it("keeps an active guest and waits again if GitHub reports a reconnect", async () => {
    const stages = [];
    const statuses = [...Array(5).fill(true), false, ...Array(5).fill(true)];
    const worker = [false, true, true];
    await waitForLostRunner({
      unavailable: () => {
        stages.push("GitHub");
        return Promise.resolve(statuses.shift());
      },
      guestIdle: () => {
        stages.push("guest");
        return Promise.resolve(worker.shift());
      },
      intervalMs: 1,
      signal: AbortSignal.timeout(1000),
    });
    assert.deepEqual(stages, [
      ...Array(4).fill("GitHub"),
      "guest",
      "GitHub",
      "guest",
      "GitHub",
      ...Array(4).fill("GitHub"),
      "guest",
      "GitHub",
    ]);
  });
});

describe("registered runner session", () => {
  it("passes the runner configuration to stdin and cancels the monitor when its process exits", async () => {
    let monitoredSignal;
    const done = await runRegisteredGuest({
      guest: "linux",
      vm: "fixture-vm",
      jit: "fixture-config",
      provider: {
        exec(vm, script, options) {
          assert.equal(vm, "fixture-vm");
          assert.equal(script, startScript("linux"));
          return runCommand(
            process.execPath,
            [
              "-e",
              'process.exitCode = require("node:fs").readFileSync(0, "utf8") === "fixture-config\\n" ? 0 : 2',
            ],
            options,
          );
        },
      },
      unavailable(signal) {
        monitoredSignal = signal;
        return Promise.resolve(false);
      },
      intervalMs: 1,
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(done.code, 0);
    assert.equal(monitoredSignal.aborted, true);
  });

  it("waits for the abandoned guest command to settle after confirming its guest is idle", async () => {
    let reading;
    let stopped = false;
    let inspections = 0;
    const ready = new Promise((resolve) => {
      reading = resolve;
    });
    const done = await runRegisteredGuest({
      guest: "linux",
      vm: "fixture-vm",
      jit: "fixture-config",
      provider: {
        async exec(vm, script, options) {
          assert.equal(vm, "fixture-vm");
          if (script !== startScript("linux")) {
            assert.match(script, /pgrep -x Runner.Worker/);
            inspections += 1;
            return { code: inspections === 1 ? 1 : 0 };
          }
          // Exercise cancellation against a subprocess that has really opened stdin and is idle.
          try {
            return await runCommand(
              process.execPath,
              [
                "-e",
                'require("node:fs").readFileSync(0); process.stdout.write("ready"); setInterval(() => {}, 1000)',
              ],
              { ...options, output: reading },
            );
          } finally {
            stopped = true;
          }
        },
      },
      async unavailable() {
        await ready;
        return true;
      },
      intervalMs: 1,
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(done, null);
    assert.equal(inspections, 2);
    assert.equal(stopped, true);
  });
});

describe("ephemeral CI job cleanup", () => {
  it("unregisters the runner and discards the partial clone when boot fails", async () => {
    const operations = [];
    let name;
    const repo = "example/diwan";
    const config = { repo, base: "fixture-base", prefix: "fixture-job-", labels: ["self-hosted"] };
    await serveJob(
      "linux",
      {
        async clone(base, vm) {
          assert.equal(base, config.base);
          assert.equal(vm, name);
          operations.push("clone");
        },
        async boot(vm) {
          assert.equal(vm, name);
          operations.push("boot");
          throw new Error("fixture boot failure");
        },
        async delete(vm) {
          assert.equal(vm, name);
          operations.push("delete");
        },
      },
      config,
      AbortSignal.timeout(5000),
      {
        register(repository, vm, labels) {
          assert.equal(repository, repo);
          assert.ok(vm.startsWith(config.prefix));
          assert.deepEqual(labels, config.labels);
          name = vm;
          operations.push("register");
          return { id: 15, jit: "fixture-config" };
        },
        unregister(repository, id) {
          assert.equal(repository, repo);
          assert.equal(id, 15);
          operations.push("unregister");
        },
      },
    );
    assert.deepEqual(operations, ["register", "clone", "boot", "delete", "unregister"]);
  });

  it("disposes a finished guest without deleting a registration that GitHub owns", async () => {
    const operations = [];
    const config = {
      repo: "example/diwan",
      base: "fixture-base",
      prefix: "fixture-job-",
      labels: ["self-hosted"],
    };
    await serveJob(
      "linux",
      {
        async clone() {
          operations.push("clone");
        },
        async boot() {
          operations.push("boot");
          return { child: { kill: () => operations.push("stop") } };
        },
        async waitReady() {
          operations.push("ready");
        },
        exec(_vm, script, options) {
          assert.equal(script, startScript("linux"));
          operations.push("run");
          return runCommand(
            process.execPath,
            ["-e", 'require("node:fs").readFileSync(0)'],
            options,
          );
        },
        async delete() {
          operations.push("delete");
        },
      },
      config,
      AbortSignal.timeout(5000),
      {
        register() {
          return { id: 15, jit: "fixture-config" };
        },
        unavailable() {
          return Promise.resolve(false);
        },
        unregister() {
          assert.fail("the completed registration belongs to GitHub");
        },
      },
    );
    assert.deepEqual(operations, ["clone", "boot", "ready", "run", "stop", "delete"]);
  });
});
