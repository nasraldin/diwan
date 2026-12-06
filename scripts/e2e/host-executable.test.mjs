import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";

import { findHostExecutable } from "./host-executable.mjs";

test("uses an absolute executable outside the checkout", (t) => {
  const checkout = mkdtempSync(join(import.meta.dirname, "executable-fixture-"));
  const installed = mkdtempSync(join(tmpdir(), "host-executable-"));
  for (const dir of [checkout, installed]) {
    t.after(() => rmSync(dir, { recursive: true, force: true }));
  }
  const filename = process.platform === "win32" ? "tool.exe" : "tool";
  for (const dir of [checkout, installed]) {
    writeFileSync(join(dir, filename), "", { mode: 0o700 });
  }
  assert.equal(findHostExecutable("tool", [".", checkout].join(delimiter)), null);
  assert.equal(
    findHostExecutable("tool", [".", checkout, installed].join(delimiter)),
    realpathSync(join(installed, filename)),
  );
});
