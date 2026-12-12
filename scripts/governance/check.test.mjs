import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { it } from "node:test";

import { GIT } from "./git-path.mjs";
import { checkMarkdownLinks } from "./markdown-links.mjs";
import { checkRepositoryPullRequest } from "./pull-request.mjs";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "diwan-governance-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (path, content) => {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  };
  for (const path of [
    ".github/CODEOWNERS",
    "scripts/governance/check.mjs",
    "scripts/governance/git-path.mjs",
    "scripts/governance/markdown-links.mjs",
    "scripts/governance/pull-request.mjs",
    "scripts/governance/release-secrets.mjs",
    "scripts/governance/policy.mjs",
    "config/agent-policy.json",
    "package.json",
  ]) {
    write(path, "");
    copyFileSync(new URL("../../" + path, import.meta.url), join(root, path));
  }
  write("AGENTS.md", "# Agent instructions\n");
  for (const adapter of [
    "CLAUDE.md",
    "GEMINI.md",
    ".github/copilot-instructions.md",
    ".cursor/rules/project.mdc",
  ]) {
    write(adapter, "See AGENTS.md.\n");
  }
  write("config/secret-scan-allowlist.json", '{"allowed":[]}\n');
  write("docs/15-roadmap-and-tasks.md", "# Roadmap\n");
  write("docs/architecture/README.md", "# Architecture\n[Traceability](traceability.md)\n");
  write("docs/architecture/traceability.md", "# Traceability\n");
  const git = (...args) => execFileSync(GIT, args, { cwd: root, encoding: "utf8" }).trim();
  git("init", "--quiet");
  git("config", "core.quotePath", "true");
  git("config", "user.name", "Test author");
  git("config", "user.email", "author@example.invalid");
  git("config", "commit.gpgsign", "false");
  const commit = (message) => {
    git("add", ".");
    git("-c", "core.hooksPath=" + join(root, "hooks-disabled"), "commit", "-qm", message);
    return git("rev-parse", "HEAD");
  };
  const run = (pr) => {
    const env = { ...process.env };
    for (const key of ["PR_TITLE", "PR_BASE", "PR_BODY"]) delete env[key];
    return spawnSync(process.execPath, ["scripts/governance/check.mjs"], {
      cwd: root,
      env: { ...env, ...pr },
      encoding: "utf8",
    });
  };
  return { root, write, commit, run };
}

it("rejects unreviewed replacements of shared agent instructions", (t) => {
  const repo = fixture(t);
  const owners = readFileSync(join(repo.root, ".github/CODEOWNERS"), "utf8");
  repo.write(
    ".github/CODEOWNERS",
    owners.replace(/^\/scripts\/governance\/[^\n]*\n/mu, "") + "\n/packages @not an owner\n",
  );
  repo.write("packages/ui/AGENTS.override.md", "# Private rules\n");
  repo.write("packages/ui/AGENTS.md", "# Separate rules\n");
  repo.write("GEMINI.md", "# Another copy of the shared rules\n");
  const run = repo.run();
  assert.equal(run.status, 1);
  assert.match(run.stderr, /packages\/ui\/AGENTS\.override\.md: replaces AGENTS\.md/u);
  assert.match(run.stderr, /packages\/ui\/AGENTS\.md: must link the root AGENTS\.md/u);
  assert.match(run.stderr, /GEMINI\.md: must point at AGENTS\.md/u);
  assert.match(run.stderr, /CODEOWNERS: does not list \/scripts\/governance\//u);
  assert.match(run.stderr, /CODEOWNERS: \/packages needs at least one owner/u);
});

it("reports malformed package and secret-scan metadata without treating it as approval", (t) => {
  const repo = fixture(t);
  repo.write("packages/missing/package.json", "{}\n");
  repo.write("packages/invalid/package.json", "{\n");
  repo.write(
    "config/secret-scan-allowlist.json",
    '{"allowed":[{"path":"missing.mjs","match":"example","reason":""}]}',
  );
  const run = repo.run();
  assert.equal(run.status, 1);
  assert.match(run.stderr, /packages\/missing\/package\.json: license must be "Apache-2\.0"/u);
  assert.match(run.stderr, /packages\/missing\/package\.json: private must be true/u);
  assert.match(run.stderr, /packages\/invalid\/package\.json: cannot be read/u);
  assert.match(run.stderr, /entry for missing\.mjs has no reason/u);
  assert.match(run.stderr, /entry for missing\.mjs matches nothing/u);
});

it("reports broken links in Arabic Markdown filenames", (t) => {
  const repo = fixture(t);
  repo.write("docs/دليل.md", "# الدليل\n[Page](missing.md)\n");
  const result = repo.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /docs\/دليل\.md:2: broken link missing\.md/);
});

