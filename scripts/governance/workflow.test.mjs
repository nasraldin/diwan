import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../../docs/" + path, import.meta.url), "utf8");

test("workflow requirements have matching acceptance checks and gates", () => {
  const rows = (path) =>
    read(path)
      .split("\n")
      .filter((row) => /^\| FR-(50[4-9]|51\d|52[0-3]) \|/.test(row))
      .map((row) => row.replace("(../diwan/", "(diwan/"));
  const requirements = rows("02-product-requirements.md");
  assert.deepEqual(requirements, rows("architecture/traceability.md"));
  assert.deepEqual(
    requirements.map((row) => row.split(" |")[0]),
    Array.from({ length: 20 }, (_, i) => "| FR-" + (504 + i)),
  );
});

test("each workflow view and feature has a distinct ID and a nonempty check", () => {
  for (const [file, prefix, count, width] of [
    ["registry", "WF-", 48, 2],
    ["operations", "WF-X", 12, 1],
  ]) {
    const rows = read("diwan/workflow-" + file + ".md")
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

test("workflow contracts keep profiles, limits and benchmark coverage", () => {
  const rows = (file, title) =>
    read("diwan/" + file + ".md")
      .split("## " + title)[1]
      .split("\n## ")[0]
      .split("\n")
      .filter((line) => line.startsWith("| "))
      .slice(1);
  assert.deepEqual(
    rows("workflow-operations", "Six profiles").map((r) => r.split("|")[1].trim()),
    [
      "Lightweight",
      "Adaptive",
      "High Throughput",
      "Long Running",
      "Cost Optimized",
      "Mission Critical",
    ],
  );
  assert.match(read("diwan/workflow-operations.md"), /workflow\.profile=adaptive/);
  for (const [file, title, count] of [
    ["workflows", "Ownership", 10],
    ["workflow-authoring", "Sixteen node groups", 16],
    ["workflow-events", "Twenty-four triggers", 24],
    ["workflow-scheduling", "Twelve schedule types", 12],
    ["workflow-scheduling", "Six overlap policies", 6],
    ["workflow-recovery", "Four identities", 4],
    ["workflow-authority", "Twenty-four scopes", 24],
    ["workflow-benchmarks", "Twenty-one objectives", 21],
    ["workflow-benchmarks", "Eighteen campaigns", 18],
    ["workflow-benchmarks", "Twenty-four injected failures", 24],
  ])
    assert.equal(rows(file, title).length, count, title);
  assert.equal(
    new Set(rows("workflow-authority", "Twenty-four scopes").map((r) => r.split("|")[1].trim()))
      .size,
    24,
  );
  assert.equal(
    rows("workflow-benchmarks", "Backend experiment").reduce(
      (sum, r) => sum + parseInt(r.split("|")[2], 10),
      0,
    ),
    100,
  );
  assert.match(read("diwan/workflow-authority.md"), /globally locked production Ask/);
});
