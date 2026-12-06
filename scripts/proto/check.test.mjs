// Tests for scripts/proto/check.mjs (DIW-953): stale generated files are found, and the
// breaking-change rules refuse a removed field and a renumbered tag. Needs Go (the pinned buf).
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { GIT } from "../governance/git-path.mjs";

import {
  ERROR_CODES_GO,
  GENERATED,
  breakingAgainstRef,
  errorCodesGo,
  mainRef,
  staleFiles,
} from "./check.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function tree(files) {
  const dir = mkdtempSync(join(tmpdir(), "proto-tree-"));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  return dir;
}

describe("main's schema in a PR checkout", () => {
  it("fetches a missing main ref and reuses its local tracking ref", (t) => {
    const origin = tree({ "proto/buf.yaml": "version: v2\n" });
    const checkout = tree({});
    t.after(() => rmSync(origin, { recursive: true, force: true }));
    t.after(() => rmSync(checkout, { recursive: true, force: true }));
    const git = (cwd, args) => execFileSync(GIT, args, { cwd, stdio: "pipe" });
    git(origin, ["init", "-b", "main"]);
    git(origin, ["add", "proto/buf.yaml"]);
    git(origin, [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-m",
      "Fixture schema",
    ]);
    git(checkout, ["init"]);
    git(checkout, ["remote", "add", "origin", origin]);

    assert.equal(mainRef(checkout), "FETCH_HEAD");
    assert.equal(git(checkout, ["show", "FETCH_HEAD:proto/buf.yaml"]).toString(), "version: v2\n");
    assert.equal(mainRef(checkout), "origin/main");
    // A repository whose main predates the protobuf contract legitimately has no baseline.
    git(origin, ["rm", "proto/buf.yaml"]);
    git(origin, [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-m",
      "Empty tree",
    ]);
    git(checkout, ["fetch", "--quiet", "origin", "main"]);
    assert.equal(mainRef(checkout), null);
  });
  it("fails the check when main cannot be fetched or its tree cannot be read", (t) => {
    const checkout = tree({});
    t.after(() => rmSync(checkout, { recursive: true, force: true }));
    execFileSync(GIT, ["init", "--quiet"], { cwd: checkout });
    const check = () =>
      spawnSync(
        process.execPath,
        [
          "--input-type=module",
          "--eval",
          'import { mainRef } from "./scripts/proto/check.mjs"; mainRef(process.argv[1]);',
          checkout,
        ],
        { cwd: root, encoding: "utf8" },
      );
    const result = check();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /fetching main for the breaking-change check/);
    // A damaged tracking ref must not silently disable breaking-change checks.
    const blob = execFileSync(GIT, ["hash-object", "-w", "--stdin"], {
      cwd: checkout,
      input: "invalid baseline",
      encoding: "utf8",
    }).trim();
    execFileSync(GIT, ["update-ref", "refs/remotes/origin/main", blob], { cwd: checkout });
    const damaged = check();
    assert.equal(damaged.status, 1);
    assert.match(damaged.stderr, /reading main's schema/);
  });
});

it("generates TypeScript clients without blanket ESLint directives", () => {
  const generated = join(root, "packages", "api-client", "src", "gen");
  const files = readdirSync(generated, { recursive: true }).filter((name) => name.endsWith(".ts"));
  assert.ok(files.length > 0);
  const suppressions = files.filter((name) =>
    readFileSync(join(generated, name), "utf8").includes("/* eslint-disable */"),
  );
  assert.deepEqual(suppressions, []);
});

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

  it("compares a linked worktree against the committed baseline archive", (t) => {
    const dir = mkdtempSync(join(tmpdir(), "proto-worktree-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const repo = join(dir, "repo");
    const linked = join(dir, "linked");
    mkdirSync(repo);
    const git = (...args) =>
      execFileSync(
        GIT,
        [
          "-c",
          "commit.gpgsign=false",
          "-c",
          "user.name=Fixture",
          "-c",
          "user.email=test@example.invalid",
          ...args,
        ],
        { cwd: repo, stdio: "pipe" },
      );
    git("init", "--quiet");
    cpSync(base, join(repo, "proto"), { recursive: true });
    git("add", "proto");
    git("commit", "--quiet", "-m", "Fixture schema");
    git("worktree", "add", "--detach", linked, "HEAD");
    const env = { ...process.env, PATH: bin + delimiter + process.env.PATH };
    assert.equal(breakingAgainstRef("HEAD", dir, env, linked).status, 0);
    assert.throws(
      () => breakingAgainstRef("missing-revision", dir, env, linked),
      /exporting main's schema failed/,
    );
    const schema = join(linked, "proto/app/system/v1/system.proto");
    writeFileSync(
      schema,
      readFileSync(schema, "utf8").replace("string version = 3", "string version = 4"),
    );
    const result = breakingAgainstRef("HEAD", dir, env, linked);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr + result.stdout, /version|3/);
  });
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

describe("the ApiErrorCode constants (node/internal/api/errcodes_gen.go)", () => {
  const proto = readFileSync(
    join(root, "proto", "app", "domain", "v1", "api_errors.proto"),
    "utf8",
  );
  it("has one constant per code the schema allows, named from it, in the schema's order", () => {
    const go = errorCodesGo(proto);
    assert.match(go, /^\/\/ Code generated .* DO NOT EDIT\.$/m);
    assert.match(go, /\tCodeBadRequest +=  ?"bad_request"/);
    assert.match(go, /\tCodeRateLimited +=  ?"rate_limited"/);
    const allowed = /string code = 1 \[[\s\S]*?in: \[([^\]]*)\]/.exec(proto)[1].match(/"[a-z_]+"/g);
    const written = go.match(/= "[a-z_]+"/g).map((m) => m.slice(2));
    assert.deepEqual(written, allowed);
  });
  it("is checked like the other generated code: an edited copy is stale", () => {
    assert.ok(GENERATED.includes(ERROR_CODES_GO));
    const committed = tree({ [ERROR_CODES_GO]: errorCodesGo(proto) });
    const fresh = tree({
      [ERROR_CODES_GO]: errorCodesGo(proto).replace("bad_request", "bad_request2"),
    });
    assert.deepEqual(staleFiles(committed, fresh), [ERROR_CODES_GO]);
  });
});
