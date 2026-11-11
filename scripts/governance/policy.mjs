/**
 * The agent model policy (config/agent-policy.json, docs/engineering/agent-governance.md).
 *
 * `validatePolicy` rejects a policy that could authorise more than it names; `authorize` decides
 * one request. Both fail closed: anything unknown, missing or malformed is a denial.
 */

const ID = /^[a-z0-9][a-z0-9._-]*$/;
const STATUSES = new Set(["approved", "proposed", "deprecated", "revoked"]);

/** Returns the problems with a policy; an empty list means it is valid. */
export function validatePolicy(policy) {
  const problems = [];
  if (policy === null || typeof policy !== "object" || Array.isArray(policy)) {
    return ["policy is not an object"];
  }
  if (policy.version !== 1) problems.push("version must be 1");
  if (policy.defaultDecision !== "deny") problems.push('defaultDecision must be "deny"');
  if (!["advisory", "enforced"].includes(policy.enforcement)) {
    problems.push('enforcement must be "advisory" or "enforced"');
  }
  for (const key of ["trustedIdentitySources", "authorizedModels", "candidateModels"]) {
    if (!Array.isArray(policy[key])) problems.push(`${key} must be a list`);
  }
  if (problems.length > 0) return problems;

  if (policy.enforcement === "enforced" && policy.trustedIdentitySources.length === 0) {
    problems.push("enforcement cannot be enforced without a trusted identity source");
  }
  policy.trustedIdentitySources.forEach((source, index) => {
    if (typeof source !== "string" || !ID.test(source)) {
      problems.push(`trustedIdentitySources[${index}] must be a lower-case id`);
    }
  });

  const seen = new Set();
  const check = (entry, where, mustBeApproved) => {
    if (entry === null || typeof entry !== "object") {
      problems.push(`${where} must be an object`);
      return;
    }
    // A candidate whose exact id is not known yet names only its family. It can never be
    // authorised in that form: authorizedModels always needs an exact model id.
    const unpinned = !mustBeApproved && entry.model === undefined;
    for (const field of unpinned ? ["provider", "family"] : ["provider", "model"]) {
      if (typeof entry[field] !== "string" || !ID.test(entry[field])) {
        problems.push(`${where}.${field} must be an exact lower-case id, with no wildcard`);
      }
    }
    if (!STATUSES.has(entry.status)) problems.push(`${where}.status is not a known status`);
    if (mustBeApproved && entry.status !== "approved") {
      problems.push(`${where} is authorised but its status is not "approved"`);
    }
    const key = `${entry.provider}/${entry.model}`;
    if (mustBeApproved) {
      if (seen.has(key)) problems.push(`${where} duplicates ${key}`);
      seen.add(key);
    }
  };
  policy.authorizedModels.forEach((entry, index) => {
    check(entry, `authorizedModels[${index}]`, true);
    if (typeof entry?.approvedBy !== "string" || entry.approvedBy.length === 0) {
      problems.push(`authorizedModels[${index}].approvedBy must name who approved it`);
    }
  });
  policy.candidateModels.forEach((entry, index) => {
    check(entry, `candidateModels[${index}]`, false);
    if (entry?.status === "approved") {
      problems.push(`candidateModels[${index}] cannot be approved; move it to authorizedModels`);
    }
  });
  return problems;
}

/**
 * Decides whether a model may change the repository. `request` is `{ provider, model,
 * identitySource }`, where `identitySource` says how the identity was established.
 */
export function authorize(policy, request) {
  if (validatePolicy(policy).length > 0) return deny("the policy is invalid");
  const { provider, model, identitySource } = request ?? {};
  if (typeof provider !== "string" || typeof model !== "string") {
    return deny("the model identity is missing");
  }
  if (
    typeof identitySource !== "string" ||
    !policy.trustedIdentitySources.includes(identitySource)
  ) {
    return deny("the model identity does not come from a trusted source");
  }
  const entry = policy.authorizedModels.find(
    (candidate) => candidate.provider === provider && candidate.model === model,
  );
  if (entry === undefined) return deny(`${provider}/${model} is not an authorised model`);
  return {
    allowed: true,
    reason: `${provider}/${model} is authorised`,
    enforcement: policy.enforcement,
  };
}

function deny(reason) {
  return { allowed: false, reason };
}
