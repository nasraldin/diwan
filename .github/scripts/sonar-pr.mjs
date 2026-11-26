// Community Build tracks one branch per project. Seed a private PR project with the exact
// common ancestor before analyzing its head. Never post a PR analysis to the main project.
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";

const { SONAR_HOST_URL: host, SONAR_TOKEN: token, SONAR_PROJECT_KEY: main } = process.env;
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const output = (name, value) => appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);

async function api(method, path, fields, allowMissing = false) {
  const url = new URL("/api/" + path, host);
  const params = new URLSearchParams(fields);
  if (method === "GET") url.search = params.toString();
  const response = await fetch(url, {
    method,
    headers: { Authorization: "Bearer " + token },
    body: method === "POST" ? params : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  if (allowMissing && [403, 404].includes(response.status)) return null;
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    const reason = (detail.errors ?? []).map((error) => String(error.msg)).join("; ");
    throw new Error(`SonarQube ${path} returned HTTP ${response.status}: ${reason.slice(0, 400)}`);
  }
  if (response.status === 204) return null;
  return response.json();
}

async function prepare() {
  const base = git("merge-base", process.env.BASE_SHA, "HEAD");
  const key = `${main}-pr-${process.env.PR_NUMBER}-${base.slice(0, 12)}`;
  let project = await api("GET", "components/show", { component: key }, true);
  if (!project) {
    await api("POST", "projects/create", {
      project: key,
      name: key,
      visibility: "private",
      mainBranch: "main",
    });
    project = await api("GET", "components/show", { component: key });
  }
  if (project.component.visibility !== "private")
    throw new Error("The PR analysis project must be private");
  const gate = async (project) =>
    (await api("GET", "qualitygates/get_by_project", { project })).qualityGate.name;
  const mainGate = await gate(main);
  if ((await gate(key)) !== mainGate)
    await api("POST", "qualitygates/select", { projectKey: key, gateName: mainGate });
  const result = await api("GET", "project_analyses/search", {
    project: key,
    version: base,
    ps: "1",
  });
  const previous = result.analyses.find((analysis) => analysis.revision === base);
  output("key", key);
  output("analysis", previous?.key || "");
  output("base", base);
  output("date", git("show", "-s", "--format=%cI", base));
  if (!previous) git("worktree", "add", "--detach", process.env.BASELINE_DIR, base);
}

async function setBaseline() {
  let analysis = process.env.BASELINE_ANALYSIS;
  if (!analysis) {
    const report = readFileSync(process.env.BASELINE_DIR + "/.scannerwork/report-task.txt", "utf8");
    const id = /^ceTaskId=(.+)$/m.exec(report)?.[1]?.trim();
    if (!id) throw new Error("Missing baseline analysis task");
    const deadline = Date.now() + 300_000;
    while (Date.now() < deadline) {
      const { task } = await api("GET", "ce/task", { id });
      if (task.status === "SUCCESS") {
        analysis = task.analysisId;
        break;
      }
      if (!["PENDING", "IN_PROGRESS"].includes(task.status))
        throw new Error("Baseline analysis " + task.status);
      await setTimeout(2000);
    }
  }
  if (!analysis) throw new Error("Baseline analysis did not complete");
  await api("POST", "new_code_periods/set", {
    project: process.env.PR_PROJECT,
    branch: "main",
    type: "SPECIFIC_ANALYSIS",
    value: analysis,
  });
}
if (process.argv[2] === "prepare") await prepare();
else if (process.argv[2] === "baseline") await setBaseline();
else throw new Error("Expected prepare or baseline");
