import { z } from "zod";

import { ActionId, AutonomyMode } from "../actions.js";
import { ValidationMessage as M } from "../messages.js";
import {
  Id,
  NumericComparison,
  RepoPath,
  Risk,
  TimeZone,
  Timestamp,
  Usd,
  WeeklyWindow,
} from "../primitives.js";
import { publish } from "../registry.js";
import { AgentRole } from "./agent-profile.js";
import { Provider } from "./provider-account.js";

/** Scope levels, most general first (docs/07 §2). The most specific scope wins. */
export const ScopeLevel = publish(
  z.enum(["global", "workspace", "project", "agentProfile", "workItem", "run"]),
  "ScopeLevel",
);
export type ScopeLevel = z.infer<typeof ScopeLevel>;

/** Where a rule or setting value is defined. `refId` is null only at Global. */
export const Scope = publish(
  z
    .object({ level: ScopeLevel, refId: Id.nullable().default(null) })
    .refine((scope) => (scope.level === "global") === (scope.refId === null), {
      message: M.scopeRefId,
      path: ["refId"],
    }),
  "Scope",
);
export type Scope = z.infer<typeof Scope>;

/** Days and hours a rule applies. */
export const TimeWindow = WeeklyWindow;
export type TimeWindow = WeeklyWindow;

/** Supported rule conditions (docs/07 §5). Every condition given must match. */
export const PolicyConditions = publish(
  z.object({
    branch: z.string().min(1).optional().describe("Branch name or glob"),
    paths: z.array(z.string().min(1)).min(1).optional().describe("Globs"),
    labels: z.array(z.string().min(1)).min(1).optional(),
    diffLines: NumericComparison.optional(),
    filesChanged: NumericComparison.optional(),
    costUsd: NumericComparison.optional(),
    provider: Provider.optional(),
    profile: z.string().min(1).optional(),
    timeWindow: TimeWindow.optional(),
    risk: Risk.optional(),
  }),
  "PolicyConditions",
);
export type PolicyConditions = z.infer<typeof PolicyConditions>;

export const PolicyRule = publish(
  z.object({
    id: Id,
    scope: Scope,
    action: ActionId,
    conditions: PolicyConditions,
    mode: AutonomyMode,
    requireReview: z
      .array(AgentRole)
      .default([])
      .describe("Roles that must pass review before the action runs (docs/07 §5)"),
    perTaskUsd: Usd.nullable()
      .default(null)
      .describe("Per-task spending limit for budget.exceed (docs/07 §5)"),
    locked: z.boolean(),
    version: z.int().positive(),
    createdBy: z
      .enum(["user", "approval:allowAlways", "approval:proposal"])
      .describe(
        "You; an approval's “Always allow here”; or an approved proposal from an agent or the Assistant",
      ),
    createdAt: Timestamp,
  }),
  "PolicyRule",
);
export type PolicyRule = z.infer<typeof PolicyRule>;

/**
 * The published schemas stay open so older API clients keep decoding when fields are added
 * (docs/03). The policy engine reads rules strictly instead: a misspelt or unknown key
 * (`branches` for `branch`, `lockd`) would otherwise be dropped and turn a conditional rule into
 * an unconditional one, so it makes the whole policy unreadable and every action is refused.
 */
const StrictScope = z
  .strictObject({ level: ScopeLevel, refId: Id.nullable().default(null) })
  .refine((scope) => (scope.level === "global") === (scope.refId === null), {
    message: M.scopeRefId,
    path: ["refId"],
  });

/** {@link PolicyConditions}, refusing unknown keys at every depth. */
export const StrictPolicyConditions = PolicyConditions.extend({
  timeWindow: WeeklyWindow.strict().optional(),
}).strict();

/** {@link PolicyRule}, refusing unknown keys at every depth: what the policy engine accepts. */
export const StrictPolicyRule = PolicyRule.extend({
  scope: StrictScope,
  conditions: StrictPolicyConditions,
}).strict();

