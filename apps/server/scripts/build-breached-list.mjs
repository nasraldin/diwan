#!/usr/bin/env node
// Builds apps/server/data/breached-passwords.sha256.txt from the NCSC list.
//
// Usage: node apps/server/scripts/build-breached-list.mjs <path to 100k-most-used-passwords-NCSC.txt>
//
// Source:  SecLists, Passwords/Common-Credentials/100k-most-used-passwords-NCSC.txt
//          (UK NCSC, derived from Have I Been Pwned Pwned Passwords).
// Never commit the plaintext list: only the SHA-256 output is kept in the repository.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const SOURCE_SHA256 = "c2e5696882c603b76bb67a47ee970897e5a76fc4c3f5547abe3d0ca340c576e0";
const MIN_CODE_POINTS = 12;
const OUTPUT = new URL("../data/breached-passwords.sha256.txt", import.meta.url);

const input = process.argv[2];
if (!input) {
  console.error("usage: build-breached-list.mjs <list.txt>");
  process.exit(2);
}

const raw = readFileSync(input);
const actual = createHash("sha256").update(raw).digest("hex");
if (actual !== SOURCE_SHA256) {
  console.error(`source sha256 mismatch: expected ${SOURCE_SHA256}, got ${actual}`);
  process.exit(1);
}

const hashes = new Set();
for (const line of raw.toString("utf8").split(/\r?\n/)) {
  const entry = line.normalize("NFC");
  if (Array.from(entry).length >= MIN_CODE_POINTS) {
    hashes.add(createHash("sha256").update(entry, "utf8").digest("hex").toUpperCase());
  }
}

const header = [
  "# SHA-256 (uppercase hex) of the NCSC 100k most used passwords that are at least 12 code points after NFC.",
  "# Source: SecLists Passwords/Common-Credentials/100k-most-used-passwords-NCSC.txt",
  `# Source sha256: ${SOURCE_SHA256}`,
  "# Pwned Passwords by Troy Hunt (haveibeenpwned.com), CC BY 4.0",
  "# Rebuild: node apps/server/scripts/build-breached-list.mjs <path to the source list>",
];
/** Code-unit order: the same on every machine, whatever its locale. */
const byCodeUnit = (left, right) => {
  if (left < right) return -1;
  return left > right ? 1 : 0;
};

writeFileSync(OUTPUT, [...header, ...[...hashes].toSorted(byCodeUnit)].join("\n") + "\n");
console.log(`wrote ${String(hashes.size)} hashes`);
