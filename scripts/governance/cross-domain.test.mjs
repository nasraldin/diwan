import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const root = new URL("../../", import.meta.url);
const read = (file) => readFileSync(new URL(file, root), "utf8");
const rows = (file, prefix) =>
  read(file)
    .split("\n")
    .filter((line) => line.startsWith("| " + prefix));
const pad = (n) => String(n).padStart(2, "0");

test("each cross-domain decision has a tracker entry, matching requirement, proof and delivery task", () => {
  const tracker = rows("ARCHITECTURE_REVIEW_TRACKER.md", "R");
  const requirements = rows("docs/02-product-requirements.md", "FR-");
  const trace = rows("docs/architecture/traceability.md", "FR-");
  const roadmap = rows("docs/15-roadmap-and-tasks.md", "DIW-");
  const instructions = read("AGENTS.md");
  const topics = ["intelligence", "tools", "connections", "clients", "governance", "integration"];
  for (const [index, topic] of topics.entries()) {
    const file = "review-" + topic + ".md";
    const page = read("docs/diwan/" + file);
    const adr = "docs/adr/00" + (56 + index) + "-" + file;
    assert.ok(instructions.includes(adr), adr);
    assert.ok(read(adr).includes(file), adr);
    assert.ok(
      roadmap.some(
        (line) => line.startsWith("| DIW-" + (1035 + index) + " |") && line.includes(file),
      ),
      file,
    );
    for (let i = 1; i <= 10; i++) {
      const id = 10 * index + i;
      const tag = "P" + pad(id);
      const review = "R" + (58 + id);
      const fr = "FR-" + (523 + id);
      const path = "diwan/" + file + "#" + tag.toLowerCase();
      const entry = tracker.filter((line) => line.startsWith("| " + review + " |"));
      assert.equal(entry.length, 1, review);
      assert.ok(entry[0].includes(path) && entry[0].includes(adr), tag);
      const requirement = requirements.filter((line) => line.startsWith("| " + fr + " |"));
      assert.equal(requirement.length, 1, fr);
      assert.ok(requirement[0].includes(path), fr);
      assert.deepEqual(
        trace.filter((line) => line.startsWith("| " + fr + " |")),
        [requirement[0].replace("(diwan/", "(../diwan/")],
      );
      const section = page.split("\n## " + tag + "\n");
      assert.equal(section.length, 2, tag);
      const content = section[1].split("\n## ")[0];
      assert.ok(
        content.includes(
          review + " · " + fr + " · " + requirement[0].split(" | ")[3].split(" ")[0],
        ),
        fr,
      );
      for (const field of [
        "Registry links",
        "Fixture fields",
        "Failure and recovery",
        "Additional test",
      ]) {
        assert.ok(content.includes("**" + field + ".**"), tag + " " + field);
      }
      assert.ok(content.includes("**Acceptance.** " + requirement[0].split(" | ")[2]), fr);
    }
  }
});

test("every repeated registry label has a current ownership disposition", () => {
  const names = new Map();
  const ids = new Set();
  function record(id, name) {
    assert.ok(!ids.has(id), id);
    ids.add(id);
    const key = name.trim().toLowerCase();
    if (!names.has(key)) names.set(key, []);
    names.get(key).push(id);
  }
  for (const line of rows("docs/diwan/registries.md", "")) {
    const match = /^\| (SEC|M|A|S)(\d+)–(\d+) · [^|]+ \| (.+) \|$/.exec(line);
    if (!match) continue;
    const [, prefix, start, end, list] = match;
    const entries = list.split(", ");
    assert.equal(entries.length, Number(end) - Number(start) + 1);
    entries.forEach((name, index) => record(prefix + pad(Number(start) + index), name));
  }
  for (const file of readdirSync(new URL("docs/diwan/", root)).filter((name) =>
    name.endsWith("-registry.md"),
  )) {
    for (const line of rows("docs/diwan/" + file, "")) {
      const [, id, name] = line.split("|").map((cell) => cell.trim());
      if (/^[A-Z]+-\d+$/.test(id)) record(id, name);
    }
  }
  assert.equal(ids.size, 1056);
  const repeated = [...names]
    .filter(([, list]) => list.length > 1)
    .map(([key, list]) => [key, list.sort().join(", ")])
    .sort();
  const matrix = rows("docs/diwan/review-ownership.md", "")
    .slice(1)
    .map((line) => {
      const [, key, list, rule] = line.split("|").map((cell) => cell.trim());
      assert.ok(rule, key);
      return [key, list];
    });
  assert.deepEqual(matrix.sort(), repeated);
});
