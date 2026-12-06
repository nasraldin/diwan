#!/usr/bin/env node
// The release notes (DIW-927): the version's CHANGELOG.md section, a download table of the
// packages in <dir>, and the checksum file.
//
//   node scripts/release/notes.mjs <version> <owner/repo> <dir> > notes.md
import { readdirSync, readFileSync } from "node:fs";

import { assetFor, missingReleaseAssets, releaseNotes } from "./version.mjs";

const [version, repo, dir] = process.argv.slice(2);
if (!version || !repo || !dir) {
  console.error("usage: node scripts/release/notes.mjs <version> <owner/repo> <dir>");
  process.exit(2);
}
const order = [
  "macOS",
  "Windows",
  "Linux (AppImage)",
  "Linux (.deb)",
  "Node (macOS)",
  "Node (Windows)",
  "Node (Linux)",
];
const assets = readdirSync(dir)
  .map((name) => assetFor(name))
  .filter((asset) => asset !== null)
  .sort(
    (a, b) => order.indexOf(a.platform) - order.indexOf(b.platform) || a.arch.localeCompare(b.arch),
  );
const missing = missingReleaseAssets(assets);
if (missing.length > 0) throw new Error(`missing release packages: ${missing.join(", ")}`);
const wrongVersion = assets.find(({ name }) => !name.includes(`-${version}-`));
if (wrongVersion !== undefined) throw new Error(`unexpected package version: ${wrongVersion.name}`);
process.stdout.write(releaseNotes(readFileSync("CHANGELOG.md", "utf8"), version, repo, assets));
