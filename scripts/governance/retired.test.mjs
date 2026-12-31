import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { posix as path } from "node:path";
import { test } from "node:test";
import { references } from "@diwan/eslint-config/usage";
import { GIT } from "./git-path.mjs";

const removed = [
  "apps/server",
  "apps/runner",
  "apps/desktop/vendor",
  "apps/desktop/build/entitlements/library-validation.adhoc.plist",
  "apps/desktop/src/vendor",
  "packages/adapters",
  "packages/policy",
  "packages/contracts/src/openapi",
  "packages/contracts/openapi",
  "packages/contracts/src/api/runner-channel.ts",
  "packages/contracts/scripts/generate-swift-client.sh",
  "packages/contracts/swift/Sources/AppAPI",
  "packages/contracts/swift/Tests/AppAPITests",
  "node/internal/flows",
  "node/_tools/preparetemporal",
  "deploy/temporal",
];
const retiredPath = (file) =>
  removed.some((name) => file === name || file.startsWith(name + "/")) ||
  (file.startsWith("spikes/node-temporal/") && /\.(?:go|mod|sum|mjs|sh)$/.test(file));
const packages =
  /@diwan\/(?:runner|server|adapters|policy|contracts\/openapi\.json)(?![\w-])|@temporalio\//;
const modules = /go\.temporal\.io\/|node\/internal\/flows\b/;
const scripts =
  /\b(?:apps\/(?:runner|server)|packages\/(?:adapters|policy)|dist\/(?:vendor\/cli|openapi\/emit)\.js|generate-swift-client\.sh|preparetemporal|temporalio\/|AppAPI)\b/;

// Check executable references, leaving historical prose and archive rejection fixtures alone.
function retired(file, read) {
  if (retiredPath(file)) return true;
  if (/\.[cm]?[jt]sx?$/.test(file)) {
    return references(file, read()).some((ref) => {
      const source = ref.startsWith(".") ? path.join(path.dirname(file), ref) : ref;
      return packages.test(ref) || retiredPath(source.replace(/\.js$/, ".ts"));
    });
  }
  if (file.endsWith(".go")) {
    return [...read().matchAll(/^\s*(?:import\s+)?(?:[\w.]+\s+)?["`]([^"`\n]+)["`]/gm)].some(
      ([, name]) => modules.test(name),
    );
  }
  if (/\bgo\.(?:mod|sum)$/.test(file)) return modules.test(read());
  if (/\.(?:swift|resolved)$/.test(file))
    return /\bAppAPI(?:Tests)?\b|swift-openapi-generator/.test(read());
  if (
    /\bpackage\.json$|^pnpm-(?:lock|workspace)\.yaml$|\.sh$|^\.github\/workflows\/.*\.yml$/.test(
      file,
    )
  ) {
    const text = read();
    if (file === "pnpm-workspace.yaml" && text.includes("@embedded-postgres/")) return true;
    return packages.test(text) || scripts.test(text);
  }
  return false;
}

test("retired entry points, imports and dependencies stay out of builds", () => {
  const files = execFileSync(
    GIT,
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    { encoding: "utf8" },
  ).split("\0");
  const violations = files.filter(
    (file) => file && existsSync(file) && retired(file, () => readFileSync(file, "utf8")),
  );
  assert.deepEqual(violations, []);
});

test("the retirement guard distinguishes imports and manifest entries from rejection fixtures", () => {
  for (const [file, content] of [
    ["apps/runner/src/main.ts", ""],
    ["pnpm-workspace.yaml", 'allowBuilds:\n  "@embedded-postgres/linux-x64": true'],
    ["packages/policy/package.json", "{}"],
    ["packages/demo/package.json", '{"devDependencies":{"@diwan/server":"workspace:*"}}'],
    ["apps/desktop/package.json", '{"scripts":{"start":"node ../apps/runner/dist/cli.js"}}'],
    ["apps/desktop/src/run.ts", 'import("@diwan/adapters/runner");'],
    ["apps/desktop/src/run.ts", 'import "../../runner/src/index.js";'],
    ["apps/desktop/src/run.ts", 'export * from "../../../packages/adapters/src/index.js";'],
    ["node/go.mod", "require go.temporal.io/sdk v1.0.0"],
    ["node/main.go", 'import "node/internal/flows"'],
    ["spikes/node-temporal/go.mod", "module temporal"],
    ["packages/contracts/swift/Package.swift", '.library(name: "AppAPI", targets: ["AppAPI"])'],
  ])
    assert.equal(
      retired(file, () => content),
      true,
      file,
    );
  assert.equal(
    retired(
      "apps/desktop/src/reject.test.ts",
      () => 'const path="node_modules/@diwan/server/index.js"',
    ),
    false,
  );
});
