import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../../docs/" + path, import.meta.url), "utf8");

test("project requirements have matching acceptance checks and gates", () => {
  const rows = (path) =>
    read(path)
      .split("\n")
      .filter((row) => /^\| FR-(38[4-9]|39\d|40[0-3]) \|/.test(row))
      .map((row) => row.replace("(../diwan/", "(diwan/"));
  const requirements = rows("02-product-requirements.md");
  assert.deepEqual(requirements, rows("architecture/traceability.md"));
  assert.deepEqual(
    requirements.map((row) => row.split(" |")[0]),
    Array.from({ length: 20 }, (_, i) => "| FR-" + (384 + i)),
  );
});

test("each project view and feature has a distinct ID and a nonempty check", () => {
  for (const [file, prefix, count, width] of [
    ["registry", "PM-", 48, 2],
    ["operations", "PM-X", 12, 1],
  ]) {
    const rows = read("diwan/project-" + file + ".md")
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

test("project contracts keep gates, profile defaults, risk and scale coverage", () => {
  const rows = (file, title) =>
    read("diwan/" + file + ".md")
      .split("## " + title)[1]
      .split("\n## ")[0]
      .split("\n")
      .filter((line) => line.startsWith("| "))
      .slice(1);
  const profiles = rows("project-operations", "Six project profiles");
  assert.deepEqual(
    profiles.map((r) => r.split("|")[1].trim()),
    ["Personal", "Balanced", "Parallel", "Quality First", "Governed", "Autonomous"],
  );
  assert.deepEqual(profiles[1].split("|").slice(2, 6).map(Number), [5, 1, 2, 3]);
  const gates = rows("project-integration", "Twenty quality gates");
  assert.deepEqual(
    gates.map((r) => r.split("|")[1].trim()),
    Array.from({ length: 20 }, (_, i) => "GQ-" + String(i + 1).padStart(2, "0")),
  );
  for (const [file, title, count] of [
    ["projects", "Project model", 16],
    ["projects", "Workflow and board projections", 12],
    ["project-worktrees", "Lifecycle and pool", 9],
    ["project-conflicts", "Ten levels of overlap", 10],
    ["project-conflicts", "Resolution policy", 6],
    ["project-integration", "Seven recovery boundaries", 7],
    ["project-benchmarks", "Twenty objectives", 20],
    ["project-benchmarks", "Eighteen campaigns", 18],
    ["project-benchmarks", "Sixteen fault scenarios", 16],
  ])
    assert.equal(rows(file, title).length, count, title);
  const evidence = JSON.parse(
    read("diwan/project-integration.md").split("```json")[1].split("```")[0],
  );
  assert.equal(evidence.checks.security_review, "pending");
  assert.ok(evidence.acceptance_evidence.verified < evidence.acceptance_evidence.required);
  assert.equal(evidence.merge_eligible, false);
});
