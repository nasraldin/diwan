#!/usr/bin/env node
// `pnpm check:go` (DIW-952): the Go checks of `pnpm verify`, in order.
//   1. Use the Go version pinned in .go-version and require tidy node module files.
//   2. Every package builds, and every program builds for macOS, Linux and Windows on x64 and arm64.
//   3. golangci-lint, with node/.golangci.yml.
//   4. The tests, with the race detector.
//   5. govulncheck: known vulnerabilities in code the module actually calls.
// It stops at the first failure and names the step. `--module <dir>` checks another module
// (the fixture tests use it); the default is node/.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { goExecutable } from "./toolchain.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** Every system and architecture the node ships for (ADR-0024). */
export const TARGETS = [
  ["darwin", "amd64"],
  ["darwin", "arm64"],
  ["linux", "amd64"],
  ["linux", "arm64"],
  ["windows", "amd64"],
  ["windows", "arm64"],
];

// The tools, pinned. `go run module@version` builds each with the pinned Go and checks the
// module against the Go checksum database, so no binary is downloaded and nothing else pins them.
export const GOLANGCI_LINT = "github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.16.0";
export const GOVULNCHECK = "golang.org/x/vuln/cmd/govulncheck@v1.10.0";

/** The message for a Go that is not the pinned one, or none when it is. */
export function goVersionProblem(pinned, found) {
  if (found === `go${pinned}`) return null;
  return (
    `Go ${pinned} is pinned in .go-version, but the go on PATH is ${found || "missing"}. ` +
    `Install Go ${pinned} from https://go.dev/dl/ and put it first on PATH.`
  );
}

function parseArgs(argv) {
  const at = argv.indexOf("--module");
  if (at === -1) return { module: join(root, "node") };
  const value = argv[at + 1];
  if (!value) throw new Error("--module needs a folder");
  return { module: resolve(value) };
}

// The pinned Go only: never let the go command fetch another toolchain, and ignore any go.work.
const goEnv = { ...process.env, GOTOOLCHAIN: "local", GOWORK: "off" };

function runGo(executable, args, options = {}) {
  return spawnSync(executable, args, {
    cwd: options.cwd,
    env: { ...goEnv, ...options.env },
    encoding: "utf8",
    stdio: options.capture ? ["ignore", "pipe", "inherit"] : "inherit",
  });
}

function fail(step, module, detail) {
  if (detail) console.error(detail);
  console.error(`go check failed: ${step} (${module})`);
  process.exit(1);
}

function buildPrograms(go, module) {
  console.log("go check: build");
  const list = go(["list", "-f", '{{if eq .Name "main"}}{{.ImportPath}}{{end}}', "./..."], {
    capture: true,
    cwd: module,
  });
  if (list.status !== 0) return "build";
  const programs = list.stdout.split("\n").filter(Boolean);
  // DIW-1013: never write into the module folder. A lone main package would otherwise
  // leave its executable next to the source (`fixture` under scripts/go/fixtures/).
  // Library-only modules still need `go build ./...` (no -o); that path writes nothing.
  if (programs.length > 0) {
    const hostOut = mkdtempSync(join(tmpdir(), "go-check-host-"));
    try {
      if (go(["build", "-o", hostOut + "/", "./..."], { cwd: module }).status !== 0) {
        return "build";
      }
    } finally {
      rmSync(hostOut, { recursive: true, force: true });
    }
  } else if (go(["build", "./..."], { cwd: module }).status !== 0) {
    return "build";
  }

  console.log("go check: build for every system");
  if (programs.length > 0) {
    const out = mkdtempSync(join(tmpdir(), "go-check-"));
    try {
      for (const [goos, goarch] of TARGETS) {
        const target = join(out, `${goos}-${goarch}`) + "/";
        const built = go(["build", "-o", target, ...programs], {
          cwd: module,
          env: { GOOS: goos, GOARCH: goarch, CGO_ENABLED: "0" },
        });
        if (built.status !== 0) return `build for ${goos}/${goarch}`;
      }
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }
  return null;
}

function main() {
  const { module } = parseArgs(process.argv.slice(2));
  const pinned = readFileSync(join(root, ".go-version"), "utf8").trim();

  console.log("go check: Go version");
  let executable;
  try {
    executable = goExecutable();
  } catch {
    fail("Go version", module, goVersionProblem(pinned, ""));
  }
  const go = (args, options) => runGo(executable, args, options);
  const version = go(["env", "GOVERSION"], { capture: true, cwd: module });
  const problem = goVersionProblem(pinned, version.error ? "" : (version.stdout ?? "").trim());
  if (problem) fail("Go version", module, problem);

  if (module === join(root, "node")) {
    const prepared = go(["run", "./_tools/preparetemporal"], { cwd: module });
    if (prepared.status !== 0) fail("prepare Temporal", module);
  }

  if (module === join(root, "node") && go(["mod", "tidy", "-diff"], { cwd: module }).status !== 0)
    fail("module dependencies", module);
  const buildProblem = buildPrograms(go, module);
  if (buildProblem) fail(buildProblem, module);

  console.log("go check: lint");
  const config = join(root, "node", ".golangci.yml");
  if (
    go(["run", GOLANGCI_LINT, "run", "--config", config, "./..."], { cwd: module }).status !== 0
  ) {
    fail("lint", module);
  }

  // 30m budget: under -race, argon2-heavy auth packages can exceed Go's default 10m
  // package timeout on a loaded CI runner (DIW-1011; seen on PR #106 as
  // "Test killed with quit: ran too long (11m0s)" in node/internal/auth).
  console.log("go check: tests (race detector)");
  const testPackages =
    module === join(root, "node") ? ["./...", "./_tools/preparetemporal"] : ["./..."];
  if (
    go(["test", "-race", "-count=1", "-timeout", "30m", ...testPackages], { cwd: module })
      .status !== 0
  ) {
    fail("tests", module);
  }

  console.log("go check: known vulnerabilities");
  // Bound the scanner on shared CI workers without constraining the embedded Temporal server.
  const scanEnv =
    process.env.GITHUB_ACTIONS === "true" ? { GOMEMLIMIT: "1536MiB", GOMAXPROCS: "2" } : {};
  if (go(["run", GOVULNCHECK, "./..."], { cwd: module, env: scanEnv }).status !== 0) {
    fail("known vulnerabilities", module);
  }

  console.log(`go check passed (${module})`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
