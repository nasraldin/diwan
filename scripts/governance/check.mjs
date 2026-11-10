#!/usr/bin/env node
/**
 * Repository governance checks (docs/engineering/agent-governance.md §6). No dependencies, so it
 * runs before `pnpm install`. Prints every problem and exits 1 if there is any.
 *
 *   node scripts/governance/check.mjs
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { validatePolicy } from "./policy.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (path) => readFileSync(join(root, path), "utf8");

/** Every file Git would commit: tracked, plus new files that are not ignored. */
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\n")
  .filter((path) => path.length > 0 && existsSync(join(root, path)));
const markdown = files.filter((path) => path.endsWith(".md") || path.endsWith(".mdc"));

const problems = [];
const report = (path, message) => problems.push(`${path}: ${message}`);

/** The lines of a Markdown file outside fenced code blocks, with their line numbers. */
function prose(text) {
  const lines = [];
  let fence = null;
  text.split("\n").forEach((line, index) => {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line);
    if (marker !== null) {
      if (fence === null) fence = marker[1][0];
      else if (marker[1][0] === fence) fence = null;
      return;
    }
    if (fence === null) lines.push({ line: line.replace(/`[^`]*`/g, ""), number: index + 1 });
  });
  return lines;
}

// 1. One instruction source: every agent adapter is short and points at AGENTS.md.
const ADAPTERS = [
  "CLAUDE.md",
  "GEMINI.md",
  ".github/copilot-instructions.md",
  ".cursor/rules/diwan.mdc",
];
if (!existsSync(join(root, "AGENTS.md"))) report("AGENTS.md", "is missing");
for (const adapter of ADAPTERS) {
  if (!existsSync(join(root, adapter))) {
    report(adapter, "is missing");
    continue;
  }
  const text = read(adapter);
  if (!text.includes("AGENTS.md")) report(adapter, "must point at AGENTS.md");
  if (text.split("\n").length > 40) {
    report(adapter, "is longer than 40 lines; shared rules belong in AGENTS.md");
  }
}

// 2. Instruction files name only root scripts that exist.
const scripts = new Set(Object.keys(JSON.parse(read("package.json")).scripts ?? {}));
const PNPM_COMMANDS = new Set(["install", "add", "exec", "dlx", "run", "why", "outdated", "audit"]);
for (const path of ["AGENTS.md", ...ADAPTERS, "CONTRIBUTING.md", "docs/prompts/agent-session.md"]) {
  if (!existsSync(join(root, path))) continue;
  for (const [, name] of read(path).matchAll(/`pnpm ([a-z][a-z0-9:-]*)/g)) {
    if (!scripts.has(name) && !PNPM_COMMANDS.has(name)) {
      report(path, `names \`pnpm ${name}\`, which is not a root script`);
    }
  }
}

// 3. The model policy is valid and fails closed.
try {
  for (const problem of validatePolicy(JSON.parse(read("config/agent-policy.json")))) {
    report("config/agent-policy.json", problem);
  }
} catch (error) {
  report("config/agent-policy.json", `cannot be read: ${error.message}`);
}

// 4. Local Markdown links point at files that exist.
for (const path of markdown) {
  for (const { line, number } of prose(read(path))) {
    for (const [, raw] of line.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith("#")) continue;
      const target = decodeURIComponent(raw.split("#")[0].split("?")[0]);
      if (target.length === 0) continue;
      const resolved = target.startsWith("/")
        ? target.slice(1)
        : posix.normalize(posix.join(posix.dirname(path), target));
      if (!existsSync(join(root, resolved))) report(`${path}:${number}`, `broken link ${raw}`);
    }
  }
}

