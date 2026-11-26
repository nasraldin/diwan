import assert from "node:assert/strict";
import test from "node:test";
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

test("reuses a visible private project", async () => {
  const mock = requests(privateProject);
  await ensurePrivateProject(key, mock.request);
  assert.deepEqual(mock.calls, [lookup]);
});

test("denied lookup fails without attempting creation", async () => {
  const mock = requests(failure(403, "Forbidden"));
  await assert.rejects(ensurePrivateProject(key, mock.request), /denied Browse access/);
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
