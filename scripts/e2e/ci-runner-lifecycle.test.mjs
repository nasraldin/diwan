import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";

import { CI_GUESTS } from "./ci-runner.mjs";

test(
  "the runner removes a stale registration and cleans up an interrupted job",
  {
    skip: process.platform === "win32",
    timeout: 10_000,
  },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "diwan-runner-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const bin = join(dir, "bin");
    const fw = join(dir, "share", "qemu");
    const base = join(dir, "images", CI_GUESTS.linux.base);
    const runs = join(dir, "runs");
    for (const directory of [bin, fw, base, join(runs, CI_GUESTS.linux.prefix + "stale")]) {
      mkdirSync(directory, { recursive: true });
    }
    for (const name of [
      "edk2-aarch64-code.fd",
      "edk2-arm-vars.fd",
      "edk2-x86_64-code.fd",
      "edk2-i386-vars.fd",
    ]) {
      writeFileSync(join(fw, name), "");
    }
    for (const name of ["ready", "vars.fd", "disk.qcow2"]) writeFileSync(join(base, name), "");

    const fixture = (name, program) =>
      writeFileSync(join(bin, name), "#!/bin/sh\n" + program, { mode: 0o700 });
    fixture(
      "gh",
      String.raw`case "$3" in
  POST)
    id=7
    if [ -f "$E2E_HOME/registered" ]; then id=8; fi
    printf '%s\n' "$id" > "$E2E_HOME/registered"
    printf '{"runner":{"id":%s},"encoded_jit_config":"test-config"}\n' "$id"
    ;;
  DELETE) printf '%s\n' "$4" >> "$E2E_HOME/unregistered" ;;
  *) printf '6 ci-linux-job-stale\n' ;;
esac
`,
    );
    fixture("qemu-img", 'for arg do target=$arg; done\n: > "$target"\n');
    fixture("qemu-system-aarch64", "exec /bin/sleep 10\n");
    fixture(
      "ssh",
      String.raw`for arg do command=$arg; done
if [ "$command" = "exit 0" ]; then exit 0; fi
read -r jit
test "$jit" = "test-config" || exit 1
printf '%s\n' "received config" > "$E2E_HOME/ran"
`,
    );

    // The fixture executables exercise the QEMU provider's process and disk lifecycle.
    // Choose their configured host explicitly so the test needs neither HVF nor /dev/kvm.
    const importFrom = (path) => JSON.stringify(new URL(path, import.meta.url).href);
    const program = `
import { serve } from ${importFrom("./ci-runner.mjs")};
import { qemuProvider } from ${importFrom("./qemu.mjs")};
import { USER } from ${importFrom("./ubuntu.mjs")};
const provider = qemuProvider({ host: { platform: "darwin", arch: "arm64" }, user: USER });
await serve("linux", provider);
`;
    const child = spawn(process.execPath, ["--input-type=module", "--eval", program], {
      env: {
        ...process.env,
        PATH: [bin, "/usr/bin", "/bin"].join(delimiter),
        E2E_HOME: dir,
        RUNNER_REPO: "fixture/test",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const exit = once(child, "close");
    t.after(() => child.kill("SIGKILL"));
    let interrupted = false;
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      stdout += chunk;
      if (!interrupted && stdout.includes("(runner 8)")) {
        interrupted = true;
        child.kill("SIGTERM");
      }
    });
    child.stderr.setEncoding("utf8").on("data", (chunk) => {
      stderr += chunk;
    });

    assert.deepEqual(await exit, [0, null], stdout + stderr);
    assert.match(stdout, /finished its job/);
    assert.equal(readFileSync(join(dir, "ran"), "utf8"), "received config\n");
    assert.deepEqual(readFileSync(join(dir, "unregistered"), "utf8").trim().split("\n"), [
      "repos/fixture/test/actions/runners/6",
      "repos/fixture/test/actions/runners/8",
    ]);
    assert.deepEqual(readdirSync(runs), []);
  },
);
