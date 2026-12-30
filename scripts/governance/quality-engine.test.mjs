import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../../docs/" + path, import.meta.url), "utf8");

test("quality requirements have matching acceptance checks and gates", () => {
  const rows = (path) =>
    read(path)
      .split("\n")
      .filter((row) => /^\| FR-(42[4-9]|43\d|44[0-3]) \|/.test(row))
      .map((row) => row.replace("(../diwan/", "(diwan/"));
  const requirements = rows("02-product-requirements.md");
  assert.deepEqual(requirements, rows("architecture/traceability.md"));
  assert.deepEqual(
    requirements.map((row) => row.split(" |")[0]),
    Array.from({ length: 20 }, (_, i) => "| FR-" + (424 + i)),
  );
});

test("each quality view and feature has a distinct ID and a nonempty check", () => {
  for (const [file, prefix, count, width] of [
    ["registry", "QA-", 48, 2],
    ["operations", "QA-X", 12, 1],
  ]) {
    const rows = read("diwan/quality-" + file + ".md")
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

test("quality contracts keep profiles, limits and benchmark coverage", () => {
  const rows = (file, title) =>
    read("diwan/" + file + ".md")
      .split("## " + title)[1]
      .split("\n## ")[0]
      .split("\n")
      .filter((line) => line.startsWith("| "))
      .slice(1);
  assert.deepEqual(
    rows("quality-operations", "Six quality profiles").map((r) => r.split("|")[1].trim()),
    ["Fast Feedback", "Balanced", "Strict", "Performance Critical", "High Assurance", "Release"],
  );
  assert.match(read("diwan/quality-operations.md"), /quality\.profile=balanced/);
  for (const [file, title, count] of [
    ["quality", "Six verification levels", 6],
    ["quality-integrity", "Sixteen integrity checks", 16],
    ["quality-integrity", "Failure classification", 6],
    ["quality-regression", "Twelve regression categories", 12],
    ["quality-regression", "Six execution levels", 6],
    ["quality-review", "Sixteen specialties", 16],
    ["quality-benchmarks", "Fourteen objectives", 14],
    ["quality-benchmarks", "Sixteen campaigns", 16],
    ["quality-benchmarks", "Ten zero-tolerance outcomes", 10],
  ])
    assert.equal(rows(file, title).length, count, title);
  const gates = rows("project-integration", "Twenty quality gates");
  assert.equal(gates.length, 20);
  const lab = read("diwan/visuals/quality.html");
  for (const gate of gates) assert.ok(lab.includes(gate.split("|")[2].trim()), gate);
});
