import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const tracker = read("ARCHITECTURE_REVIEW_TRACKER.md");
const requirements = read("docs/02-product-requirements.md");
const trace = read("docs/architecture/traceability.md");
const delivery = read("docs/diwan/delivery.md");
const ownership = read("docs/diwan/review-ownership.md");
const storage = read("docs/diwan/storage.md");
const system = read("docs/diwan/system.md");
const roadmap = read("docs/15-roadmap-and-tasks.md");

function cells(line) {
  return line
    .split("|")
    .slice(1, -1)
    .map((value) => value.trim());
}

function table(text, header) {
  const start = text.split("\n" + header);
  assert.equal(start.length, 2, "Missing or repeated table " + header);
  return start[1].split("\n\n")[0].split("\n").slice(2).map(cells);
}

// Keep historical IDs stable. Future reviews can append rows without changing these floors.
function numbered(text, prefix, first, last, columns = 4) {
  const records = text
    .split("\n")
    .filter((line) => line.startsWith("| " + prefix))
    .map(cells)
    .filter(([id]) => {
      const number = Number(id.slice(prefix.length));
      return number >= first && (columns === 4 || number <= last);
    });
  for (let i = 0; i < Math.max(records.length, last - first + 1); i++) {
    const id = prefix + String(first + i).padStart(2, "0");
    assert.equal(records[i]?.[0], id, "Missing or out-of-order " + id);
    assert.ok(records[i].length === columns && records[i].every(Boolean), "Incomplete " + id);
  }
  return records;
}

function verifyReviews(text) {
  for (const [id, subject, , decision] of numbered(text, "R", 1, 118)) {
    assert.match(subject, /\]\([^)]+\)/, id);
    if (decision.startsWith("DIW-")) assert.ok(roadmap.includes("| " + decision + " |"), id);
    else assert.match(decision, /\[ADR-(\d{4})\]\(docs\/adr\/\1-/, id);
  }
}

function verifyRequirements(prd, map) {
  // The original three-column table continues to define FR-64 through FR-119.
  numbered(prd, "FR-", 64, 119, 3);
  const current = (text) => numbered(text, "FR-", 120, 583);
  const rows = current(prd);
  const traced = current(map.replaceAll("(../diwan/", "(diwan/"));
  assert.equal(rows.length, traced.length);
  for (const [i, row] of rows.entries()) {
    const [id, link, , gates] = row;
    assert.deepEqual(traced[i], row, id + " differs in requirements and traceability");
    assert.match(link, /\]\(diwan\/[^)]+\)/, id);
    assert.match(gates, /^G[0-6](?:(?:, |–)G[0-6])*$/, id);
  }
  // FR-84 predates the gate column in the product requirements.
  for (const text of [prd, map]) {
    const graph = text.match(/^\| FR-84 \|.*$/gm);
    assert.equal(graph?.length, 1, "FR-84");
    assert.ok(graph[0].includes("diwan/graph.md"), "FR-84");
    if (text === map) assert.equal(cells(graph[0])[3], "G1, G5", "FR-84 gates");
  }
}

// This is the approved dependency graph, including the parallel G1/G2 and G4/G5 branches.
// Checking the exact predecessor sets rejects both cycles and silently dropped prerequisites.
function verifyGates(text) {
  const rows = table(
    text,
    text.includes("| Gate | Depends on |") ? "| Gate | Depends on |" : "| Gate | Prerequisite |",
  );
  const dependencies = ["DIW-1016", "G0", "G0", "G1", "G3", "G3", "G2,G4,G5"];
  assert.equal(rows.length, dependencies.length);
  for (const [i, [label, prerequisites, proof, reversal]] of rows.entries()) {
    const gate = "G" + i;
    assert.equal(label.split(" ")[0], gate);
    assert.ok(proof && reversal, gate + " needs evidence and rollback");
    const edges = prerequisites.match(/\b(?:G\d+|DIW-\d+)\b/g) ?? [];
    assert.equal(edges.sort().join(","), dependencies[i], gate + " prerequisites");
    if (gate === "G2") assert.match(prerequisites, /stable (?:view contract|projections)/);
  }
}

test("all review IDs and requirements resolve and match the current gate graph", () => {
  verifyReviews(tracker);
  verifyRequirements(requirements, trace);
  verifyGates(delivery);
  verifyGates(read("docs/diwan/review-integration.md"));
});

