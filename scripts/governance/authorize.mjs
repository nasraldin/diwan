#!/usr/bin/env node
/**
 * Preflight: may this model change the repository? Exits 0 when allowed, 1 when denied.
 *
 *   node scripts/governance/authorize.mjs --provider <id> --model <id> [--identity-source <id>]
 *
 * Advisory: an agent can pass any values here. It is a real control only where a trusted
 * system supplies the identity (docs/engineering/agent-governance.md §5).
 */
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { authorize } from "./policy.mjs";

const { values } = parseArgs({
  options: {
    provider: { type: "string" },
    model: { type: "string" },
    "identity-source": { type: "string" },
    policy: {
      type: "string",
      default: new URL("../../config/agent-policy.json", import.meta.url).pathname,
    },
  },
});

let policy;
try {
  policy = JSON.parse(await readFile(values.policy, "utf8"));
} catch {
  policy = null;
}
const decision = authorize(policy, {
  provider: values.provider,
  model: values.model,
  identitySource: values["identity-source"],
});
console.log(`${decision.allowed ? "allowed" : "denied"}: ${decision.reason}`);
process.exitCode = decision.allowed ? 0 : 1;
