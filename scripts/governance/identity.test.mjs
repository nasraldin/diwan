import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../../docs/" + path, import.meta.url), "utf8");

test("identity requirements have matching acceptance checks and gates", () => {
  const rows = (path) =>
    read(path)
      .split("\n")
      .filter((row) => /^\| FR-(32[4-9]|33\d|34[0-3]) \|/.test(row))
      .map((row) => row.replace("(../diwan/", "(diwan/"));
  const requirements = rows("02-product-requirements.md");
  assert.deepEqual(requirements, rows("architecture/traceability.md"));
  assert.deepEqual(
    requirements.map((row) => row.split(" |")[0]),
    Array.from({ length: 20 }, (_, i) => "| FR-" + (324 + i)),
  );
});

test("each identity view and feature has a distinct ID and a nonempty check", () => {
  for (const [file, prefix, count, width] of [
    ["registry", "IAM-", 48, 2],
    ["operations", "IAM-X", 10, 1],
  ]) {
    const rows = read("diwan/identity-" + file + ".md")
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

test("identity contracts retain ownership forms, sharing modes and installation role separation", () => {
  const column = (file, header) =>
    read("diwan/identity-" + file + ".md")
      .split(header)[1]
      .split("\n\n")[0]
      .split("\n")
      .slice(2)
      .map((row) => row.split("|")[1].trim());
  assert.deepEqual(column("sharing", "| Form |"), [
    "Personal Agent",
    "Organization Agent",
    "Project Agent",
    "Shared Agent Template",
  ]);
  const modes = column("sharing", "| Mode |");
  assert.equal(modes[0], "Capability Only");
  assert.equal(new Set(modes).size, 10);
  const templates = column("administration", "| Template |");
  assert.equal(new Set(templates).size, 15);
  for (const role of ["Owner", "Admin", "Member", "Viewer"]) {
    assert.ok(!templates.includes(role));
  }
});