it("checks each Mermaid fence after its frontmatter and reports source lines", (t) => {
  const repo = fixture(t);
  repo.write(
    "docs/diagrams.md",
    [
      "# Diagram checks",
      "```mermaid",
      "---",
      "title: Route",
      "---",
      "%% The type follows the comment.",
      "flowchart LR",
      "end[Invalid node name]",
      "```",
      "```mermaid",
      "sequenceDiagram",
      "A->>B: One; two",
      "```",
      "```mermaid",
      "unknownDiagram",
    ].join("\n"),
  );
  const result = repo.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /docs\/diagrams\.md:8: "end" is a Mermaid keyword/);
  assert.match(result.stderr, /docs\/diagrams\.md:12: ";" splits this sequenceDiagram line/);
  assert.match(result.stderr, /docs\/diagrams\.md:14: Mermaid block starts with "unknownDiagram"/);
  assert.match(result.stderr, /docs\/diagrams\.md:14: Mermaid block is not closed/);
  assert.doesNotMatch(result.stderr, /docs\/diagrams\.md:2:/);
});

it("reports a dependency cycle and an unknown dependency in the actual plan check", (t) => {
  const repo = fixture(t);
  const plan = "docs/superpowers/plans/2026-11-10-platform-expansion/01-fixture.md";
  const required = [
    "### Files and ownership",
    "### Interfaces",
    "### Acceptance cases",
    "### Implementation steps",
    "### Failure and recovery boundary",
  ];
  repo.write(
    plan,
    [
      "# Plan",
      "## P01: Initial service",
      "**Task key:** DIW-701",
      "**Depends on:** P02",
      ...required,
      "## P02: Service health",
      "**Task key:** DIW-702",
      "**Depends on:** P01, P03",
      ...required,
    ].join("\n"),
  );
  const reference = plan.slice("docs/".length);
  repo.write(
    "docs/15-roadmap-and-tasks.md",
    `# Roadmap\n| DIW-701 | [P01](${reference}) |\n| DIW-702 | [P02](${reference}) |\n`,
  );
  const result = repo.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /P02 depends on unknown P03/);
  assert.match(result.stderr, /dependency cycle: P01 -> P02 -> P01/);
  assert.match(result.stderr, /has no row with a diagram link for P01/);
  assert.doesNotMatch(result.stderr, /backlog maps|has no "### Interfaces"/);
});

