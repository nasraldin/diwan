import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CI_GUESTS, prepareScript, startScript, waitForLostRunner } from "./ci-runner.mjs";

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
