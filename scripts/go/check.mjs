#!/usr/bin/env node
// `pnpm check:go` (DIW-952): the Go checks of `pnpm verify`, in order.
//   1. The Go on PATH is the one pinned in .go-version.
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
export const GOLANGCI_LINT = "github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.15.0";
export const GOVULNCHECK = "golang.org/x/vuln/cmd/govulncheck@v1.10.0";

/**
 * Vulns Temporal's embedded server still pulls in at otel 1.45 (osv-scanner.toml IgnoredVulns,
 * PR #93). govulncheck now reports call traces through auto-instrumentation; they stay ignored
 * until a Temporal release builds on otel 1.47+.
 */
export const ALLOWED_VULNS = new Set([
  "GO-2026-6974", // GHSA-q7gw-24fr-5p69 — AttributeValueLengthLimit / U+FFFD
  "GO-2026-6975", // GHSA-rrfc-gjm9-cgrj — W3C baggage parsing
  "GHSA-q7gw-24fr-5p69",
  "GHSA-rrfc-gjm9-cgrj",
]);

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

function go(args, options = {}) {
  return spawnSync("go", args, {
    cwd: options.cwd,
    env: { ...goEnv, ...options.env },
    encoding: "utf8",
    stdio: options.capture ? ["ignore", "pipe", "inherit"] : "inherit",
    // govulncheck -json streams every matching OSV entry; the default 1 MiB maxBuffer
    // truncates mid-object and the check then fails as a tool error (DIW-975).
    maxBuffer: options.maxBuffer,
  });
}

function fail(step, module, detail) {
  if (detail) console.error(detail);
  console.error(`go check failed: ${step} (${module})`);
  process.exit(1);
}

function main() {
  const { module } = parseArgs(process.argv.slice(2));
  const pinned = readFileSync(join(root, ".go-version"), "utf8").trim();

  console.log("go check: Go version");
  const version = go(["env", "GOVERSION"], { capture: true, cwd: module });
  const problem = goVersionProblem(pinned, version.error ? "" : (version.stdout ?? "").trim());
  if (problem) fail("Go version", module, problem);

  console.log("go check: build");
  const list = go(["list", "-f", '{{if eq .Name "main"}}{{.ImportPath}}{{end}}', "./..."], {
    capture: true,
    cwd: module,
  });
  if (list.status !== 0) fail("build", module);
  const programs = list.stdout.split("\n").filter(Boolean);
  // DIW-1013: never write into the module folder. A lone main package would otherwise
  // leave its executable next to the source (`fixture` under scripts/go/fixtures/).
  // Library-only modules still need `go build ./...` (no -o); that path writes nothing.
  if (programs.length > 0) {
    const hostOut = mkdtempSync(join(tmpdir(), "go-check-host-"));
    try {
      if (go(["build", "-o", hostOut + "/", "./..."], { cwd: module }).status !== 0) {
        fail("build", module);
      }
    } finally {
      rmSync(hostOut, { recursive: true, force: true });
    }
  } else if (go(["build", "./..."], { cwd: module }).status !== 0) {
    fail("build", module);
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
        if (built.status !== 0) fail(`build for ${goos}/${goarch}`, module);
      }
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }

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
  if (go(["test", "-race", "-count=1", "-timeout", "30m", "./..."], { cwd: module }).status !== 0) {
    fail("tests", module);
  }

  console.log("go check: known vulnerabilities");
  const vulns = go(["run", GOVULNCHECK, "-json", "./..."], {
    cwd: module,
    capture: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  // govulncheck exits 3 when it finds vulns; 0 when clean; anything else is a tool failure.
  if (vulns.error || (vulns.status !== 0 && vulns.status !== 3)) {
    const detail =
      vulns.error?.message ??
      (vulns.status == null
        ? "govulncheck produced no exit status (output likely exceeded maxBuffer)"
        : `govulncheck exited ${vulns.status}`);
    fail("known vulnerabilities", module, detail);
  }
  const blocked = govulncheckBlocked(vulns.stdout ?? "", ALLOWED_VULNS);
  if (blocked.length > 0) {
    fail("known vulnerabilities", module, blocked.map((id) => `  ${id}`).join("\n"));
  }
  if (vulns.status === 3) {
    console.log("go check: known vulnerabilities (Temporal-pinned otel allowlist only)");
  }

  console.log(`go check passed (${module})`);
}

/**
 * OSV ids from govulncheck -json that are not on the allowlist.
 * govulncheck pretty-prints each message across several lines; walk braces to find objects.
 */
export function govulncheckBlocked(stdout, allowed) {
  const blocked = new Set();
  let depth = 0;
  let start = -1;
  for (let i = 0; i < stdout.length; i++) {
    const c = stdout[i];
    if (c === "{") {
      if (depth === 0) start = i;
      depth++;
    } else if (c === "}") {
      depth--;
      if (depth === 0 && start >= 0) {
        try {
          const msg = JSON.parse(stdout.slice(start, i + 1));
          const osv = msg.finding?.osv;
          if (osv && !allowed.has(osv)) blocked.add(osv);
        } catch {
          // Not a complete JSON message; ignore.
        }
        start = -1;
      }
    }
  }
  return [...blocked].sort();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
