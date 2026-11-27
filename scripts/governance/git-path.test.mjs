import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { isAbsolute } from "node:path";
import { it } from "node:test";

import { GIT } from "./git-path.mjs";

it("resolves a runnable Git executable for this system", () => {
  assert.ok(isAbsolute(GIT));
  assert.match(execFileSync(GIT, ["--version"], { encoding: "utf8" }), /^git version /);
});
