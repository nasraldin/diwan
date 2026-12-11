#!/usr/bin/env node
/**
 * Repository governance checks (docs/engineering/agent-governance.md §8). No dependencies, so it
 * runs before `pnpm install`. Prints every problem and exits 1 if there is any.
 *
 *   node scripts/governance/check.mjs
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { GIT } from "./git-path.mjs";
import { checkChangelog, checkGuide } from "./pull-request.mjs";
import { secretsOutsideRelease } from "./release-secrets.mjs";
import { validatePolicy } from "./policy.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (path) => readFileSync(join(root, path), "utf8");

/** Every file Git would commit: tracked, plus new files that are not ignored. */
const files = execFileSync(GIT, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\0")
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
  ".cursor/rules/project.mdc",
];
if (!existsSync(join(root, "AGENTS.md"))) report("AGENTS.md", "is missing");
// Codex reads AGENTS.md directly, stops adding instructions at 32 KiB, and reads an
// AGENTS.override.md instead of the AGENTS.md beside it (agent-governance.md §1).
else if (statSync(join(root, "AGENTS.md")).size > 32 * 1024) {
  report("AGENTS.md", "is larger than 32 KiB, which Codex truncates; move detail to the standards");
}
for (const path of files.filter((file) => /(^|\/)AGENTS\.override\.md$/.test(file))) {
  report(path, "replaces AGENTS.md for Codex only; every tool must get the same rules");
}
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

