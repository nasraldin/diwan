import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../../docs/" + path, import.meta.url), "utf8");

test("recovery requirements have matching acceptance checks and gates", () => {
  const rows = (path) =>
    read(path)
      .split("\n")
      .filter((row) => /^\| FR-(30[4-9]|31\d|32[0-3]) \|/.test(row))
      .map((row) => row.replace("(../diwan/", "(diwan/"));
  const requirements = rows("02-product-requirements.md");
  assert.deepEqual(requirements, rows("architecture/traceability.md"));
  assert.deepEqual(
    requirements.map((row) => row.split(" |")[0]),
    Array.from({ length: 20 }, (_, i) => "| FR-" + (304 + i)),
  );
});

test("each recovery view and feature has a distinct ID and a nonempty check", () => {
  for (const [file, prefix, count, width] of [
    ["registry", "DR-", 48, 2],
    ["operations", "DR-X", 10, 1],
  ]) {
    const rows = read("diwan/recovery-" + file + ".md")
      .split("\n")
      .filter((row) => row.startsWith("| " + prefix))
      .map((row) =>
        row
          .split("|")
          .slice(1, -1)
          .map((cell) => cell.trim()),
      );
    assert.deepEqual(
      rows.map((row) => row[0]),
      Array.from({ length: count }, (_, i) => prefix + String(i + 1).padStart(width, "0")),
    );
    assert.equal(new Set(rows.map((row) => row[1])).size, count);
    assert.ok(rows.every((row) => row.length === 3 && row.every(Boolean)));
  }
});

test("recovery profiles match the lab and storage defaults retain their objectives", () => {
  const table = (file, header) =>
    read("diwan/" + file + ".md")
      .split(header)[1]
      .split("\n\n")[0]
      .split("\n")
      .slice(2)
      .map((line) =>
        line
          .split("|")
          .slice(1, -1)
          .map((value) => value.trim()),
      );
  const profiles = table("recovery-profiles", "| Profile | RPO |");
  const defaults = table("data-lifecycle", "| Deployment | Profile |");
  const selector = read("diwan/visuals/recovery.html")
    .split('<select id="profile">')[1]
    .split("</select>")[0];
  const names = Array.from(selector.matchAll(/<option[^>]*>([^<]+)<\/option>/g), (match) =>
    match[1].trim(),
  );
  assert.equal(new Set(names).size, 6);
  assert.deepEqual(
    names,
    profiles.map(([name]) => name),
  );
  assert.deepEqual(
    defaults.map(([, profile]) => profile),
    names.slice(1, 5),
  );
  for (const [, profile, rpo, rto] of defaults) {
    assert.deepEqual(profiles.find(([name]) => name === profile).slice(1, 3), [rpo, rto]);
  }
});