it("reports malformed local links and keeps checking other headings", (t) => {
  const repo = fixture(t);
  repo.write(
    "docs/الدليل.md",
    [
      "# مرجع `CI`",
      "## خطوات",
      "## خطوات",
      "[Second occurrence](#خطوات-1)",
      "[Inline code in the heading](#مرجع-ci)",
      "[Broken escape in the path](الدليل%no.md)",
      "[Broken escape in the heading](#%D8)",
      "[Missing heading](#لا-يوجد)",
      "[Absolute link](/docs/مرجع.md?view=plain#الإشارات)",
      "[Relative link](مرجع.md#extra)",
      "[Quoted heading](مرجع.md#عنوان-البرنامج)",
      "[External documentation](https://example.com/)",
      "`[Ignored inline link](not-found.md)`",
      "~~~md",
      "[Ignored example link](not-found.md)",
      "~~~",
      "[Missing page](missing.md)",
    ].join("\n"),
  );
  repo.write(
    "docs/مرجع.md",
    '# الإشارات\n## عنوان [البرنامج](https://example.com/)\n## إعداد <code>المضيف</code>\n<a id="extra"></a>\n',
  );
  const problems = [];
  checkMarkdownLinks(repo.root, ["docs/الدليل.md"], (where, message) => {
    problems.push([where, message]);
  });
  assert.deepEqual(problems, [
    ["docs/الدليل.md:6", "malformed escape in Markdown link"],
    ["docs/الدليل.md:7", "malformed escape in Markdown link"],
    ["docs/الدليل.md:8", "no heading for #لا-يوجد"],
    ["docs/الدليل.md:17", "broken link missing.md"],
  ]);
  const result = repo.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /docs\/الدليل\.md:6: malformed escape in Markdown link/);
  assert.match(result.stderr, /docs\/الدليل\.md:7: malformed escape in Markdown link/);
  assert.match(result.stderr, /docs\/الدليل\.md:8: no heading for #لا-يوجد/);
  assert.doesNotMatch(result.stderr, /URIError|docs\/الدليل\.md:[45]:/);
});

it("checks the documented migration range against both database migration sets", (t) => {
  const repo = fixture(t);
  repo.write(
    "docs/architecture/README.md",
    "# Architecture\n[Traceability](traceability.md)\n[Data](data.md)\n",
  );
  repo.write("apps/server/drizzle/0000_initial.sql", "CREATE TABLE former_runs (id integer);\n");
  repo.write(
    "node/internal/store/migrations/0000_initial.sql",
    "CREATE TABLE runs (id integer);\n",
  );
  repo.write(
    "node/internal/store/migrations/0001_priorities.sql",
    "ALTER TABLE runs ADD COLUMN priority integer;\n",
  );
  repo.write(
    "docs/architecture/data.md",
    "# Data\n\nThis covers migrations `0000`–`0000` in `node/internal/store/migrations`.\n",
  );
  const stale = repo.run();
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /data\.md: covers migrations up to 0000, but 0001 exists/);
  assert.match(stale.stderr, /data\.md: must say which migrations it covers/);

  repo.write(
    "docs/architecture/data.md",
    [
      "# Data",
      "",
      "This covers migrations `0000`–`0001` in `node/internal/store/migrations`.",
      "It also covers migrations `0000`–`0000` in `apps/server/drizzle`.",
    ].join("\n"),
  );
  const updated = repo.run();
  assert.equal(updated.status, 0, updated.stderr);
});

it("reports each unapproved credential at its own line without exposing the value", (t) => {
  const repo = fixture(t);
  const value = ["AK", "IA", "0".repeat(16)].join("");
  repo.write(
    "src/example.txt",
    `# First setting\nkey=${value}\n\n# Second setting\nkey=${value}\n`,
  );
  repo.write("src/approved.txt", `key=${value}\n`);
  repo.write(
    "config/secret-scan-allowlist.json",
    JSON.stringify({
      allowed: [{ path: "src/approved.txt", match: value, reason: "Test fixture" }],
    }),
  );
  const result = repo.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^src\/example\.txt:2: looks like an AWS access key id/m);
  assert.match(result.stderr, /^src\/example\.txt:5: looks like an AWS access key id/m);
  assert.ok(!result.stderr.includes("src/approved.txt"));
  assert.ok(!result.stderr.includes(value));
});