// 1b. Code owners cover every file that governs agents (agent-governance.md §5.1). A path that
// drops out of CODEOWNERS could be changed without the maintainer's review once main is protected.
const CODEOWNERS = ".github/CODEOWNERS";
const OWNED = [
  "/AGENTS.md",
  "/CLAUDE.md",
  "/GEMINI.md",
  "/.cursor/",
  "/.github/",
  "/config/agent-policy.json",
  "/config/secret-scan-allowlist.json",
  "/scripts/governance/",
  "/docs/engineering/",
];
if (existsSync(join(root, CODEOWNERS))) {
  const rules = read(CODEOWNERS)
    .split("\n")
    .map((line) => line.replace(/#.*/, "").trim().split(/\s+/))
    .filter(([pattern]) => pattern.length > 0);
  for (const [pattern, ...owners] of rules) {
    if (owners.length === 0 || owners.some((owner) => !/^@[\w-]+(\/[\w-]+)?$/.test(owner))) {
      report(CODEOWNERS, `${pattern} needs at least one owner written as @user or @org/team`);
    }
  }
  for (const path of OWNED) {
    if (!rules.some(([pattern]) => pattern === path)) report(CODEOWNERS, `does not list ${path}`);
  }
} else {
  report(CODEOWNERS, "is missing");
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

// 2b. Every package.json names the owner (docs/16 §7).
const PACKAGE_AUTHOR = "Nasr Aldin <ns@nasraldin.com> (https://nasraldin.com)";
for (const path of files.filter((candidate) => /(^|\/)package\.json$/.test(candidate))) {
  try {
    const pkg = JSON.parse(read(path));
    if (pkg.license !== "Apache-2.0") report(path, `license must be "Apache-2.0"`);
    if (pkg.author !== PACKAGE_AUTHOR) {
      report(path, `author must be "${PACKAGE_AUTHOR}"`);
    }
    if (pkg.private !== true) report(path, `private must be true`);
  } catch (error) {
    report(path, `cannot be read: ${error.message}`);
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

// 4. Local Markdown links point at files that exist, and at headings that exist in them.
/** Markdown `[text](url)` at `i`, or null. */
function takeMarkdownLink(title, i) {
  if (title[i] !== "[") return null;
  const close = title.indexOf("]", i + 1);
  if (close === -1 || title[close + 1] !== "(") return null;
  const end = title.indexOf(")", close + 2);
  if (end === -1) return null;
  return { text: title.slice(i + 1, close), next: end + 1 };
}

/** HTML tag at `i` (same line), or null. */
function takeHtmlTag(title, i) {
  if (title[i] !== "<") return null;
  const gt = title.indexOf(">", i + 1);
  if (gt === -1 || title.slice(i + 1, gt).includes("\n")) return null;
  return { next: gt + 1 };
}

/** Drop Markdown links and HTML tags from a heading title (no nested-quantifier regex). */
function stripHeadingMarkup(title) {
  let out = "";
  let i = 0;
  while (i < title.length) {
    const link = takeMarkdownLink(title, i);
    if (link !== null) {
      out += link.text;
      i = link.next;
      continue;
    }
    const tag = takeHtmlTag(title, i);
    if (tag !== null) {
      i = tag.next;
      continue;
    }
    out += title[i];
    i += 1;
  }
  return out;
}

/** GitHub heading slug base for one Markdown line, or null if it is not a heading. */
function headingSlugBase(line) {
  let level = 0;
  while (level < 6 && line[level] === "#") level += 1;
  if (level === 0 || level >= line.length) return null;
  const afterHash = line[level];
  if (afterHash !== " " && afterHash !== "\t") return null;
  let title = line.slice(level).trim();
  while (title.endsWith("#")) title = title.slice(0, -1).trimEnd();
  return stripHeadingMarkup(title)
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}\p{M}\p{Pc} -]/gu, "")
    .replaceAll(" ", "-");
}

/** First unused GitHub-style slug for `base` in `found`. */
function uniqueSlug(found, base) {
  let slug = base;
  let suffix = 0;
  while (found.has(slug)) {
    suffix += 1;
    slug = `${base}-${suffix}`;
  }
  return slug;
}

/** GitHub's heading anchors for a Markdown file: lower case, punctuation dropped, spaces to "-". */
const anchorCache = new Map();
function anchors(path) {
  if (!anchorCache.has(path)) {
    const found = new Set();
    const text = read(path);
    for (const { line } of proseWithCode(text)) {
      const base = headingSlugBase(line);
      if (base === null) continue;
      found.add(uniqueSlug(found, base));
    }
    for (const [, id] of text.matchAll(/<a\s+(?:id|name)="([^"]+)"/g)) found.add(id);
    anchorCache.set(path, found);
  }
  return anchorCache.get(path);
}
/** Like `prose`, but keeps inline code, which is part of a heading's anchor. */
function proseWithCode(text) {
  const lines = [];
  let fence = null;
  for (const line of text.split("\n")) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line);
    if (marker !== null) {
      if (fence === null) fence = marker[1][0];
      else if (marker[1][0] === fence) fence = null;
      continue;
    }
    if (fence === null) lines.push({ line });
  }
  return lines;
}
for (const path of markdown) {
  for (const { line, number } of prose(read(path))) {
    for (const [, raw] of line.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) continue;
      const [file, fragment] = raw.split("#");
      let target;
      let heading;
      try {
        target = decodeURIComponent(file.split("?")[0]);
        heading = fragment === undefined ? "" : decodeURIComponent(fragment).toLowerCase();
      } catch {
        report(`${path}:${number}`, "malformed escape in Markdown link");
        continue;
      }
      let resolved;
      if (target.length === 0) resolved = path;
      else if (target.startsWith("/")) resolved = target.slice(1);
      else resolved = posix.normalize(posix.join(posix.dirname(path), target));
      if (!existsSync(join(root, resolved))) {
        report(`${path}:${number}`, `broken link ${raw}`);
      } else if (heading.length > 0 && /\.mdc?$/.test(resolved)) {
        if (!anchors(resolved).has(heading)) {
          report(`${path}:${number}`, `no heading for ${raw}`);
        }
      }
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
function mermaidBodyStart(lines, index) {
  let next = index + 1;
  if (lines[next]?.trim() === "---") {
    next += 1;
    while (next < lines.length && lines[next].trim() !== "---") next += 1;
    next += 1;
  }
  while (next < lines.length && /^\s*(%%.*)?$/.test(lines[next])) next += 1;
  return next;
}

function checkMermaidKeywords(path, lines, start, end) {
  for (let at = start + 1; at < end; at += 1) {
    const reserved = /^\s*(graph|end|subgraph|style|class|default)\s*[[({]/.exec(lines[at]);
    if (reserved !== null) {
      report(`${path}:${at + 1}`, `"${reserved[1]}" is a Mermaid keyword; rename the node`);
    }
  }
}

function checkMermaidSemicolons(path, lines, start, end, type) {
  for (let at = start + 1; at < end; at += 1) {
    if (lines[at].includes(";")) report(`${path}:${at + 1}`, `";" splits this ${type} line`);
  }
}

function checkMermaidBlock(path, lines, index) {
  const next = mermaidBodyStart(lines, index);
  const type = lines[next]?.trim().split(/\s+/)[0] ?? "";
  if (!MERMAID.has(type)) report(`${path}:${index + 1}`, `Mermaid block starts with "${type}"`);
  const end = lines.findIndex((candidate, at) => at > index && /^\s*```\s*$/.test(candidate));
  if (end === -1) report(`${path}:${index + 1}`, "Mermaid block is not closed");
  // A flowchart node named after a keyword does not parse.
  if (end !== -1 && /^(flowchart|graph)$/.test(type)) {
    checkMermaidKeywords(path, lines, next, end);
  }
  // These diagrams read `;` as a line break, so a label with one silently becomes stray nodes.
  if (end !== -1 && /^(stateDiagram|stateDiagram-v2|sequenceDiagram)$/.test(type)) {
    checkMermaidSemicolons(path, lines, next, end, type);
  }
}

for (const path of markdown) {
  const lines = read(path).split("\n");
  lines.forEach((line, index) => {
    if (!/^\s*```mermaid\s*$/.test(line)) return;
    checkMermaidBlock(path, lines, index);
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

// 6b. The data diagram says which migrations it covers, for each migration set: the TypeScript
// server's (apps/server/drizzle) and the Go node's (node/internal/store/migrations, DIW-955). It
// must name the latest of each, so a new table cannot merge while the diagram of "the tables
// that exist today" stays behind.
const DATA = "docs/architecture/data.md";
const MIGRATION_SETS = [
  {
    folder: /^apps\/server\/drizzle\/(\d{4})_[^/]+\.sql$/,
    phrase: /migrations `(\d{4})`–`(\d{4})` in `apps\/server\/drizzle`/,
  },
  {
    folder: /^node\/internal\/store\/migrations\/(\d{4})_[^/]+\.sql$/,
    phrase: /migrations `(\d{4})`–`(\d{4})` in `node\/internal\/store\/migrations`/,
  },
];
for (const set of MIGRATION_SETS) {
  const migrations = files
    .map((file) => set.folder.exec(file)?.[1])
    .filter((number) => number !== undefined)
    // Four-digit migration numbers, in numeric order.
    .toSorted((left, right) => Number(left) - Number(right));
  if (!existsSync(join(root, DATA)) || migrations.length === 0) continue;
  const latest = migrations.at(-1);
  const covered = set.phrase.exec(read(DATA));
  if (covered === null) {
    report(
      DATA,
      `must say which migrations it covers, as \`0000\`–\`${latest}\` in its migration folder`,
    );
  } else if (covered[2] !== latest) {
    report(DATA, `covers migrations up to ${covered[2]}, but ${latest} exists; update the diagram`);
  }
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

// 8. Every platform plan task is complete enough to pick up, and names its scope diagram.
const TASK_PARTS = [
  "**Depends on:**",
  "### Files and ownership",
  "### Interfaces",
  "### Acceptance cases",
  "### Implementation steps",
  "### Failure and recovery boundary",
];
for (const path of files.filter(
  (file) => file.startsWith(`${PLANS}/`) && /\/\d\d-[^/]+\.md$/.test(file),
)) {
  for (const section of read(path)
    .split(/^## (?=P\d\d:)/m)
    .slice(1)) {
    for (const part of TASK_PARTS) {
      if (!section.includes(part)) report(path, `${section.slice(0, 3)} has no "${part}"`);
    }
  }
}
const TRACE = "docs/architecture/traceability.md";
if (existsSync(join(root, TRACE))) {
  const rows = new Set(
    [...read(TRACE).matchAll(/^\| (P\d\d) \|[^\n]*\]\([^)]*\.md[^)]*\)/gm)].map(([, id]) => id),
  );
  for (const id of tasks.keys()) {
    if (!rows.has(id)) report(TRACE, `has no row with a diagram link for ${id}`);
  }
} else {
  report(TRACE, "is missing");
}

// 9. Every platform specification links the diagram that shows its scope.
for (const path of files.filter((file) => /^docs\/platform\/[^/]+\.md$/.test(file))) {
  if (!read(path).includes("](../architecture/")) {
    report(path, "does not link a diagram in docs/architecture");
  }
}

// 10. Scoped instructions add to the root rules; they never stand alone. Plans never require a
// skill, because no third-party skill is adopted without review (docs/engineering/ai-skills.md).
for (const path of files.filter((file) => /(^|\/)AGENTS\.md$/.test(file) && file !== "AGENTS.md")) {
  const text = read(path);
  if (!/\]\((\.\.\/)+AGENTS\.md\)/.test(text)) report(path, "must link the root AGENTS.md");
  if (text.split("\n").length > 60) report(path, "is longer than 60 lines; keep it to its package");
}
for (const path of markdown.filter((file) => file.startsWith("docs/superpowers/"))) {
  if (/REQUIRED SUB-SKILL|superpowers:[a-z-]+/.test(read(path))) {
    report(
      path,
      "requires a skill; plans follow AGENTS.md and may not require a third-party skill",
    );
  }
}

// 11. No credential in a tracked file. High-signal patterns only: this catches a pasted key, not
// every possible secret, and it reads the working tree, not Git history.
/** @type {ReadonlyArray<readonly [string, RegExp]>} */
const SECRETS = [
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  ["an AWS access key id", /\bAKIA[0-9A-Z]{16}\b/g],
  ["a GitHub token", /\b(?:gh[pousr]_\w{36,}|github_pat_\w{60,})\b/g],
  ["a GitLab token", /\bglpat-[\w-]{20,}\b/g],
  ["a Slack token", /\bxox[baprs]-[\w-]{20,}\b/g],
  ["an Anthropic API key", /\bsk-ant-[\w-]{20,}\b/g],
  ["an OpenAI API key", /\bsk-(?:proj-)?[\w-]{40,}\b/g],
  ["a Google API key", /\bAIza[\w-]{35}\b/g],
  ["a Telegram bot token", /\b\d{8,10}:AA[\w-]{33}\b/g],
];
const ALLOWLIST = "config/secret-scan-allowlist.json";
let allowed = [];
try {
  allowed = JSON.parse(read(ALLOWLIST)).allowed;
  for (const entry of allowed) {
    if (typeof entry.reason !== "string" || entry.reason.length === 0) {
      report(ALLOWLIST, `the entry for ${entry.path} has no reason`);
    }
    if (!existsSync(join(root, entry.path)) || !read(entry.path).includes(entry.match)) {
      report(ALLOWLIST, `the entry for ${entry.path} matches nothing; remove it`);
    }
  }
} catch (error) {
  report(ALLOWLIST, `cannot be read: ${error.message}`);
}
const BINARY = /\.(png|jpe?g|gif|ico|icns|webp|woff2?|ttf|otf|pdf|zip|gz|node)$/i;
let scanned = 0;
for (const path of files) {
  if (BINARY.test(path) || path === ALLOWLIST || path === "pnpm-lock.yaml") continue;
  if (statSync(join(root, path)).size > 2 * 1024 * 1024) continue;
  const text = read(path);
  if (text.includes("\u0000")) continue;
  scanned += 1;
  for (const [kind, pattern] of SECRETS) {
    /** @type {RegExp} */
    const regex = pattern;
    for (const [match] of text.matchAll(regex)) {
      if (allowed.some((entry) => entry.path === path && entry.match === match)) continue;
      const line = text.slice(0, text.indexOf(match)).split("\n").length;
      report(`${path}:${line}`, `looks like ${kind}; remove it, and revoke it if it was real`);
    }
  }
}

// 11b. The signing secrets appear in the release workflow only (DIW-927).
for (const message of secretsOutsideRelease(
  files
    .filter((path) => path.startsWith(".github/workflows/"))
    .map((path) => ({ path, text: read(path) })),
)) {
  problems.push(message);
}

// 12. On a pull request (CI sets PR_TITLE, PR_BODY and PR_BASE, the base commit): a user-facing
// change adds its CHANGELOG.md line, or says why none is needed (DIW-926).
const pullRequest = process.env["PR_TITLE"];
if (pullRequest !== undefined) {
  const base = process.env["PR_BASE"] ?? "";
  // Fail closed: without a base commit to compare with, every line would look new.
  const verifiedBase = spawnSync(
    GIT,
    ["rev-parse", "--verify", "--quiet", "--end-of-options", `${base}^{commit}`],
    { cwd: root, encoding: "utf8" },
  );
  if (verifiedBase.status !== 0) {
    problems.push(
      `CHANGELOG.md: PR_BASE ("${base}") is not a commit here, so the pull request's changelog lines cannot be checked`,
    );
  } else {
    checkPullRequest(pullRequest, verifiedBase.stdout.trim());
  }
}

function checkPullRequest(pullRequest, base) {
  let baseChangelog = "";
  try {
    baseChangelog = execFileSync(GIT, ["show", `${base}:CHANGELOG.md`], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    // No CHANGELOG.md at the base: every line in this one is new.
  }
  const headChangelog = existsSync(join(root, "CHANGELOG.md")) ? read("CHANGELOG.md") : "";
  const body = process.env["PR_BODY"] ?? "";
  for (const message of checkChangelog({
    title: pullRequest,
    body,
    baseChangelog,
    headChangelog,
  })) {
    problems.push(message);
  }
  // The user guide's pages follow the code they describe (DIW-928).
  const SOURCES = "docs/user-guide/sources.json";
  if (existsSync(join(root, SOURCES))) {
    const changedFiles = execFileSync(GIT, ["diff", "--name-only", "-z", base, "HEAD"], {
      cwd: root,
      encoding: "utf8",
    })
      .split("\0")
      .filter((path) => path !== "");
    const sources = JSON.parse(read(SOURCES));
    for (const message of checkGuide({ body, changedFiles, sources })) problems.push(message);
  }
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} governance problem(s).`);
  process.exitCode = 1;
} else {
  console.log(
    `Governance checks passed: ${markdown.length} Markdown files, ${tasks.size} plan tasks, ${scanned} files scanned for credentials, policy fails closed.`,
  );
}
