import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { ESLint } from "eslint";
import { GIT } from "../governance/git-path.mjs";
import { references, unused } from "@diwan/eslint-config/usage";
import { checkRust } from "./rust.mjs";

test("JavaScript stays linted and TypeScript requires typed exports", async () => {
  const lint = new ESLint();
  const rule = "@typescript-eslint/explicit-module-boundary-types";
  const sample = "export function echo(value) { return value; }";
  const js = "scripts/release/version.mjs";
  const [result] = await lint.lintText(sample, { filePath: js });
  assert.deepEqual(result.messages, []);
  const [invalid] = await lint.lintText("const discarded = 1;", { filePath: js });
  assert.ok(invalid.messages.some((m) => m.ruleId?.endsWith("no-unused-vars")));
  const [ts] = await lint.lintText(sample, { filePath: "packages/codehosts/src/index.ts" });
  assert.equal(ts.messages.filter((m) => m.ruleId === rule).length, 2);
  for (const ext of ["ts", "tsx", "mts", "cts"]) {
    const config = await lint.calculateConfigForFile("apps/desktop/src/main/example." + ext);
    assert.equal(config.rules[rule][0], 2);
    assert.equal(config.rules["@typescript-eslint/no-floating-promises"][0], 2);
  }
});

// Do not apply directives while auditing them. Normal ESLint still checks unused
// exceptions, but a file-wide disable can otherwise silence the audit rule itself.
const audit = new ESLint({ allowInlineConfig: false });
const violations = ({ messages }) =>
  messages.filter((m) => m.fatal || m.ruleId === "diwan/disable-reason");

test("workspace directives cannot suppress their own audit", async () => {
  const files = execFileSync(
    GIT,
    [
      "grep",
      "-Ilz",
      "--untracked",
      "eslint",
      "--",
      "apps",
      "packages",
      "scripts",
      ".github",
      "eslint.config.js",
      "website",
      "node/internal/supervisor/service/e2e",
      "spikes/**/*.mjs",
    ],
    { encoding: "utf8" },
  )
    .split("\0")
    .filter((name) => /\.[cm]?[jt]sx?$/.test(name));
  for (const result of await audit.lintFiles(files)) {
    assert.deepEqual(violations(result), [], result.filePath);
  }
});

test("only one explained rule on a single line may be suppressed", async () => {
  const lint = new ESLint();
  const code = "export const same = (a,b) => a == b;";
  const options = { filePath: "scripts/quality/example.mjs" };
  for (const directive of [
    "/* eslint-disable */",
    "/* eslint-disable diwan/disable-reason */",
    "/* eslint-disable-next-line eqeqeq -- test */ /* eslint-disable-next-line no-alert -- test */",
    '/* eslint eqeqeq: "off" */',
    "// eslint-disable-next-line eqeqeq",
    "// eslint-disable-next-line eqeqeq, @typescript-eslint/no-unused-vars -- two exceptions",
  ]) {
    const [result] = await audit.lintText(directive + "\n" + code.replace("export ", ""), options);
    assert.equal(violations(result)[0]?.ruleId, "diwan/disable-reason", directive);
  }
  const valid = "// eslint-disable-next-line eqeqeq -- test loose equality\n" + code;
  assert.deepEqual(violations((await audit.lintText(valid, options))[0]), []);
  assert.deepEqual((await lint.lintText(valid, options))[0].messages, []);
  assert.deepEqual(
    violations(
      (await audit.lintText('export const example = "/* eslint-disable */";', options))[0],
    ),
    [],
  );
});

test("missing roots, script arguments and test-only imports cannot justify shipping code", () => {
  const files = new Map([
    ["src/index.ts", "export const live = 1;"],
    ["src/obsolete.ts", 'import "test-only";'],
    ["src/index.test.ts", 'import "./obsolete.js"; import "vitest";'],
    ["build.mjs", 'import "./dist/hook.js";'],
    ["src/hook.ts", 'import "builder";'],
  ]);
  const manifest = {
    scripts: { build: "echo retired && tsc" },
    dependencies: { "test-only": "1" },
    devDependencies: { retired: "1", typescript: "1", vitest: "1", builder: "1" },
  };
  assert.deepEqual(
    unused(
      manifest,
      files,
      ["src/index.ts", "src/missing.ts"],
      ["build.mjs"],
      ["src/index.test.ts"],
    ),
    ["src/missing.ts", "src/obsolete.ts", "test-only", "retired"],
  );
});

test("an unreachable cycle cannot justify a dependency", () => {
  const files = new Map([
    ["src/index.ts", 'export * from "./live.js";'],
    ["src/live.ts", 'import type { X } from "@scope/pkg/sub"; import("lazy");'],
    ["src/a.ts", 'import "./b.js"; import "orphan";'],
    ["src/b.ts", 'import "./a.js";'],
  ]);
  assert.deepEqual(
    unused({ dependencies: { "@scope/pkg": "1", lazy: "1", orphan: "1" } }, files, [
      "src/index.ts",
    ]),
    ["src/a.ts", "src/b.ts", "orphan"],
  );
});

test("CSS and development tools count only when used", () => {
  const files = new Map([
    ["src/index.css", '@import "./font.css";'],
    ["src/font.css", 'a{src:url("@vendor/font/path.woff2")}'],
  ]);
  assert.deepEqual(
    unused({ devDependencies: { "@vendor/font": "1", "unused-tool": "1" } }, files, [
      "src/index.css",
    ]),
    ["unused-tool"],
  );
});

test("Clippy runs once per Cargo workspace and propagates failures", () => {
  const calls = [];
  function run(args) {
    calls.push(args);
    return "Cargo.toml\n";
  }
  assert.throws(() => checkRust([], run), /Missing root Cargo/);
  assert.throws(() => checkRust(["lib/Cargo.toml"], run), /Missing root Cargo/);
  assert.equal(checkRust(["Cargo.toml", "lib/Cargo.toml"], run), 1);
  assert.deepEqual(
    calls.filter(([check]) => check !== "locate-project").map(([name]) => name),
    ["fmt", "test", "clippy"],
  );
  assert.deepEqual(
    calls.filter((a) => a[0] === "clippy"),
    [
      [
        "clippy",
        "--manifest-path",
        "Cargo.toml",
        "--locked",
        "--workspace",
        "--all-targets",
        "--",
        "-D",
        "warnings",
      ],
    ],
  );
  assert.throws(
    () =>
      checkRust(["Cargo.toml"], (args) => {
        if (args[0] === "clippy") throw new Error("warning");
        return "Cargo.toml";
      }),
    /warning/,
  );
});

test("CSS dependencies respect strings and stop at an unterminated comment", () => {
  const css = `/* @import "ignored"; */ @import "./a.css";
    a { content: 'url("ignored")'; src: url("fonts/*/a.woff"); }
    ${"a/*".repeat(10_000)} @import "unreachable";`;
  assert.deepEqual(references("file.css", css), ["./a.css", "fonts/*/a.woff"]);
});
