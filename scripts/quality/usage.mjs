import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { unused } from "@diwan/eslint-config/usage";
import { GIT } from "../governance/git-path.mjs";

// Electron and HTML select these files without an import.
const desktop = ["src/main/preload.cts", "src/main/about-preload.cts", "src/renderer/main.tsx"];
const tracked = new Set(
  execFileSync(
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
  )
    .split("\0")
    .filter((file) => file && existsSync(file)),
);
const manifests = [...tracked].filter((f) =>
  /^(?:(apps|packages)\/[^/]+\/)?package\.json$/.test(f),
);
for (const name of manifests) {
  const dir = name.slice(0, -"package.json".length);
  const manifest = JSON.parse(readFileSync(name, "utf8"));
  const files = new Map();
  const entries = new Set(manifest.name === "@diwan/desktop" ? desktop : []);
  const tools = [];
  const tests = [];
  for (const f of tracked) {
    if (!dir && /^(apps|packages)\//.test(f)) continue;
    if (!f.startsWith(dir) || !/\.(?:[cm]?[jt]sx?|css)$/.test(f)) continue;
    const relative = f.slice(dir.length);
    files.set(relative, readFileSync(f, "utf8"));
    if (relative.includes(".test.")) tests.push(relative);
    else if (!relative.startsWith("src/")) tools.push(relative);
  }
  // Resolve declared exports against source, even on a clean checkout before a build.
  for (const target of [manifest.main, ...Object.values(manifest.exports ?? {})]) {
    if (!target) continue;
    const output = typeof target === "string" ? target : target.default;
    if (!output) throw new Error("Missing default export in " + name);
    const source = output
      .replace(/^\.\//, "")
      .replace(/^dist\/(.+)\.js$/, "src/$1.ts")
      .replace(/^dist\//, "src/");
    if (/\.(json|yaml)$/.test(source) && tracked.has(dir + source)) files.set(source, "");
    entries.add(source);
  }
  if (manifest.scripts?.generate?.split(" && ").includes("node dist/generator/generate.js"))
    tools.push("src/generate.ts");
  for (const item of unused(manifest, files, entries, tools, tests)) {
    console.error(manifest.name, "missing entry, unreachable file or unused dependency:", item);
    process.exitCode = 1;
  }
}
if (!process.exitCode) console.log("Usage checks passed for", manifests.length, "manifests");
