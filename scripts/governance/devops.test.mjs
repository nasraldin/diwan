import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../../docs/" + path, import.meta.url), "utf8");

test("devops requirements have matching acceptance checks and gates", () => {
  const rows = (path) =>
    read(path)
      .split("\n")
      .filter((row) => /^\| FR-(44[4-9]|45\d|46[0-3]) \|/.test(row))
      .map((row) => row.replace("(../diwan/", "(diwan/"));
  const requirements = rows("02-product-requirements.md");
  assert.deepEqual(requirements, rows("architecture/traceability.md"));
  assert.deepEqual(
    requirements.map((row) => row.split(" |")[0]),
    Array.from({ length: 20 }, (_, i) => "| FR-" + (444 + i)),
  );
});

test("each devops view and feature has a distinct ID and a nonempty check", () => {
  for (const [file, prefix, count, width] of [
    ["registry", "CD-", 48, 2],
    ["operations", "CD-X", 12, 1],
  ]) {
    const rows = read("diwan/devops-" + file + ".md")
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

test("devops contracts keep profiles, limits and benchmark coverage", () => {
  const rows = (file, title) =>
    read("diwan/" + file + ".md")
      .split("## " + title)[1]
      .split("\n## ")[0]
      .split("\n")
      .filter((line) => line.startsWith("| "))
      .slice(1);
  assert.deepEqual(
    rows("devops-operations", "Six deployment profiles").map((r) => r.split("|")[1].trim()),
    [
      "Personal",
      "Balanced",
      "GitOps",
      "Continuous Delivery",
      "Enterprise Controlled",
      "Mission Critical",
    ],
  );
  assert.match(read("diwan/devops-operations.md"), /deployment\.profile=balanced/);
  for (const [file, title, count] of [
    ["devops", "Eighteen modules", 18],
    ["devops", "Twelve environment types", 12],
    ["devops-authority", "Seventeen operation scopes", 17],
    ["devops-recovery", "Ten deployment strategies", 10],
    ["devops-recovery", "Seven health layers", 7],
    ["devops-recovery", "Ten recovery types", 10],
    ["devops-recovery", "Six migration classes", 6],
    ["devops-benchmarks", "Seventeen objectives", 17],
    ["devops-benchmarks", "Seventeen campaigns", 17],
    ["devops-benchmarks", "Eighteen fault scenarios", 18],
  ])
    assert.equal(rows(file, title).length, count, title);
  assert.match(read("diwan/devops-pipelines.md"), /environment: production\s+approval: required/);
  assert.match(read("diwan/devops-authority.md"), /globally locked Ask/);
});