test("missing early rows, an invented gate, a cycle and a missing branch fail review", () => {
  assert.throws(() => verifyReviews(tracker.replace(/^\| R01 \|.*$/m, "")), /R01/);
  assert.throws(
    () => verifyRequirements(requirements.replace(/^\| FR-120 \|.*$/m, ""), trace),
    /FR-120/,
  );
  const invalid = (page) => page.replace(/^(\| FR-120 \|.*\| )G.*$/m, "$1G7 |");
  assert.throws(() => verifyRequirements(invalid(requirements), invalid(trace)), /FR-120/);
  assert.throws(
    () => verifyGates(delivery.replace(/(\| G1 · [^|]+\| )G0/, "$1G6")),
    /G1 prerequisites/,
  );
  assert.throws(() => verifyGates(delivery.replace("G2, G4, G5", "G2, G4")), /G6 prerequisites/);
});

const records = [
  ["Task", /\btasks?\b/i],
  ["Dependency", /\bdependenc(?:y|ies)\b/i],
  ["Plan", /\bplans?\b/i],
  ["Approval", /\bapprovals?\b/i],
  ["Execution lease", /\b(?:execution )?leases?\b/i],
  ["Assignment", /\bassignments?\b/i],
  ["Checkpoint", /\bcheckpoints?\b/i],
  ["Attempt", /\battempts?\b/i],
];

function verifyWriters(matrix, storagePage, systemPage) {
  const writers = table(matrix, "| Record | Writer |");
  const views = table(matrix, "| Shared label | View IDs |");
  for (const record of ["Task", "Dependency", "Execution lease", "Checkpoint"]) {
    const link = views.find(([name]) => name === record.toLowerCase())?.[2];
    assert.equal(link, "[" + record + "](#record-writers)", record + " must reference its writer");
  }
  const stores = table(storagePage, "| Domain | Responsible owner |");
  const components = table(systemPage, "| Boundary | Owns |");
  for (const [name, pattern] of records) {
    const canonical = writers.filter(([key]) => key === name);
    assert.equal(canonical.length, 1, name + " needs one writer");
    const [record] = canonical;
    assert.ok(record.length === 2 && record[1], name);
    for (const [source, rows, owner, field] of [
      ["storage", stores, 1, 2],
      ["system", components, 0, 1],
    ]) {
      const declared = rows.filter((row) => pattern.test(row[field])).map((row) => row[owner]);
      assert.deepEqual(declared, [record[1]], source + " writer mismatch for " + name);
    }
  }
}

test("the owner matrix, storage and component boundaries agree on one writer", () => {
  verifyWriters(ownership, storage, system);
  const twoWriters = ownership.replace(
    "[Execution lease](#record-writers)",
    "Runtime and scheduler both write the lease.",
  );
  assert.throws(
    () => verifyWriters(twoWriters, storage, system),
    /Execution lease must reference its writer/,
  );
  const oldOwner = storage.replace(
    "| Work management | Project core |",
    "| Work management | Supervisor |",
  );
  assert.throws(
    () => verifyWriters(ownership, oldOwner, system),
    /storage writer mismatch for Task/,
  );
  const conflict = ownership.replace("| Task | Project core |", "| Task | Supervisor |");
  assert.throws(() => verifyWriters(conflict, storage, system), /writer mismatch for Task/);
  const duplicate = system.replace(
    "| Client |",
    "| Rogue | Tasks | Writes to a second store |\n| Client |",
  );
  assert.throws(() => verifyWriters(ownership, storage, duplicate), /writer mismatch for Task/);
});

// A view and an operator capability each need a stable identity and an observable check.
for (const [domain, code, features] of [
  ["resource", "RM", 10],
  ["storage", "DS", 10],
  ["ai", "AI", 10],
  ["extension", "EXT", 10],
  ["network", "NET", 10],
  ["reliability", "OBS", 10],
  ["distribution", "DIST", 10],
  ["recovery", "DR", 10],
  ["identity", "IAM", 10],
  ["ui", "UI", 12],
  ["session", "SES", 12],
  ["project", "PM", 12],
  ["environment", "ENV", 12],
  ["quality", "QA", 12],
  ["devops", "CD", 12],
  ["infrastructure", "INF", 12],
  ["interaction", "INT", 12],
  ["workflow", "WF", 12],
]) {
  test(domain + " registry views and features have distinct IDs, names and checks", () => {
    for (const [file, prefix, count, width] of [
      ["registry", code + "-", 48, 2],
      ["operations", code + "-X", features, 1],
    ]) {
      const rows = read("docs/diwan/" + domain + "-" + file + ".md")
        .split("\n")
        .filter((row) => row.startsWith("| " + prefix))
        .map(cells);
      assert.deepEqual(
        rows.map(([id]) => id),
        Array.from({ length: count }, (_, i) => prefix + String(i + 1).padStart(width, "0")),
      );
      assert.equal(new Set(rows.map(([, name]) => name)).size, count);
      const columns = domain === "resource" && file === "registry" ? 4 : 3;
      assert.ok(rows.every((row) => row.length === columns && row.every(Boolean)));
    }
  });
}
