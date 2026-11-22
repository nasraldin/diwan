// Tests for scripts/proto/check.mjs (DIW-953): stale generated files are found, and the
// breaking-change rules refuse a removed field and a renumbered tag. Needs Go (the pinned buf).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { GENERATED, staleFiles } from "./check.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function tree(files) {
  const dir = mkdtempSync(join(tmpdir(), "proto-tree-"));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  return dir;
}

describe("staleFiles", () => {
  const folder = GENERATED[0];
  it("is empty when every generated file is the same", () => {
    const a = tree({ [`${folder}/x.go`]: "same" });
    const b = tree({ [`${folder}/x.go`]: "same" });
    assert.deepEqual(staleFiles(a, b), []);
  });
  it("names a changed, a missing and an extra file", () => {
    const committed = tree({ [`${folder}/changed.go`]: "old", [`${folder}/extra.go`]: "x" });
    const fresh = tree({ [`${folder}/changed.go`]: "new", [`${folder}/missing.go`]: "y" });
    assert.deepEqual(staleFiles(committed, fresh).sort(), [
      `${folder}/changed.go`,
      `${folder}/extra.go`,
      `${folder}/missing.go`,
    ]);
  });
});

describe("the breaking-change check (buf breaking, proto/buf.yaml)", () => {
  let bin;
  let base;
  before(() => {
    bin = mkdtempSync(join(tmpdir(), "proto-buf-"));
    const built = spawnSync("go", ["build", "-o", bin + "/", "github.com/bufbuild/buf/cmd/buf"], {
      cwd: join(root, "scripts", "proto"),
      env: { ...process.env, GOTOOLCHAIN: "local", GOWORK: "off" },
      stdio: "inherit",
    });
    assert.equal(built.status, 0, "building buf");
    base = mkdtempSync(join(tmpdir(), "proto-base-"));
    cpSync(join(root, "proto"), base, { recursive: true });
  });
  after(() => {
    rmSync(bin, { recursive: true, force: true });
    rmSync(base, { recursive: true, force: true });
  });

  /** buf breaking on a copy of the schema with edit applied, against the schema as it is. */
  function breaking(edit) {
    const changed = mkdtempSync(join(tmpdir(), "proto-changed-"));
    try {
      cpSync(base, changed, { recursive: true });
      const file = join(changed, "app", "system", "v1", "system.proto");
      writeFileSync(file, edit(readFileSync(file, "utf8")));
      return spawnSync(join(bin, "buf"), ["breaking", changed, "--against", base], {
        encoding: "utf8",
      });
    } finally {
      rmSync(changed, { recursive: true, force: true });
    }
  }

  it("accepts the schema as it is", () => {
    assert.equal(breaking((s) => s).status, 0);
  });
  it("refuses a removed field", () => {
    const result = breaking((s) => s.replace(/\s*string version = 3 \[[^\]]*\];/s, ""));
    assert.notEqual(result.status, 0);
    assert.match(result.stdout + result.stderr, /version|3/);
  });
  it("refuses a renumbered tag", () => {
    const result = breaking((s) => s.replace("string version = 3", "string version = 4"));
    assert.notEqual(result.status, 0);
  });
});
