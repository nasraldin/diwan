import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../../docs/" + path, import.meta.url), "utf8");

test("interaction requirements have matching acceptance checks and gates", () => {
  const rows = (path) =>
    read(path)
      .split("\n")
      .filter((row) => /^\| FR-(48[4-9]|49\d|50[0-3]) \|/.test(row))
      .map((row) => row.replace("(../diwan/", "(diwan/"));
  const requirements = rows("02-product-requirements.md");
  assert.deepEqual(requirements, rows("architecture/traceability.md"));
  assert.deepEqual(
    requirements.map((row) => row.split(" |")[0]),
    Array.from({ length: 20 }, (_, i) => "| FR-" + (484 + i)),
  );
});

test("each interaction view and feature has a distinct ID and a nonempty check", () => {
  for (const [file, prefix, count, width] of [
    ["registry", "INT-", 48, 2],
    ["operations", "INT-X", 12, 1],
  ]) {
    const rows = read("diwan/interaction-" + file + ".md")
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

test("interaction contracts keep profiles, limits and benchmark coverage", () => {
  const rows = (file, title) =>
    read("diwan/" + file + ".md")
      .split("## " + title)[1]
      .split("\n## ")[0]
      .split("\n")
      .filter((line) => line.startsWith("| "))
      .slice(1);
  assert.deepEqual(
    rows("interaction-operations", "Six profiles").map((r) => r.split("|")[1].trim()),
    [
      "Lightweight",
      "Adaptive",
      "Browser Intensive",
      "Desktop Automation",
      "Visual QA",
      "High Assurance",
    ],
  );
  assert.match(read("diwan/interaction-operations.md"), /interaction\.profile=adaptive/);
  for (const [file, title, count] of [
    ["interaction", "Routing order", 6],
    ["interaction-surfaces", "Eight browser modes", 8],
    ["interaction-surfaces", "Six desktop modes", 6],
    ["interaction-vision", "Twelve visual responsibilities", 12],
    ["interaction-authority", "Twenty-four scopes", 24],
    ["interaction-continuity", "Six interaction evidence levels", 6],
    ["interaction-benchmarks", "Twenty objectives", 20],
    ["interaction-benchmarks", "Seventeen campaigns", 17],
    ["interaction-benchmarks", "Release blockers", 8],
    ["interaction-benchmarks", "Twenty-four faults", 24],
  ])
    assert.equal(rows(file, title).length, count, title);
  assert.equal(
    new Set(rows("interaction-authority", "Twenty-four scopes").map((r) => r.split("|")[1].trim()))
      .size,
    24,
  );
  assert.match(read("diwan/interaction-authority.md"), /globally locked production Ask/);
});
