// Tests for scripts/go/check.mjs (DIW-952): a wrong Go, a lint error, a failing test and a
// known-vulnerable dependency each fail `pnpm check:go`, at the step that names them.
// The fixtures need Go and the network (the pinned tools and the vulnerability database).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { TARGETS, goVersionProblem, govulncheckBlocked } from "./check.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const pinned = readFileSync(join(root, ".go-version"), "utf8").trim();

function check(module, env = {}) {
  const result = spawnSync(process.execPath, [join(here, "check.mjs"), "--module", module], {
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
  return { status: result.status, output: `${result.stdout}\n${result.stderr}` };
}

/** Sorted relative paths under `dir` (files only), for before/after tree compares. */
function filesUnder(dir, prefix = "") {
  const names = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) names.push(...filesUnder(join(dir, entry.name), rel));
    else if (entry.isFile()) names.push(rel);
  }
  return names.sort();
}

describe("goVersionProblem", () => {
  it("accepts exactly the pinned version", () => {
    assert.equal(goVersionProblem("1.27.4", "go1.27.4"), null);
  });

  it("names the pinned and the found version, and where to get Go", () => {
    const message = goVersionProblem("1.27.4", "go1.27.3");
    assert.match(message, /Go 1\.27\.4 is pinned in \.go-version/);
    assert.match(message, /go1\.27\.3/);
    assert.match(message, /https:\/\/go\.dev\/dl\//);
  });

  it("says when go is missing", () => {
    assert.match(goVersionProblem("1.27.4", ""), /the go on PATH is missing/);
  });
});

describe("TARGETS", () => {
  it("covers macOS, Linux and Windows on x64 and arm64", () => {
    assert.deepEqual(
      TARGETS.map((target) => target.join("/")),
      [
        "darwin/amd64",
        "darwin/arm64",
        "linux/amd64",
        "linux/arm64",
        "windows/amd64",
        "windows/arm64",
      ],
    );
  });
});

describe("govulncheckBlocked", () => {
  it("reads pretty-printed govulncheck -json findings across lines", () => {
    const stdout = `{
	"finding": {
		"osv": "GO-2026-9999"
	}
}
{
	"finding": {
		"osv": "GO-2026-6975"
	}
}
`;
    assert.deepEqual(govulncheckBlocked(stdout, new Set(["GO-2026-6975"])), ["GO-2026-9999"]);
  });
});

describe("pnpm check:go", () => {
  it(
    "fails on a Go that is not the pinned one, before anything else",
    { skip: process.platform === "win32" && "the stand-in go is a shell script" },
    () => {
      const bin = mkdtempSync(join(tmpdir(), "go-stand-in-"));
      try {
        writeFileSync(join(bin, "go"), "#!/bin/sh\necho go1.0.0\n");
        chmodSync(join(bin, "go"), 0o755);
        const { status, output } = check(join(root, "node"), {
          PATH: `${bin}${delimiter}${process.env.PATH}`,
        });
        assert.equal(status, 1);
        assert.match(output, new RegExp(`Go ${pinned.replaceAll(".", "\\.")} is pinned`));
        assert.match(output, /go check failed: Go version/);
        assert.doesNotMatch(output, /go check: build/);
      } finally {
        rmSync(bin, { recursive: true, force: true });
      }
    },
  );

  it("fails at the lint step on a deliberate lint error", () => {
    const { status, output } = check(join(here, "fixtures", "lint-error"));
    assert.equal(status, 1, output);
    assert.match(output, /errcheck/);
    assert.match(output, /go check failed: lint/);
  });

  it("does not leave a binary in a single-main module after the build step (DIW-1013)", () => {
    // The lint-error fixture is one main package: without -o, `go build ./...` would write
    // `fixture` next to main.go and leave it untracked when pnpm test:tools runs the check.
    const module = mkdtempSync(join(tmpdir(), "go-check-tree-"));
    try {
      cpSync(join(here, "fixtures", "lint-error"), module, { recursive: true });
      const before = filesUnder(module);
      const { status, output } = check(module);
      assert.equal(status, 1, output);
      assert.match(output, /go check failed: lint/);
      assert.deepEqual(filesUnder(module), before);
    } finally {
      rmSync(module, { recursive: true, force: true });
    }
  });

  it("fails at the test step on a failing test", () => {
    const { status, output } = check(join(here, "fixtures", "failing-test"));
    assert.equal(status, 1, output);
    assert.match(output, /TestAnswerFailsOnPurpose/);
    assert.match(output, /go check failed: tests/);
  });

  it("fails at the vulnerability step on a known-vulnerable dependency it calls", () => {
    // golang.org/x/text before v0.3.7: language.Parse reads out of bounds (GO-2021-0113).
    // Written at run time, so the vulnerable version is never in the repository's own modules.
    const module = mkdtempSync(join(tmpdir(), "go-vulnerable-"));
    try {
      writeFileSync(
        join(module, "go.mod"),
        "module fixture\n\ngo 1.27\n\nrequire golang.org/x/text v0.3.5\n",
      );
      writeFileSync(
        join(module, "main.go"),
        [
          "// Package main calls a function with a known vulnerability, on purpose.",
          "package main",
          "",
          "import (",
          '\t"fmt"',
          "",
          '\t"golang.org/x/text/language"',
          ")",
          "",
          "func main() {",
          '\ttag, err := language.Parse("en-GB")',
          "\tif err != nil {",
          "\t\tfmt.Println(err)",
          "\t\treturn",
          "\t}",
          "\tfmt.Println(tag)",
          "}",
          "",
        ].join("\n"),
      );
      const tidy = spawnSync("go", ["mod", "tidy"], {
        cwd: module,
        encoding: "utf8",
        env: { ...process.env, GOTOOLCHAIN: "local", GOWORK: "off" },
      });
      assert.equal(tidy.status, 0, tidy.stderr);
      const { status, output } = check(module);
      assert.equal(status, 1, output);
      assert.match(output, /GO-2021-0113/);
      assert.match(output, /go check failed: known vulnerabilities/);
    } finally {
      rmSync(module, { recursive: true, force: true });
    }
  });
});