// 5. Every Mermaid block starts with a diagram type Mermaid knows.
const MERMAID = new Set(
  (
    "flowchart graph sequenceDiagram classDiagram stateDiagram stateDiagram-v2 erDiagram journey " +
    "gantt pie quadrantChart requirementDiagram gitGraph C4Context C4Container C4Component " +
    "C4Dynamic C4Deployment mindmap timeline sankey-beta xychart-beta block-beta packet-beta " +
    "architecture-beta kanban"
  ).split(" "),
);
for (const path of markdown) {
  const lines = read(path).split("\n");
  lines.forEach((line, index) => {
    if (!/^\s*```mermaid\s*$/.test(line)) return;
    let next = index + 1;
    if (lines[next]?.trim() === "---") {
      next += 1;
      while (next < lines.length && lines[next].trim() !== "---") next += 1;
      next += 1;
    }
    while (next < lines.length && /^\s*(%%.*)?$/.test(lines[next])) next += 1;
    const type = lines[next]?.trim().split(/\s+/)[0] ?? "";
    if (!MERMAID.has(type)) report(`${path}:${index + 1}`, `Mermaid block starts with "${type}"`);
    const end = lines.findIndex((candidate, at) => at > index && /^\s*```\s*$/.test(candidate));
    if (end === -1) report(`${path}:${index + 1}`, "Mermaid block is not closed");
    // These diagrams read `;` as a line break, so a label with one silently becomes stray nodes.
    if (end !== -1 && /^(stateDiagram|stateDiagram-v2|sequenceDiagram)$/.test(type)) {
      for (let at = next + 1; at < end; at += 1) {
        if (lines[at].includes(";")) report(`${path}:${at + 1}`, `";" splits this ${type} line`);
      }
    }
  });
}

// 6. The architecture index lists every diagram page.
const INDEX = "docs/architecture/README.md";
if (existsSync(join(root, INDEX))) {
  const index = read(INDEX);
  for (const path of files.filter((file) => /^docs\/architecture\/[^/]+\.md$/.test(file))) {
    const name = relative("docs/architecture", path);
    if (name !== "README.md" && !index.includes(`](${name}`))
      report(INDEX, `does not list ${name}`);
  }
} else {
  report(INDEX, "is missing");
}

// 7. The platform plan is a complete, acyclic graph that matches the docs/15 backlog.
const PLANS = "docs/superpowers/plans/2026-11-10-platform-expansion";
const tasks = new Map();
for (const path of files.filter(
  (file) => file.startsWith(`${PLANS}/`) && /\/\d\d-[^/]+\.md$/.test(file),
)) {
  const sections = read(path)
    .split(/^## (?=P\d\d:)/m)
    .slice(1);
  for (const section of sections) {
    const id = section.slice(0, 3);
    const key = /\*\*Task key:\*\* (DIW-\d+)/.exec(section)?.[1];
    const depends = /\*\*Depends on:\*\*(.*)/.exec(section)?.[1] ?? "";
    if (tasks.has(id)) report(path, `${id} is defined twice`);
    if (key === undefined) report(path, `${id} has no task key`);
    tasks.set(id, { path, key, depends: [...new Set(depends.match(/P\d\d/g) ?? [])] });
  }
}
const backlog = new Map(
  [...read("docs/15-roadmap-and-tasks.md").matchAll(/^\| (DIW-7\d\d) \|[^\n]*?\[(P\d\d)\]/gm)].map(
    ([, key, id]) => [id, key],
  ),
);
for (const [id, task] of tasks) {
  if (backlog.get(id) !== task.key) {
    report(
      "docs/15-roadmap-and-tasks.md",
      `backlog maps ${id} to ${backlog.get(id)}, plan says ${task.key}`,
    );
  }
  for (const dependency of task.depends) {
    if (!tasks.has(dependency)) report(task.path, `${id} depends on unknown ${dependency}`);
  }
}
for (const id of backlog.keys()) {
  if (!tasks.has(id))
    report("docs/15-roadmap-and-tasks.md", `backlog row ${id} has no plan section`);
}
const state = new Map();
const visit = (id, path) => {
  if (state.get(id) === "done") return;
  if (state.get(id) === "visiting") {
    report(PLANS, `dependency cycle: ${[...path, id].join(" -> ")}`);
    return;
  }
  state.set(id, "visiting");
  for (const dependency of tasks.get(id)?.depends ?? []) visit(dependency, [...path, id]);
  state.set(id, "done");
};
for (const id of tasks.keys()) visit(id, []);

if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} governance problem(s).`);
  process.exitCode = 1;
} else {
  console.log(
    `Governance checks passed: ${markdown.length} Markdown files, ${tasks.size} plan tasks, policy fails closed.`,
  );
}
