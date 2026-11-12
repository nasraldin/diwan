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

await describe("authorize", async () => {
  await it("allows an approved model whose identity comes from a trusted source", () => {
    assert.equal(authorize(approved, trusted).allowed, true);
  });

  await it("denies an unknown model", () => {
    assert.equal(authorize(approved, { ...trusted, model: "unknown-model" }).allowed, false);
  });

  await it("denies a missing identity", () => {
    assert.equal(authorize(approved, {}).allowed, false);
    assert.equal(authorize(approved, undefined).allowed, false);
  });

  await it("denies a self-declared identity", () => {
    assert.equal(authorize(approved, { ...trusted, identitySource: "self" }).allowed, false);
    assert.equal(authorize(approved, { ...trusted, identitySource: undefined }).allowed, false);
  });

  await it("denies a future model until it is approved", () => {
    assert.equal(authorize(approved, { ...trusted, model: "claude-opus-6" }).allowed, false);
  });

  await it("denies an unsupported provider, even with an approved model name", () => {
    assert.equal(authorize(approved, { ...trusted, provider: "unknown-lab" }).allowed, false);
    assert.equal(authorize(approved, { ...trusted, provider: "openai" }).allowed, false);
  });

  await it("denies a near match: another version, case or prefix of an approved id", () => {
    for (const model of ["claude-opus-5-6", "Claude-Opus-5-5", "claude-opus", "claude-opus-5-5 "]) {
      assert.equal(authorize(approved, { ...trusted, model }).allowed, false, model);
    }
  });

  await it("denies a tool name offered as the identity source", () => {
    for (const identitySource of ["claude-code", "codex", "cursor", "copilot", "gemini-cli"]) {
      assert.equal(authorize(approved, { ...trusted, identitySource }).allowed, false);
    }
  });

  await it("denies everything when the policy is missing or invalid", () => {
    assert.equal(authorize(null, trusted).allowed, false);
    assert.equal(authorize({ ...approved, defaultDecision: "allow" }, trusted).allowed, false);
  });

  await it("denies everything under the repository policy, which has no trusted source yet", async () => {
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

await describe("validatePolicy", async () => {
  await it("rejects a wildcard model", () => {
    const policy = {
      ...approved,
      authorizedModels: [{ ...approved.authorizedModels[0], model: "claude-*" }],
    };
    assert.notDeepEqual(validatePolicy(policy), []);
    assert.equal(authorize(policy, { ...trusted, model: "claude-*" }).allowed, false);
  });

  await it("rejects an authorised entry that is not approved or has no approver", () => {
    const proposed = { ...approved.authorizedModels[0], status: "proposed" };
    assert.notDeepEqual(validatePolicy({ ...approved, authorizedModels: [proposed] }), []);
    const anonymous = { ...approved.authorizedModels[0] };
    delete anonymous.approvedBy;
    assert.notDeepEqual(validatePolicy({ ...approved, authorizedModels: [anonymous] }), []);
  });

  await it("rejects an approved candidate", () => {
    const candidate = { ...approved.candidateModels[0], status: "approved" };
    assert.notDeepEqual(validatePolicy({ ...approved, candidateModels: [candidate] }), []);
  });

  await it("accepts a candidate named only by family, and never lets it authorise", () => {
    const family = { provider: "anthropic", family: "claude-opus", status: "proposed" };
    const policy = { ...approved, candidateModels: [family] };
    assert.deepEqual(validatePolicy(policy), []);
    assert.equal(authorize(policy, { ...trusted, model: "claude-opus" }).allowed, false);
    // The same entry in authorizedModels is invalid: an authorised model needs an exact id.
    const promoted = { ...family, status: "approved", approvedBy: "@nasraldin" };
    assert.notDeepEqual(validatePolicy({ ...approved, authorizedModels: [promoted] }), []);
  });

  await it("keeps every candidate in the repository policy unauthorised", async () => {
    const policy = JSON.parse(
      await readFile(new URL("../../config/agent-policy.json", import.meta.url), "utf8"),
    );
    assert.ok(policy.candidateModels.length > 0);
    for (const candidate of policy.candidateModels) {
      const model = candidate.model ?? candidate.family;
      for (const identitySource of ["self", "ci-runner", undefined]) {
        const request = { provider: candidate.provider, model, identitySource };
        assert.equal(authorize(policy, request).allowed, false, `${candidate.provider}/${model}`);
      }
    }
  });

  await it("rejects enforcement without a trusted identity source", () => {
    assert.notDeepEqual(validatePolicy({ ...approved, trustedIdentitySources: [] }), []);
  });
});
