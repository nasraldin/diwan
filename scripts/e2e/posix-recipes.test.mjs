import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { it } from "node:test";

import { recipe } from "./guests.mjs";

const version = readFileSync(new URL("../../.go-version", import.meta.url), "utf8").trim();
for (const [guest, system, archive, verify] of [
  ["macos", "aarch64", "darwin-arm64", "shasum -a 256 -c -"],
  ["linux", "aarch64", "linux-arm64", "sha256sum -c -"],
  ["linux", "x86_64", "linux-amd64", "sha256sum -c -"],
]) {
  it(`prepares and runs the pinned toolchain for ${archive}`, () => {
    const plan = recipe(guest, system);
    assert.ok(plan.warmCaches.includes(`go${version}.${archive}.tar.gz`));
    assert.ok(plan.warmCaches.includes(verify));
    assert.ok(plan.warmCaches.includes("go run ./_tools/preparetemporal && go mod download"));
    assert.ok(plan.runTests.includes(".e2e-go/bin"));
    assert.ok(plan.runTests.includes("run test:e2e"));
    if (process.platform !== "win32") {
      for (const script of [plan.warmCaches, plan.runTests]) {
        const check = spawnSync("bash", ["-n"], { input: script, encoding: "utf8" });
        assert.equal(check.status, 0, check.stderr);
      }
    }
  });
}