/** Every policy rule in force, as the policy engine reads them (strict). Rule ids are unique. */
export const PolicyRuleSet = z.array(StrictPolicyRule).superRefine((rules, ctx) => {
  const seen = new Set<string>();
  rules.forEach((rule, index) => {
    if (seen.has(rule.id)) {
      ctx.addIssue({ code: "custom", message: M.ruleIdsUnique, path: [index, "id"] });
    }
    seen.add(rule.id);
  });
});
export type PolicyRuleSet = z.infer<typeof PolicyRuleSet>;

/**
 * Where an action happens: the ids of each scope level below Global (docs/07 §2). A level is
 * left `null` when the action is not inside one. Each id needs the level above it, so a caller
 * cannot skip a level whose rules or locks would apply: a project needs its workspace, a work
 * item its project, and a run its work item and agent profile.
 */
export const ScopeChain = z
  .strictObject({
    workspaceId: Id.nullable().default(null),
    projectId: Id.nullable().default(null),
    agentProfileId: Id.nullable().default(null),
    workItemId: Id.nullable().default(null),
    runId: Id.nullable().default(null),
  })
  .superRefine((chain, ctx) => {
    const needs = (field: keyof typeof chain, parent: keyof typeof chain): void => {
      if (chain[field] !== null && chain[parent] === null) {
        ctx.addIssue({ code: "custom", message: M.scopeChain, path: [parent] });
      }
    };
    needs("projectId", "workspaceId");
    needs("workItemId", "projectId");
    needs("runId", "workItemId");
    needs("runId", "agentProfileId");
  });
export type ScopeChain = z.infer<typeof ScopeChain>;

/**
 * What the policy engine knows about one action (docs/07 §5, §6). `now` and `timeZone` make the
 * decision a pure function of its input. A `null` fact is unknown: a rule whose condition needs it
 * applies only when that makes the decision stricter.
 */
export const ActionContext = z.strictObject({
  scope: ScopeChain,
  now: Timestamp.describe("The time of the action; time windows are read in `timeZone`"),
  timeZone: TimeZone.describe("The owner's time zone"),
  branch: z.string().min(1).nullable().default(null),
  isDefaultBranch: z
    .boolean()
    .nullable()
    .default(null)
    .describe("Whether `branch` is the repository's default branch; unknown counts as yes"),
  paths: z
    .array(RepoPath)
    .nullable()
    .default(null)
    .describe("Repository-relative paths the action touches"),
  labels: z.array(z.string().min(1)).nullable().default(null).describe("Labels of the work item"),
  diffLines: z.int().nonnegative().nullable().default(null),
  filesChanged: z.int().nonnegative().nullable().default(null),
  costUsd: Usd.nullable().default(null).describe("Cost of the work item so far"),
  provider: z.string().min(1).nullable().default(null),
  profile: z.string().min(1).nullable().default(null),
  risk: Risk.nullable().default(null).describe("Raises the action's risk; never lowers it"),
});
export type ActionContext = z.infer<typeof ActionContext>;

/** Who proposes a policy change. Agents and the Assistant can only propose (P4). */
export const PolicyChangeSource = z.enum(["owner", "assistant", "agent"]);
export type PolicyChangeSource = z.infer<typeof PolicyChangeSource>;

/**
 * A rule as proposed. Provenance (`createdBy`, `createdAt`) and `version` are assigned by the
 * server from who is asking, never taken from the proposal, so they are refused here.
 */
export const PolicyRuleDraft = z.strictObject(
  StrictPolicyRule.omit({ createdBy: true, createdAt: true, version: true }).shape,
);
export type PolicyRuleDraft = z.infer<typeof PolicyRuleDraft>;

/** A proposed change to the policy rules: add or replace one rule, or remove one. */
export const PolicyChange = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("set"), proposedBy: PolicyChangeSource, rule: PolicyRuleDraft }),
  z.strictObject({ kind: z.literal("remove"), proposedBy: PolicyChangeSource, ruleId: Id }),
]);
export type PolicyChange = z.infer<typeof PolicyChange>;
