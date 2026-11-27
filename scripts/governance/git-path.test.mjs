import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import { it } from "node:test";

import { findGit, GIT } from "./git-path.mjs";

it("resolves a runnable Git executable for this system", () => {
  assert.ok(isAbsolute(GIT));
  assert.match(execFileSync(GIT, ["--version"], { encoding: "utf8" }), /^git version /);
});

it("selects the platform executable from absolute PATH entries", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "git-path-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const searchPath = [".", dir].join(delimiter);
  writeFileSync(join(dir, "git"), "", { mode: 0o755 });
  assert.equal(findGit(searchPath, "linux"), join(dir, "git"));
  assert.throws(() => findGit(searchPath, "win32"), /no git on PATH/);
  writeFileSync(join(dir, "git.exe"), "", { mode: 0o755 });
  assert.equal(findGit(searchPath, "win32"), join(dir, "git.exe"));
});
