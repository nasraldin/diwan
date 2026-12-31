#!/usr/bin/env node
// `pnpm check:proto` (DIW-953): the schema checks of `pnpm verify`, in order.
//   1. buf lint (proto/buf.yaml).
//   2. buf breaking against main, once main has a schema (a removed field or renumbered tag fails).
//   3. Every generated file is what the schema generates now: Go (node/internal/gen), TypeScript
//      (packages/api-client/src/gen), Swift (packages/contracts/swift/Sources/NodeAPI/Generated, and
//      the Connect client in Sources/NodeAPIClient/Generated)
//      and the OpenAPI document (packages/api-client/openapi). A stale one fails.
// `pnpm proto` (`--write`) regenerates them instead of comparing.
//
// Every tool is pinned: buf and the Go plugins in scripts/proto/go.mod (built with the pinned
// Go), protoc-gen-es in packages/api-client, and the Swift plugins built from the tags below,
// checked against the tags' commits. The rules of the schema itself (every string field has a
// validation rule) are a Go test: node/internal/api/schema_test.go.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { GIT } from "../governance/git-path.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const tools = join(root, "scripts", "proto");

/** The Go file of ApiErrorCode constants, written from proto/app/domain/v1/api_errors.proto. */
export const ERROR_CODES_GO = "node/internal/api/errcodes_gen.go";

const TYPESCRIPT_CLIENT = "packages/api-client/src/gen";

/** Generated folders (and files), relative to the repository; nothing else may be written into them. */
export const GENERATED = [
  "node/internal/gen",
  // The ApiErrorCode values as Go constants (errorCodesGo, below).
  ERROR_CODES_GO,
  TYPESCRIPT_CLIENT,
  "packages/api-client/openapi",
  "packages/contracts/swift/Sources/NodeAPI/Generated",
  "packages/contracts/swift/Sources/NodeAPIClient/Generated",
];

/** The Swift plugins: a tag and the commit it must be. */
export const SWIFT_PLUGINS = [
  {
    repo: "https://github.com/apple/swift-protobuf.git",
    tag: "1.43.0",
    commit: "0c8bd809d31c7322762454fbc2395ce25d1e661f",
    product: "protoc-gen-swift",
  },
  {
    repo: "https://github.com/connectrpc/connect-swift.git",
    tag: "1.2.3",
    commit: "ed56816fe90ab872566f09ed73e28ae078057e3d",
    product: "protoc-gen-connect-swift",
  },
];

const GO_TOOLS = [
  "github.com/bufbuild/buf/cmd/buf",
  "google.golang.org/protobuf/cmd/protoc-gen-go",
  "connectrpc.com/connect/v2/cmd/protoc-gen-connect-go",
  "connectrpc.com/protoc-gen-connect-openapi",
];

// The pinned Go only, and no go.work.
const goEnv = { ...process.env, GOTOOLCHAIN: "local", GOWORK: "off" };

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? root,
    env: options.env ?? goEnv,
    encoding: "utf8",
    stdio: options.capture ? ["ignore", "pipe", "pipe"] : "inherit",
  });
  if (result.error) throw new Error(`${command}: ${result.error.message}`);
  return result;
}

function fail(step, detail) {
  if (detail) console.error(detail);
  console.error(`proto check failed: ${step}`);
  process.exit(1);
}

/** Builds the pinned plugins into bin (Swift ones once per tag, kept in cache). */
function buildTools(bin, cache) {
  mkdirSync(bin, { recursive: true });
  if (run("go", ["build", "-o", bin + "/", ...GO_TOOLS], { cwd: tools }).status !== 0) {
    fail("building buf and the Go plugins");
  }
  for (const plugin of SWIFT_PLUGINS) {
    const built = join(cache, `${plugin.product}-${plugin.tag}`);
    if (!existsSync(built)) {
      const src = join(cache, "src", `${plugin.product}-${plugin.tag}`);
      rmSync(src, { recursive: true, force: true });
      const clone = run(GIT, [
        "-c",
        "advice.detachedHead=false",
        "clone",
        "--quiet",
        "--depth",
        "1",
        "--branch",
        plugin.tag,
        plugin.repo,
        src,
      ]);
      if (clone.status !== 0) fail(`fetching ${plugin.repo} ${plugin.tag}`);
      const head = run(GIT, ["-C", src, "rev-parse", "HEAD"], { capture: true }).stdout.trim();
      if (head !== plugin.commit)
        fail(`${plugin.repo} tag ${plugin.tag} is ${head}, not ${plugin.commit}`);
      if (
        run("swift", ["build", "-c", "release", "--package-path", src, "--product", plugin.product])
          .status !== 0
      ) {
        fail(`building ${plugin.product} (needs a Swift toolchain)`);
      }
      const binPath = run(
        "swift",
        ["build", "-c", "release", "--package-path", src, "--show-bin-path"],
        {
          capture: true,
        },
      ).stdout.trim();
      mkdirSync(cache, { recursive: true });
      cpSync(join(binPath, plugin.product), built);
    }
    cpSync(built, join(bin, plugin.product));
  }
  const es = join(root, "packages", "api-client", "node_modules", ".bin", "protoc-gen-es");
  if (!existsSync(es)) fail("protoc-gen-es is missing: run pnpm install");
  return `${bin}:${dirname(es)}:${process.env.PATH ?? ""}`;
}

/** Whether main (fetched if this checkout lacks it) already has a schema to compare with. */
export function mainRef(cwd = root) {
  const git = (args) => run(GIT, args, { cwd, capture: true });
  let ref = "origin/main";
  if (git(["rev-parse", "--verify", ref]).status !== 0) {
    // CI may have only the pull request commit.
    const fetched = git(["fetch", "--quiet", "--depth=1", "origin", "main"]);
    if (fetched.status !== 0) {
      fail("fetching main for the breaking-change check");
    }
    ref = "FETCH_HEAD";
  }
  const schema = git(["ls-tree", "--name-only", ref, "--", "proto/buf.yaml"]);
  if (schema.status !== 0) fail("reading main's schema", schema.stderr);
  return schema.stdout.trim() ? ref : null;
}

