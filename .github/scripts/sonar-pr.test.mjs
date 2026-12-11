import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { ensurePrivateProject } from "./sonar-pr.mjs";

const key = "example-pr-1-base";
const privateProject = { component: { visibility: "private" } };
const failure = (status, message) => Object.assign(new Error(message), { status });

function requests(...responses) {
  const calls = [];
  return {
    calls,
    async request(method, path, fields) {
      assert.equal(fields.component ?? fields.project, key);
      calls.push([method, path]);
      assert.ok(responses.length, "unexpected Sonar request");
      const result = responses.shift();
      if (result instanceof Error) throw result;
      return result;
    },
  };
}

const lookup = ["GET", "components/show"];
const create = ["POST", "projects/create"];

test("reuses the dated merge-base analysis after a newer analysis exists", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "sonar-pr-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_AUTHOR_DATE: "2026-11-22T17:15:00+04:00",
        GIT_COMMITTER_DATE: "2026-11-23T01:15:00+04:00",
      },
    }).trim();
  git("init", "--quiet");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.test",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "--allow-empty",
    "--quiet",
    "-m",
    "Baseline",
  );
  const base = git("rev-parse", "HEAD");

  const responses = {
    "/api/components/show": privateProject,
    "/api/qualitygates/get_by_project": { qualityGate: { name: "Fixture gate" } },
  };
  const server = createServer((request, response) => {
    const url = new URL(request.url, "http://localhost");
    const datedLookup =
      url.searchParams.get("from") === "2026-11-22" && url.searchParams.get("to") === "2026-11-22";
    const result =
      url.pathname === "/api/project_analyses/search"
        ? {
            analyses: datedLookup
              ? [{ revision: base, key: "baseline" }]
              : [{ revision: "newer", key: "head-analysis" }],
          }
        : responses[url.pathname];
    response.writeHead(result ? 200 : 404, { "Content-Type": "application/json" });
    response.end(JSON.stringify(result ?? {}));
  });
  await once(server.listen(0, "127.0.0.1"), "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const output = join(cwd, "output");
  const script = fileURLToPath(new URL("./sonar-pr.mjs", import.meta.url));
  const { stdout: prepared } = await promisify(execFile)(process.execPath, [script, "prepare"], {
    cwd,
    env: {
      ...process.env,
      BASE_SHA: base,
      BASELINE_DIR: join(cwd, "baseline-worktree"),
      GITHUB_OUTPUT: output,
      PR_NUMBER: "1",
      SONAR_HOST_URL: `http://127.0.0.1:${server.address().port}`,
      SONAR_PROJECT_KEY: "example",
      SONAR_TOKEN: "fixture",
    },
  });
  assert.equal(existsSync(output), false);
  assert.match(prepared, /^date=2026-11-22T21:15:00\+0000$/m);
  assert.match(prepared, /^analysis=baseline$/m);
});

test("sets the baseline when SonarQube returns HTTP 200 with an empty body", async (t) => {
  const requests = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk.toString();
    requests.push([request.method, request.url, Object.fromEntries(new URLSearchParams(body))]);
    response.writeHead(200);
    response.end();
  });
  await once(server.listen(0, "127.0.0.1"), "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const script = fileURLToPath(new URL("./sonar-pr.mjs", import.meta.url));
  await promisify(execFile)(process.execPath, [script, "baseline"], {
    env: {
      ...process.env,
      BASELINE_ANALYSIS: "baseline",
      PR_PROJECT: key,
      SONAR_HOST_URL: `http://127.0.0.1:${server.address().port}`,
      SONAR_TOKEN: "fixture",
    },
  });
  assert.deepEqual(requests, [
    [
      "POST",
      "/api/new_code_periods/set",
      {
        project: key,
        branch: "main",
        type: "SPECIFIC_ANALYSIS",
        value: "baseline",
      },
    ],
  ]);
});

test("reuses a visible private project", async () => {
  const mock = requests(privateProject);
  await ensurePrivateProject(key, mock.request);
  assert.deepEqual(mock.calls, [lookup]);
});

test("denied lookup fails without attempting creation", async () => {
  const mock = requests(failure(403, "Forbidden"));
  await assert.rejects(
    ensurePrivateProject(key, mock.request),
    /denied Browse access.*SONAR_TOKEN/,
  );
  assert.deepEqual(mock.calls, [lookup]);
});

for (const [scenario, response] of [
  ["successful creation", {}],
  ["concurrent creation", failure(400, "A similar key already exists")],
]) {
  test(scenario + " verifies the private project", async () => {
    const mock = requests(failure(404, "Missing"), response, privateProject);
    await ensurePrivateProject(key, mock.request);
    assert.deepEqual(mock.calls, [lookup, create, lookup]);
  });
}

test("a duplicate key still requires access to the exact private project", async () => {
  const mock = requests(
    failure(404, "Missing"),
    failure(409, "Conflict"),
    failure(403, "Forbidden"),
  );
  await assert.rejects(ensurePrivateProject(key, mock.request), /denied Browse access/);
});

test("refuses a public project and preserves unrelated creation failures", async () => {
  await assert.rejects(
    ensurePrivateProject(key, requests({ component: { visibility: "public" } }).request),
    /must be private/,
  );
  const mock = requests(failure(404, "Missing"), failure(400, "Invalid key"));
  await assert.rejects(ensurePrivateProject(key, mock.request), /Invalid key/);
  assert.deepEqual(mock.calls, [lookup, create]);
});
