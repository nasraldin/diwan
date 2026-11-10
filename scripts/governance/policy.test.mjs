import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { authorize, validatePolicy } from "./policy.mjs";

const approved = {
  version: 1,
  enforcement: "enforced",
  defaultDecision: "deny",
  trustedIdentitySources: ["ci-runner"],
  authorizedModels: [
    {
      provider: "anthropic",
      model: "claude-opus-5-5",
      status: "approved",
      approvedBy: "@nasraldin",
    },
  ],
  candidateModels: [{ provider: "anthropic", model: "claude-opus-6", status: "proposed" }],
};
const trusted = { provider: "anthropic", model: "claude-opus-5-5", identitySource: "ci-runner" };

describe("authorize", () => {
  it("allows an approved model whose identity comes from a trusted source", () => {
    assert.equal(authorize(approved, trusted).allowed, true);
  });

  it("denies an unknown model", () => {
    assert.equal(authorize(approved, { ...trusted, model: "unknown-model" }).allowed, false);
  });

  it("denies a missing identity", () => {
    assert.equal(authorize(approved, {}).allowed, false);
    assert.equal(authorize(approved, undefined).allowed, false);
  });

  it("denies a self-declared identity", () => {
    assert.equal(authorize(approved, { ...trusted, identitySource: "self" }).allowed, false);
    assert.equal(authorize(approved, { ...trusted, identitySource: undefined }).allowed, false);
  });

  it("denies a future model until it is approved", () => {
    assert.equal(authorize(approved, { ...trusted, model: "claude-opus-6" }).allowed, false);
  });

  it("denies everything when the policy is missing or invalid", () => {
    assert.equal(authorize(null, trusted).allowed, false);
    assert.equal(authorize({ ...approved, defaultDecision: "allow" }, trusted).allowed, false);
  });

  it("denies everything under the repository policy, which has no trusted source yet", async () => {
    const policy = JSON.parse(
      await readFile(new URL("../../config/agent-policy.json", import.meta.url), "utf8"),
    );
    assert.deepEqual(validatePolicy(policy), []);
    assert.equal(authorize(policy, trusted).allowed, false);
    assert.equal(
      authorize(policy, { provider: "anthropic", model: "claude-opus", identitySource: "self" })
        .allowed,
      false,
    );
  });
});

describe("validatePolicy", () => {
  it("rejects a wildcard model", () => {
    const policy = {
      ...approved,
      authorizedModels: [{ ...approved.authorizedModels[0], model: "claude-*" }],
    };
    assert.notDeepEqual(validatePolicy(policy), []);
    assert.equal(authorize(policy, { ...trusted, model: "claude-*" }).allowed, false);
  });

  it("rejects an authorised entry that is not approved or has no approver", () => {
    const proposed = { ...approved.authorizedModels[0], status: "proposed" };
    assert.notDeepEqual(validatePolicy({ ...approved, authorizedModels: [proposed] }), []);
    const { approvedBy: _approvedBy, ...anonymous } = approved.authorizedModels[0];
    assert.notDeepEqual(validatePolicy({ ...approved, authorizedModels: [anonymous] }), []);
  });

  it("rejects an approved candidate", () => {
    const candidate = { ...approved.candidateModels[0], status: "approved" };
    assert.notDeepEqual(validatePolicy({ ...approved, candidateModels: [candidate] }), []);
  });

  it("rejects enforcement without a trusted identity source", () => {
    assert.notDeepEqual(validatePolicy({ ...approved, trustedIdentitySources: [] }), []);
  });
});
