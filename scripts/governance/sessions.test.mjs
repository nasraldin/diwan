import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../../docs/" + path, import.meta.url), "utf8");

test("session requirements have matching acceptance checks and gates", () => {
  const rows = (path) =>
    read(path)
      .split("\n")
      .filter((row) => /^\| FR-(36[4-9]|37\d|38[0-3]) \|/.test(row))
      .map((row) => row.replace("(../diwan/", "(diwan/"));
  const requirements = rows("02-product-requirements.md");
  assert.deepEqual(requirements, rows("architecture/traceability.md"));
  assert.deepEqual(
    requirements.map((row) => row.split(" |")[0]),
    Array.from({ length: 20 }, (_, i) => "| FR-" + (364 + i)),
  );
});

test("each session view and feature has a distinct ID and a nonempty check", () => {
  for (const [file, prefix, count, width] of [
    ["registry", "SES-", 48, 2],
    ["operations", "SES-X", 12, 1],
  ]) {
    const rows = read("diwan/session-" + file + ".md")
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

test("session profiles, permissions, recovery and qualification cover the accepted decision", () => {
  const rows = (file, title) =>
    read("diwan/" + file + ".md")
      .split("## " + title)[1]
      .split("\n## ")[0]
      .split("\n")
      .filter((line) => line.startsWith("| "))
      .slice(1);
  const profiles = rows("session-operations", "Six profiles");
  assert.deepEqual(
    profiles.map((row) => row.split("|")[1].trim()),
    ["Lightweight", "Balanced", "Persistent", "Collaborative", "Secure", "Ephemeral"],
  );
  assert.equal(rows("sessions", "Twelve session types").length, 12);
  assert.equal(rows("session-benchmarks", "Twenty objectives").length, 20);
  assert.equal(rows("session-benchmarks", "Seventeen campaigns").length, 17);
  assert.equal(rows("session-recovery", "Advertised recovery levels").length, 6);
  assert.equal(
    read("diwan/session-terminal.md")
      .split("| Permission | Enforcement |")[1]
      .split("\n\n")[0]
      .split("\n")
      .filter((s) => s.startsWith("| ")).length,
    14,
  );
  const checkpoint = JSON.parse(
    read("diwan/session-recovery.md").split("```json")[1].split("```")[0],
  );
  assert.equal(checkpoint.last_committed_sequence, 184392);
  assert.equal(checkpoint.lease_epoch, 17);
  assert.doesNotMatch(JSON.stringify(checkpoint), /password|secret|credential|token/i);
});
