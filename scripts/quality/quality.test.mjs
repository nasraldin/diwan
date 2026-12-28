import { test } from "node:test";
import assert from "node:assert/strict";
import { ESLint } from "eslint";
import { unused } from "../../packages/eslint-config/usage.mjs";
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

test("only narrow and explained lint exceptions pass", async () => {
  const lint = new ESLint();
  for (const directive of [
    "eslint-disable",
    "eslint-disable-next-line eqeqeq",
    "eslint-disable-next-line eqeqeq -- test loose equality",
  ]) {
    const [result] = await lint.lintText(
      "// " + directive + "\nexport const same = (a,b) => a == b;",
      { filePath: "scripts/quality/example.mjs" },
    );
    if (directive.includes(" -- ")) assert.deepEqual(result.messages, []);
    else assert.ok(result.messages.some((m) => m.ruleId === "diwan/disable-reason"));
  }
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
  assert.equal(checkRust([], run), 0);
  assert.equal(checkRust(["Cargo.toml", "lib/Cargo.toml"], run), 1);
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
