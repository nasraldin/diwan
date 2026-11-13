import { z } from "zod";

import { ActionId } from "../actions.js";
import { Id, RepoPath, Risk, Timestamp, Usd } from "../primitives.js";
import { publish } from "../registry.js";
import { Channel } from "./notification.js";

/** docs/04 §3.3. `escalated` returns to `pending` with a wider audience. */
export const ApprovalState = publish(
  z.enum(["pending", "approved", "denied", "expired", "auto_approved", "escalated"]),
  "ApprovalState",
);
export type ApprovalState = z.infer<typeof ApprovalState>;

export const DiffStats = publish(
  z.object({
    files: z.int().nonnegative(),
    additions: z.int().nonnegative(),
    deletions: z.int().nonnegative(),
  }),
  "DiffStats",
);
export type DiffStats = z.infer<typeof DiffStats>;

/** What the approval card shows as evidence. */
export const ApprovalContext = publish(
  z.object({
    branch: z.string().min(1).nullable().default(null),
    paths: z.array(RepoPath).describe("Repository paths the action touches"),
    diffStats: DiffStats.nullable().default(null),
    costUsd: Usd.nullable().default(null).describe("Cost so far"),
  }),
  "ApprovalContext",
);
export type ApprovalContext = z.infer<typeof ApprovalContext>;

/** Who decided, and through which channel. */
export const ApprovalDecider = publish(
  z.object({ deviceId: Id.nullable().default(null), channel: Channel }),
  "ApprovalDecider",
);
export type ApprovalDecider = z.infer<typeof ApprovalDecider>;

export const Approval = publish(
  z.object({
    id: Id,
    workItemId: Id.nullable().default(null),
    runId: Id.nullable().default(null),
    action: ActionId,
    context: ApprovalContext,
    risk: Risk,
    policyRuleId: Id.nullable().default(null).describe("Null when the catalog default applied"),
    lockedAt: Timestamp.nullable().default(null),
    state: ApprovalState,
    decidedBy: ApprovalDecider.nullable().default(null),
    decidedAt: Timestamp.nullable().default(null),
    note: z.string().min(1).nullable().default(null),
    expiresAt: Timestamp.nullable().default(null),
  }),
  "Approval",
);
export type Approval = z.infer<typeof Approval>;
