import { execFileSync } from "node:child_process";
import { GIT } from "../governance/git-path.mjs";
import { readFileSync } from "node:fs";
import { unused } from "../../packages/eslint-config/usage.mjs";

// Non-imported entry points selected by HTML, Electron, package scripts and build hooks.
const launch = {
  "@diwan/adapters": ["src/contract/fake-cli.ts", "src/codex/fixtures/fake-codex.mjs"],
  "@diwan/contracts": ["src/openapi/emit.ts"],
  "@diwan/desktop": [
    "src/main/main.ts",
    "src/main/preload.cts",
    "src/main/about-preload.cts",
    "src/renderer/main.tsx",
    "src/vendor/cli.ts",
  ],
  "@diwan/tokens": ["src/generate.ts"],
  "@diwan/server": ["src/main.ts"],
  "@diwan/runner": ["src/cli.ts"],
};
const tracked = execFileSync(
  GIT,
  [
    "ls-files",
    "--cached",
    "--others",
    "--exclude-standard",
    "-z",
    "apps",
    "packages",
    "package.json",
    "scripts",
    "eslint.config.js",
    "website",
    ".github",
  ],
  { encoding: "utf8" },
).split("\0");
const manifests = tracked.filter((f) => /^(?:(apps|packages)\/[^/]+\/)?package.json$/.test(f));
for (const name of manifests) {
  const dir = name.slice(0, -"package.json".length);
  const manifest = JSON.parse(readFileSync(name, "utf8"));
  const files = new Map();
  const entries = new Set(launch[manifest.name]);
  for (const entry of entries) {
    if (!tracked.includes(dir + entry)) throw new Error("Stale entry point: " + dir + entry);
  }
  for (const f of tracked) {
    if (!dir && /^(apps|packages)\//.test(f)) continue;
    if (!f.startsWith(dir) || !/\.(?:[cm]?[jt]sx?|css)$/.test(f)) continue;
    const relative = f.slice(dir.length);
    files.set(relative, readFileSync(f, "utf8"));
    if (!relative.startsWith("src/") || relative.includes(".test.")) entries.add(relative);
  }
  for (const target of Object.values(manifest.exports ?? {})) {
    const output = typeof target === "string" ? target : target.default;
    if (output) entries.add(output.replace(/^\.\//, "").replace(/^dist\/(.+)\.js$/, "src/$1.ts"));
  }
  for (const item of unused(manifest, files, entries)) {
    console.error(manifest.name, "unreachable file or unused dependency:", item);
    process.exitCode = 1;
  }
}
if (!process.exitCode) console.log("Usage checks passed for", manifests.length, "manifests");
