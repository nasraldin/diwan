import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../../docs/" + path, import.meta.url), "utf8");

test("environment requirements have matching acceptance checks and gates", () => {
  const rows = (path) =>
    read(path)
      .split("\n")
      .filter((row) => /^\| FR-(40[4-9]|41\d|42[0-3]) \|/.test(row))
      .map((row) => row.replace("(../diwan/", "(diwan/"));
  const requirements = rows("02-product-requirements.md");
  assert.deepEqual(requirements, rows("architecture/traceability.md"));
  assert.deepEqual(
    requirements.map((row) => row.split(" |")[0]),
    Array.from({ length: 20 }, (_, i) => "| FR-" + (404 + i)),
  );
});

test("each environment view and feature has a distinct ID and a nonempty check", () => {
  for (const [file, prefix, count, width] of [
    ["registry", "ENV-", 48, 2],
    ["operations", "ENV-X", 12, 1],
  ]) {
    const rows = read("diwan/environment-" + file + ".md")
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

test("environment contracts keep profiles, limits and benchmark coverage", () => {
  const rows = (file, title) =>
    read("diwan/" + file + ".md")
      .split("## " + title)[1]
      .split("\n## ")[0]
      .split("\n")
      .filter((line) => line.startsWith("| "))
      .slice(1);
  assert.deepEqual(
    rows("environment-operations", "Six environment profiles").map((r) => r.split("|")[1].trim()),
    ["Lightweight", "Adaptive", "Persistent", "Disposable", "Prewarmed", "Remote First"],
  );
  assert.match(read("diwan/environment-operations.md"), /environment\.profile=adaptive/);
  for (const [file, title, count] of [
    ["provisioning", "Ten caches", 10],
    ["resources", "Six service modes", 6],
    ["resources", "Eight network modes", 8],
    ["continuity", "Four transfer modes", 4],
    ["benchmarks", "Twenty-two objectives", 22],
    ["benchmarks", "Eighteen campaigns", 18],
    ["benchmarks", "Twenty faults", 20],
  ])
    assert.equal(rows("environment-" + file, title).length, count, title);
});
