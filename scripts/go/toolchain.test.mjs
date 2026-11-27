import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { it } from "node:test";

import { goExecutable } from "./toolchain.mjs";

it("finds an executable Go file after missing and non-file PATH entries", (t) => {
  const previous = process.env.PATH;
  t.after(() => {
    if (previous === undefined) delete process.env.PATH;
    else process.env.PATH = previous;
  });
  const root = mkdtempSync(join(tmpdir(), "go-toolchain-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const name = process.platform === "win32" ? "go.exe" : "go";
  mkdirSync(join(root, "directory", name), { recursive: true });
  process.env.PATH = ["relative", join(root, "missing"), join(root, "directory")].join(delimiter);
  assert.throws(goExecutable, /Go must be installed/);
  mkdirSync(join(root, "bin"));
  const file = join(root, "bin", name);
  writeFileSync(file, "", { mode: 0o700 });
  process.env.PATH += delimiter + join(root, "bin");
  assert.equal(goExecutable(), realpathSync(file));
});

it("reports a missing PATH and skips a checkout-local tool", (t) => {
  const previous = process.env.PATH;
  t.after(() => {
    if (previous === undefined) delete process.env.PATH;
    else process.env.PATH = previous;
  });
  delete process.env.PATH;
  assert.throws(goExecutable, /Go must be installed/);
  const inside = mkdtempSync(join(import.meta.dirname, "tool-fixture-"));
  t.after(() => rmSync(inside, { recursive: true, force: true }));
  const name = process.platform === "win32" ? "go.exe" : "go";
  writeFileSync(join(inside, name), "", { mode: 0o700 });
  process.env.PATH = inside;
  assert.throws(goExecutable, /outside the checkout/);
});