/** Compare the checkout with the committed schema, including in a linked worktree. */
export function breakingAgainstRef(ref, work, env, cwd = root) {
  const baseline = join(work, "baseline.tar");
  if (run(GIT, ["archive", "--format=tar", "-o", baseline, `${ref}:proto`], { cwd }).status !== 0)
    throw new Error("exporting main's schema failed");
  return run("buf", ["breaking", "proto", "--against", baseline], { cwd, env, capture: true });
}

/** Every file under dir, relative to it. */
function files(dir) {
  if (!existsSync(dir)) return [];
  if (statSync(dir).isFile()) return ["."];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
    .sort((a, b) => a.localeCompare(b, "en"));
}

/** The differences between the committed generated folders and freshly generated ones. */
export function staleFiles(committedRoot, freshRoot) {
  const stale = [];
  for (const folder of GENERATED) {
    const committed = files(join(committedRoot, folder));
    const fresh = files(join(freshRoot, folder));
    for (const name of new Set([...committed, ...fresh])) {
      const a = join(committedRoot, folder, name);
      const b = join(freshRoot, folder, name);
      if (!existsSync(a) || !existsSync(b) || !readFileSync(a).equals(readFileSync(b))) {
        stale.push(join(folder, name));
      }
    }
  }
  return stale;
}

/**
 * The Go source of the ApiErrorCode constants: the values the schema allows for ApiError.code,
 * in its order. Hand-written Go names these constants, never the string, so a code the schema
 * does not publish cannot be sent (and the wire value `unauthorized` stays out of prose checks).
 */
export function errorCodesGo(protoText) {
  const field = /message ApiError \{[\s\S]*?string code = 1 \[[\s\S]*?in: \[([^\]]*)\]/.exec(
    protoText,
  );
  if (!field) throw new Error("api_errors.proto: no `in` rule on ApiError.code");
  const codes = [...field[1].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
  const name = (code) =>
    "Code" +
    code
      .split("_")
      .map((part) => part[0].toUpperCase() + part.slice(1))
      .join("");
  const width = Math.max(...codes.map((c) => name(c).length));
  const lines = codes.map((c) => `\t${name(c).padEnd(width)} = ${JSON.stringify(c)}`);
  return [
    "// Code generated by scripts/proto/check.mjs from proto/app/domain/v1/api_errors.proto. DO NOT EDIT.",
    "",
    "package api",
    "",
    "// The ApiErrorCode values clients branch on (packages/contracts ApiErrorCode), in the schema's order.",
    "const (",
    ...lines,
    ")",
    "",
  ].join("\n");
}

function generate(path, out) {
  const env = { ...goEnv, PATH: path };
  const steps = [
    ["generate", "proto", "--template", "proto/buf.gen.yaml"],
    ["generate", "proto", "--template", "proto/buf.gen.node.yaml", "--exclude-path", "proto/buf"],
  ];
  for (const args of steps) {
    const withOut = out ? [...args, "--output", out] : args;
    if (run("buf", withOut, { env }).status !== 0) fail(`buf ${args.join(" ")}`);
  }
  // ESLint already ignores this generated directory. Drop protoc-gen-es's redundant file-wide directive.
  const client = join(out ?? root, TYPESCRIPT_CLIENT);
  for (const name of files(client)) {
    if (!name.endsWith(".ts")) continue;
    const file = join(client, name);
    const content = readFileSync(file, "utf8");
    const normalized = content.replace(
      /^(\/\/ @generated from file [^\n]+\n)\/\* eslint-disable \*\/\n/m,
      "$1",
    );
    if (normalized !== content) writeFileSync(file, normalized);
  }
  const target = join(out ?? root, ERROR_CODES_GO);
  mkdirSync(dirname(target), { recursive: true });
  const proto = readFileSync(
    join(root, "proto", "app", "domain", "v1", "api_errors.proto"),
    "utf8",
  );
  writeFileSync(target, errorCodesGo(proto));
}

function main() {
  if (run("go", ["mod", "tidy", "-diff"], { cwd: tools }).status !== 0) fail("module dependencies");
  const write = process.argv.includes("--write");
  const work = mkdtempSync(join(tmpdir(), "proto-check-"));
  try {
    const cache = join(root, ".cache", "proto-tools");
    const path = buildTools(join(work, "bin"), cache);
    const env = { ...goEnv, PATH: path };

    console.log("proto check: lint");
    if (run("buf", ["lint", "proto"], { env }).status !== 0) fail("lint");

    // Generate changed consumers before evaluating release compatibility in check mode.
    if (write) {
      for (const folder of GENERATED) rmSync(join(root, folder), { recursive: true, force: true });
      generate(path, null);
      console.log("proto: generated");
      return;
    }
    console.log("proto check: breaking changes against main");
    const ref = mainRef();
    if (ref === null) {
      console.log("proto check: main has no schema yet; nothing to compare");
    } else {
      const result = breakingAgainstRef(ref, work, env);
      if (result.status !== 0) fail("breaking change against main", result.stdout + result.stderr);
    }

    console.log("proto check: generated code is current");
    const fresh = join(work, "fresh");
    generate(path, fresh);
    const stale = staleFiles(root, fresh);
    if (stale.length > 0) {
      fail("generated code is stale", `${stale.join("\n")}\nRun pnpm proto and commit the result.`);
    }
    console.log("proto check passed");
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
