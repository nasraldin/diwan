#!/usr/bin/env node
// Validate the clean package directory before adding checksums or SBOMs.
// node scripts/release/notes.mjs <version> <owner/repo> <dir> [manifest] > notes.md
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import brand from "../../config/brand.json" with { type: "json" };

import { releaseAssets, releaseNotes } from "./version.mjs";

const [version, repo, dir, manifest] = process.argv.slice(2);
if (!version || !repo || !dir) {
  console.error("usage: node scripts/release/notes.mjs <version> <owner/repo> <dir> [manifest]");
  process.exit(2);
}

const assets = releaseAssets(version);
const names = new Set(assets.map(({ name }) => name));
const missing = new Set(names);
for (const entry of readdirSync(dir, { withFileTypes: true })) {
  if (!entry.isFile() || !missing.delete(entry.name)) {
    throw new Error(`unexpected release file or package version: ${entry.name}`);
  }
}
if (missing.size) throw new Error(`missing release packages: ${[...missing].join(", ")}`);

// The Ubuntu publisher lists archive members without extracting or executing them.
for (const name of names) {
  const zip = name.endsWith(".zip");
  if (!zip && !name.endsWith(".tar.gz")) continue;
  const path = join(dir, name);
  const list = (command, flag) => execFileSync(command, [flag, path], { encoding: "utf8" });
  const members = zip ? list("zipinfo", "-1") : list("tar", "-tzf");
  const details = zip ? list("zipinfo", "-l") : list("tar", "-tvzf");
  const expected = zip ? brand.slug + ".exe" : brand.slug;
  if (members !== expected + "\n" || !/^-/m.test(details)) {
    throw new Error(`expected one regular file named ${expected} in ${name}`);
  }
}
if (manifest) writeFileSync(manifest, [...names].join("\n") + "\n", { flag: "wx" });
process.stdout.write(releaseNotes(readFileSync("CHANGELOG.md", "utf8"), version, repo, assets));
