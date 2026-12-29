import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../../docs/" + path, import.meta.url), "utf8");

test("ui requirements have matching acceptance checks and gates", () => {
  const rows = (path) =>
    read(path)
      .split("\n")
      .filter((row) => /^\| FR-(34[4-9]|35\d|36[0-3]) \|/.test(row))
      .map((row) => row.replace("(../diwan/", "(diwan/"));
  const requirements = rows("02-product-requirements.md");
  assert.deepEqual(requirements, rows("architecture/traceability.md"));
  assert.deepEqual(
    requirements.map((row) => row.split(" |")[0]),
    Array.from({ length: 20 }, (_, i) => "| FR-" + (344 + i)),
  );
});

test("each ui view and feature has a distinct ID and a nonempty check", () => {
  for (const [file, prefix, count, width] of [
    ["registry", "UI-", 48, 2],
    ["operations", "UI-X", 12, 1],
  ]) {
    const rows = read("diwan/ui-" + file + ".md")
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

test("workspace examples and design budgets agree with the decision", () => {
  const [style, widget] = Array.from(
    read("diwan/ui-packages.md").matchAll(/```json\n([\s\S]+?)\n```/g),
    (m) => JSON.parse(m[1]),
  );
  assert.equal(style.id, "personal.saha");
  assert.equal(style.fallback, "builtin.majlis");
  assert.equal(style.root.weights.length, style.root.children.length);
  assert.equal(
    style.root.weights.reduce((a, b) => a + b),
    100,
  );
  assert.equal(widget.lifecycle, "visible-only");
  assert.equal(widget.refresh, "event-driven");
  const size = (name, heading) =>
    read("diwan/ui-" + name + ".md")
      .split("## " + heading)[1]
      .split("\n## ")[0]
      .split("\n")
      .filter((line) => line.startsWith("| ")).length - 1;
  assert.equal(size("design", "Sixteen layout primitives"), 16);
  assert.equal(size("benchmarks", "Sixteen objectives"), 16);
  assert.equal(size("benchmarks", "Thirteen scale campaigns"), 13);
  assert.equal(size("benchmarks", "Eighteen release checks") * 2, 18);
});
