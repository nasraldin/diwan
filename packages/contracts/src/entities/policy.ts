import { z } from "zod";

import { ActionId, AutonomyMode } from "../actions.js";
import { ClockTime, Id, JsonValue, NumericComparison, Risk, Timestamp } from "../primitives.js";
import { publish } from "../registry.js";

/** Scope levels, most general first (docs/07 §2). The most specific scope wins. */
export const ScopeLevel = publish(
  z.enum(["global", "workspace", "project", "agentProfile", "workItem", "run"]),
  "ScopeLevel",
);
export type ScopeLevel = z.infer<typeof ScopeLevel>;

/** Where a rule or setting value is defined. `refId` is null only at Global. */
export const Scope = publish(
  z
    .object({ level: ScopeLevel, refId: Id.nullable() })
    .refine((scope) => (scope.level === "global") === (scope.refId === null), {
      message: "refId is null at global scope and required at every other scope",
      path: ["refId"],
    }),
  "Scope",
);
export type Scope = z.infer<typeof Scope>;

/** Days (ISO weekday, 1 = Monday) and hours a rule applies. */
export const TimeWindow = publish(
  z.object({
    days: z.array(z.int().min(1).max(7)).min(1).max(7),
    start: ClockTime,
    end: ClockTime,
  }),
  "TimeWindow",
);
export type TimeWindow = z.infer<typeof TimeWindow>;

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
    locked: z.boolean(),
    version: z.int().positive(),
    createdBy: z.enum(["user", "approval:allowAlways"]),
    createdAt: Timestamp,
  }),
  "PolicyRule",
);
export type PolicyRule = z.infer<typeof PolicyRule>;

/** A stored setting value at one scope. The value is checked against the setting's schema. */
export const Setting = publish(
  z.object({
    key: z.string().min(1).describe("Settings catalog key"),
    scope: Scope,
    value: JsonValue.describe("Checked against the setting's own schema"),
    locked: z.boolean(),
    version: z.int().positive(),
  }),
  "Setting",
);
export type Setting = z.infer<typeof Setting>;
