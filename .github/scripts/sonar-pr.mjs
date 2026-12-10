// Community Build tracks one branch per project. Seed a private PR project with the exact
// common ancestor before analyzing its head. Never post a PR analysis to the main project.
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";

const { SONAR_HOST_URL: host, SONAR_TOKEN: token, SONAR_PROJECT_KEY: main } = process.env;
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const output = (name, value) => {
  const safeName = String(name);
  const safeValue = String(value);
  if (!/^[A-Za-z0-9_-]+$/.test(safeName) || /[\r\n]/.test(safeValue)) {
    throw new Error(`Refusing unsafe GITHUB_OUTPUT entry for ${safeName}`);
  }
  appendFileSync(process.env.GITHUB_OUTPUT, `${safeName}=${safeValue}\n`);
};

async function api(method, path, fields) {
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
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    const reason = (detail.errors ?? []).map((error) => String(error.msg)).join("; ");
    const error = new Error(
      `SonarQube ${path} returned HTTP ${response.status}: ${reason.slice(0, 400)}`,
    );
    error.status = response.status;
    throw error;
  }
  if (method === "POST" || response.status === 204) {
    await response.body?.cancel();
    return null;
  }
  return response.json();
}

export async function ensurePrivateProject(key, request = api) {
  async function lookup() {
    try {
      return await request("GET", "components/show", { component: key });
    } catch (error) {
      if (error.status === 403)
        throw new Error(
          `SonarQube denied Browse access to ${key}. Grant its Browse permission to the account behind SONAR_TOKEN (docs/engineering/sonarqube.md).`,
          { cause: error },
        );
      throw error;
    }
  }

  let project;
  try {
    project = await lookup();
  } catch (error) {
    if (error.status !== 404) throw error;
    try {
      await request("POST", "projects/create", {
        project: key,
        name: key,
        visibility: "private",
        mainBranch: "main",
      });
    } catch (creationError) {
      // Another run may have created the project since the lookup. Read the exact key again.
      if (
        creationError.status !== 409 &&
        !(creationError.status === 400 && /already exists/i.test(creationError.message))
      )
        throw creationError;
    }
    project = await lookup();
  }
  if (project.component.visibility !== "private")
    throw new Error("The PR analysis project must be private");
}

async function prepare() {
  const base = git("merge-base", process.env.BASE_SHA, "HEAD");
  const seconds = Number(git("show", "-s", "--format=%ct", base));
  const date = new Date(seconds * 1000).toISOString().replace(".000Z", "+0000");
  const day = date.slice(0, 10);
  // The older date-only project already has later analyses and cannot be backdated.
  const key = `${main}-pr-${process.env.PR_NUMBER}-${base.slice(0, 12)}-${seconds}`;
  await ensurePrivateProject(key);
  const gate = async (project) =>
    (await api("GET", "qualitygates/get_by_project", { project })).qualityGate.name;
  const mainGate = await gate(main);
  if ((await gate(key)) !== mainGate)
    await api("POST", "qualitygates/select", { projectKey: key, gateName: mainGate });
  const result = await api("GET", "project_analyses/search", {
    project: key,
    from: day,
    to: day,
    ps: "500",
  });
  const previous = result.analyses.find((analysis) => analysis.revision === base);
  output("key", key);
  output("analysis", previous?.key || "");
  output("base", base);
  output("date", date);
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
if (import.meta.main) {
  if (process.argv[2] === "prepare") await prepare();
  else if (process.argv[2] === "baseline") await setBaseline();
  else throw new Error("Expected prepare or baseline");
}
