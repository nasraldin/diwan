import { z } from "zod";

import { ActionId, AutonomyMode } from "../actions.js";
import { ValidationMessage as M } from "../messages.js";
import { Id, NumericComparison, Risk, Timestamp, Usd, WeeklyWindow } from "../primitives.js";
import { publish } from "../registry.js";
import { AgentRole } from "./agent-profile.js";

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
    provider: z.string().min(1).optional(),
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
    createdBy: z.enum(["user", "approval:allowAlways"]),
    createdAt: Timestamp,
  }),
  "PolicyRule",
);
export type PolicyRule = z.infer<typeof PolicyRule>;