it("requires complete plan tasks and a diagram for each platform specification", (t) => {
  const repo = fixture(t);
  const plan = "docs/superpowers/plans/2026-11-10-platform-expansion/01-fixture.md";
  repo.write(plan, "# Plan\n## P01: Storage\n**Task key:** DIW-701\n\n## P02: Dispatch\n");
  repo.write(
    "docs/15-roadmap-and-tasks.md",
    `# Roadmap\n| DIW-799 | [P01](${plan.slice(5)}) |\n| DIW-703 | [P03](${plan.slice(5)}) |\n`,
  );
  repo.write("docs/platform/storage.md", "# Storage\n");
  repo.write("docs/architecture/storage.md", "# Storage diagram\n");
  const result = repo.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /P02 has no task key/);
  assert.match(result.stderr, /backlog maps P01 to DIW-799, plan says DIW-701/);
  assert.match(result.stderr, /backlog row P03 has no plan section/);
  assert.match(result.stderr, /P01 has no "### Acceptance cases"/);
  assert.match(result.stderr, /docs\/architecture\/README\.md: does not list storage\.md/);
  assert.match(
    result.stderr,
    /docs\/platform\/storage\.md: does not link a diagram in docs\/architecture/,
  );
});

it("reports an unavailable PR base without attempting a diff", (t) => {
  const repo = fixture(t);
  repo.write("docs/user-guide/sources.json", "{}\n");
  repo.commit("Set up governance fixtures");
  const result = repo.run({ PR_BASE: "missing-base", PR_TITLE: "fix: improve a workflow" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /PR_BASE \("missing-base"\) is not a commit here/);
  assert.doesNotMatch(result.stderr, /Command failed|ambiguous argument|node:internal/);
  const problems = checkRepositoryPullRequest({
    root: repo.root,
    gitPath: GIT,
    title: "fix: improve a workflow",
    body: "",
    base: "missing-base",
  });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /PR_BASE \("missing-base"\) is not a commit here/);
});

it("requires an update to a guide when its Arabic-named source changes", (t) => {
  const repo = fixture(t);
  repo.write(
    "docs/user-guide/sources.json",
    JSON.stringify({ "review.md": { paths: ["src/واجهة.ts"], images: ["review.jpg"] } }),
  );
  repo.write("docs/user-guide/review.md", "# Review\n");
  repo.write("src/واجهة.ts", 'export const title = "Review";\n');
  const base = repo.commit("Add the review workflow and its guide");
  repo.write("src/واجهة.ts", 'export const title = "Review changes";\n');
  repo.commit("Change the workflow");
  const pr = { PR_BASE: base, PR_TITLE: "chore: change a workflow" };
  const result = repo.run(pr);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /review\.md describes src\/واجهة\.ts, which changed/);
  const checkChange = () =>
    checkRepositoryPullRequest({
      root: repo.root,
      gitPath: GIT,
      title: pr.PR_TITLE,
      body: "",
      base,
    });
  assert.match(checkChange().join("\n"), /review\.md describes src\/واجهة\.ts, which changed/);

  repo.write("docs/user-guide/review.md", "# Review changes\n");
  repo.commit("Update the guide");
  const updated = repo.run(pr);
  assert.equal(updated.status, 0, updated.stderr);
  assert.deepEqual(checkChange(), []);
});

it("compares the release note with the changelog at the actual Git base", (t) => {
  const repo = fixture(t);
  const original =
    "# Changelog\n\n## Unreleased\n\n- Existing ([#1](https://github.com/o/r/pull/1)).\n";
  repo.write("CHANGELOG.md", original);
  const base = repo.commit("Add the original release note");
  repo.write("src/workflow.mjs", "export const workflowEnabled = true;\n");
  repo.commit("Enable the workflow");
  const checkChange = () =>
    checkRepositoryPullRequest({
      root: repo.root,
      gitPath: GIT,
      title: "fix: enable the workflow",
      body: "",
      base,
    });
  assert.match(checkChange().join("\n"), /CHANGELOG\.md.*add its line under ## Unreleased/u);

  repo.write(
    "CHANGELOG.md",
    original + "- Enabled the workflow ([#2](https://github.com/o/r/pull/2)).\n",
  );
  repo.commit("Add a release note for the workflow");
  assert.deepEqual(checkChange(), []);
});
