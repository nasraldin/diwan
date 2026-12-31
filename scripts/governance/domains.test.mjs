import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../../docs/" + path, import.meta.url), "utf8");
const rows = (file, title) =>
  read("diwan/" + file + ".md")
    .split("## " + title)[1]
    .split("\n## ")[0]
    .split("\n")
    .filter((line) => line.startsWith("| "))
    .slice(1);

test("illustrated contracts reference distinct visual assets", () => {
  const paths = Array.from(
    read("diwan/visuals/README.md").matchAll(/^!\[.*?\]\(([^)]+)\)/gm),
    (match) => match[1],
  );
  assert.ok(paths.includes("context.svg") && paths.includes("context-assembly.svg"));
  assert.equal(new Set(paths).size, paths.length);
});

test("devops contracts keep profiles, limits and benchmark coverage", () => {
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

test("environment contracts keep profiles, limits and benchmark coverage", () => {
  assert.deepEqual(
    rows("environment-operations", "Six environment profiles").map((r) => r.split("|")[1].trim()),
    ["Lightweight", "Adaptive", "Persistent", "Disposable", "Prewarmed", "Remote First"],
  );
  assert.match(read("diwan/environment-operations.md"), /environment\.profile=adaptive/);
  for (const [file, title, count] of [
    ["provisioning", "Ten caches", 10],
    ["resources", "Six service modes", 6],
    ["resources", "Eight network modes", 8],
    ["continuity", "Four transfer modes", 4],
    ["benchmarks", "Twenty-two objectives", 22],
    ["benchmarks", "Eighteen campaigns", 18],
    ["benchmarks", "Twenty faults", 20],
  ])
    assert.equal(rows("environment-" + file, title).length, count, title);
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

test("infrastructure contracts keep profiles, limits and benchmark coverage", () => {
  assert.deepEqual(
    rows("infrastructure-operations", "Six infrastructure profiles").map((r) =>
      r.split("|")[1].trim(),
    ),
    ["Lightweight", "Adaptive", "Homelab", "Kubernetes", "Multi-Cloud", "Mission Critical"],
  );
  assert.match(read("diwan/infrastructure-operations.md"), /infrastructure\.profile=adaptive/);
  for (const [file, title, count] of [
    ["infrastructure", "Twenty-four modules", 24],
    ["infrastructure-intelligence", "Twelve forecasts", 12],
    ["infrastructure-authority", "Six operating modes", 6],
    ["infrastructure-authority", "Sixteen operation scopes", 16],
    ["infrastructure-benchmarks", "Twenty-one objectives", 21],
    ["infrastructure-benchmarks", "Eighteen campaigns", 18],
    ["infrastructure-benchmarks", "Twenty fault scenarios", 20],
  ])
    assert.equal(rows(file, title).length, count, title);
  assert.match(read("diwan/infrastructure-authority.md"), /globally locked Ask/);
});

test("interaction contracts keep profiles, limits and benchmark coverage", () => {
  assert.deepEqual(
    rows("interaction-operations", "Six profiles").map((r) => r.split("|")[1].trim()),
    [
      "Lightweight",
      "Adaptive",
      "Browser Intensive",
      "Desktop Automation",
      "Visual QA",
      "High Assurance",
    ],
  );
  assert.match(read("diwan/interaction-operations.md"), /interaction\.profile=adaptive/);
  for (const [file, title, count] of [
    ["interaction", "Routing order", 6],
    ["interaction-surfaces", "Eight browser modes", 8],
    ["interaction-surfaces", "Six desktop modes", 6],
    ["interaction-vision", "Twelve visual responsibilities", 12],
    ["interaction-authority", "Twenty-four scopes", 24],
    ["interaction-continuity", "Six interaction evidence levels", 6],
    ["interaction-benchmarks", "Twenty objectives", 20],
    ["interaction-benchmarks", "Seventeen campaigns", 17],
    ["interaction-benchmarks", "Release blockers", 8],
    ["interaction-benchmarks", "Twenty-four faults", 24],
  ])
    assert.equal(rows(file, title).length, count, title);
  assert.equal(
    new Set(rows("interaction-authority", "Twenty-four scopes").map((r) => r.split("|")[1].trim()))
      .size,
    24,
  );
  assert.match(read("diwan/interaction-authority.md"), /globally locked production Ask/);
});

test("project contracts keep gates, profile defaults, risk and scale coverage", () => {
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

test("quality contracts keep profiles, limits and benchmark coverage", () => {
  assert.deepEqual(
    rows("quality-operations", "Six quality profiles").map((r) => r.split("|")[1].trim()),
    ["Fast Feedback", "Balanced", "Strict", "Performance Critical", "High Assurance", "Release"],
  );
  assert.match(read("diwan/quality-operations.md"), /quality\.profile=balanced/);
  for (const [file, title, count] of [
    ["quality", "Six verification levels", 6],
    ["quality-integrity", "Sixteen integrity checks", 16],
    ["quality-integrity", "Failure classification", 6],
    ["quality-regression", "Twelve regression categories", 12],
    ["quality-regression", "Six execution levels", 6],
    ["quality-review", "Sixteen specialties", 16],
    ["quality-benchmarks", "Fourteen objectives", 14],
    ["quality-benchmarks", "Sixteen campaigns", 16],
    ["quality-benchmarks", "Ten zero-tolerance outcomes", 10],
  ])
    assert.equal(rows(file, title).length, count, title);
  const gates = rows("project-integration", "Twenty quality gates");
  assert.equal(gates.length, 20);
  const lab = read("diwan/visuals/quality.html");
  for (const gate of gates) assert.ok(lab.includes(gate.split("|")[2].trim()), gate);
});

test("recovery profiles match the lab and storage defaults retain their objectives", () => {
  const table = (file, header) =>
    read("diwan/" + file + ".md")
      .split(header)[1]
      .split("\n\n")[0]
      .split("\n")
      .slice(2)
      .map((line) =>
        line
          .split("|")
          .slice(1, -1)
          .map((value) => value.trim()),
      );
  const profiles = table("recovery-profiles", "| Profile | RPO |");
  const defaults = table("data-lifecycle", "| Deployment | Profile |");
  const selector = read("diwan/visuals/recovery.html")
    .split('<select id="profile">')[1]
    .split("</select>")[0];
  const names = Array.from(selector.matchAll(/<option[^>]*>([^<]+)<\/option>/g), (match) =>
    match[1].trim(),
  );
  assert.equal(new Set(names).size, 6);
  assert.deepEqual(
    names,
    profiles.map(([name]) => name),
  );
  assert.deepEqual(
    defaults.map(([, profile]) => profile),
    names.slice(1, 5),
  );
  for (const [, profile, rpo, rto] of defaults) {
    assert.deepEqual(profiles.find(([name]) => name === profile).slice(1, 3), [rpo, rto]);
  }
});

test("session profiles, permissions, recovery and qualification cover the accepted decision", () => {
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

test("workflow contracts keep profiles, limits and benchmark coverage", () => {
  assert.deepEqual(
    rows("workflow-operations", "Six profiles").map((r) => r.split("|")[1].trim()),
    [
      "Lightweight",
      "Adaptive",
      "High Throughput",
      "Long Running",
      "Cost Optimized",
      "Mission Critical",
    ],
  );
  assert.match(read("diwan/workflow-operations.md"), /workflow\.profile=adaptive/);
  for (const [file, title, count] of [
    ["workflows", "Ownership", 10],
    ["workflow-authoring", "Sixteen node groups", 16],
    ["workflow-events", "Twenty-four triggers", 24],
    ["workflow-scheduling", "Twelve schedule types", 12],
    ["workflow-scheduling", "Six overlap policies", 6],
    ["workflow-recovery", "Four identities", 4],
    ["workflow-authority", "Twenty-four scopes", 24],
    ["workflow-benchmarks", "Twenty-one objectives", 21],
    ["workflow-benchmarks", "Eighteen campaigns", 18],
    ["workflow-benchmarks", "Twenty-four injected failures", 24],
  ])
    assert.equal(rows(file, title).length, count, title);
  assert.equal(
    new Set(rows("workflow-authority", "Twenty-four scopes").map((r) => r.split("|")[1].trim()))
      .size,
    24,
  );
  assert.equal(
    rows("workflow-benchmarks", "Backend experiment").reduce(
      (sum, r) => sum + parseInt(r.split("|")[2], 10),
      0,
    ),
    100,
  );
  assert.match(read("diwan/workflow-authority.md"), /globally locked production Ask/);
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
