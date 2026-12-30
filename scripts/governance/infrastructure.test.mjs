import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../../docs/" + path, import.meta.url), "utf8");

test("infrastructure requirements have matching acceptance checks and gates", () => {
  const rows = (path) =>
    read(path)
      .split("\n")
      .filter((row) => /^\| FR-(46[4-9]|47\d|48[0-3]) \|/.test(row))
      .map((row) => row.replace("(../diwan/", "(diwan/"));
  const requirements = rows("02-product-requirements.md");
  assert.deepEqual(requirements, rows("architecture/traceability.md"));
  assert.deepEqual(
    requirements.map((row) => row.split(" |")[0]),
    Array.from({ length: 20 }, (_, i) => "| FR-" + (464 + i)),
  );
});

test("each infrastructure view and feature has a distinct ID and a nonempty check", () => {
  for (const [file, prefix, count, width] of [
    ["registry", "INF-", 48, 2],
    ["operations", "INF-X", 12, 1],
  ]) {
    const rows = read("diwan/infrastructure-" + file + ".md")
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

test("infrastructure contracts keep profiles, limits and benchmark coverage", () => {
  const rows = (file, title) =>
    read("diwan/" + file + ".md")
      .split("## " + title)[1]
      .split("\n## ")[0]
      .split("\n")
      .filter((line) => line.startsWith("| "))
      .slice(1);
  assert.deepEqual(
    rows("infrastructure-operations", "Six infrastructure profiles").map((r) =>
      r.split("|")[1].trim(),
    ),
    ["Lightweight", "Adaptive", "Homelab", "Kubernetes", "Multi-Cloud", "Mission Critical"],
  );
  assert.match(read("diwan/infrastructure-operations.md"), /infrastructure\.profile=adaptive/);
  for (const [file, title, count] of [
    ["infrastructure", "Twenty-four modules", 24],
    ["infrastructure-intelligence", "Twelve forecasts", 12],
    ["infrastructure-authority", "Six operating modes", 6],
    ["infrastructure-authority", "Sixteen operation scopes", 16],
    ["infrastructure-benchmarks", "Twenty-one objectives", 21],
    ["infrastructure-benchmarks", "Eighteen campaigns", 18],
    ["infrastructure-benchmarks", "Twenty fault scenarios", 20],
  ])
    assert.equal(rows(file, title).length, count, title);
  assert.match(read("diwan/infrastructure-authority.md"), /globally locked Ask/);
});
