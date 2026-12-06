#!/usr/bin/env node
// The release workflow's first step (DIW-927): from the squash titles merged since the last tag,
// the next version; if there is one, CHANGELOG.md cut for it and the versions set. Prints
// `version=<x.y.z>` for $GITHUB_OUTPUT, or nothing when this merge releases nothing.
//
//   node scripts/release/prepare.mjs [--date YYYY-MM-DD]
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

import { GIT } from "../governance/git-path.mjs";

import { BETA_VERSION, betaVersion, cutChangelog, nextVersion } from "./version.mjs";

const git = (...args) =>
  execFileSync(GIT, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

function writeVersions(version) {
  const manifests = ["package.json", "apps/desktop/package.json"].map((path) => {
    const text = readFileSync(path, "utf8");
    const updated = text.replace(/^( {2}"version": )"[^"]*"/m, `$1"${version}"`);
    if (JSON.parse(updated).version !== version) {
      throw new Error(`${path} has no top-level "version" to set`);
    }
    return { path, updated };
  });
  for (const { path, updated } of manifests) writeFileSync(path, updated);
}

const [mode, argument] = process.argv.slice(2);
if (mode === "--materialize-beta") {
  if (!BETA_VERSION.test(argument)) throw new Error("invalid beta version");
  writeVersions(argument);
  process.exit(0);
}

let lastTag = "";
try {
  lastTag = git(
    "describe",
    "--tags",
    "--abbrev=0",
    "--match",
    "v[0-9]*.[0-9]*.[0-9]*",
    "--exclude",
    "v*-*",
  );
} catch {
  // No release yet: every commit counts, from the version in package.json.
}
const rootManifest = JSON.parse(readFileSync("package.json", "utf8"));
const current = lastTag === "" ? rootManifest.version : lastTag.slice(1);
const range = lastTag === "" ? "HEAD" : `${lastTag}..HEAD`;
const titles = git("log", "--format=%s", range)
  .split("\n")
  .filter((title) => title !== "" && !title.startsWith("chore(release):"));
if (mode === "--beta") {
  console.log(`version=${betaVersion(current, titles, argument)}`);
  process.exit(0);
}
const version = nextVersion(current, titles);
if (version === null) {
  console.error(`release: nothing to release since ${lastTag || "the start"}`);
  process.exit(0);
}
if (git("tag", "--list", `v${version}`) !== "") throw new Error(`tag v${version} already exists`);

const dateFlag = process.argv.indexOf("--date");
const date = dateFlag === -1 ? new Date().toISOString().slice(0, 10) : process.argv[dateFlag + 1];
writeFileSync("CHANGELOG.md", cutChangelog(readFileSync("CHANGELOG.md", "utf8"), version, date));
writeVersions(version);
console.error(
  `release: ${current} → ${version} (${String(titles.length)} titles since ${lastTag || "the start"})`,
);
console.log(`version=${version}`);
