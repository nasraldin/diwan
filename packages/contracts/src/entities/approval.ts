import { z } from "zod";

import { ActionId } from "../actions.js";
import { Id, Risk, Timestamp, Usd } from "../primitives.js";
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
    branch: z.string().min(1).nullable(),
    paths: z.array(z.string().min(1)),
    diffStats: DiffStats.nullable(),
    costUsd: Usd.nullable().describe("Cost so far"),
  }),
  "ApprovalContext",
);
export type ApprovalContext = z.infer<typeof ApprovalContext>;

/** Who decided, and through which channel. */
export const ApprovalDecider = publish(
  z.object({ deviceId: Id.nullable(), channel: Channel }),
  "ApprovalDecider",
);
export type ApprovalDecider = z.infer<typeof ApprovalDecider>;

export const Approval = publish(
  z.object({
    id: Id,
    workItemId: Id.nullable(),
    runId: Id.nullable(),
    action: ActionId,
    context: ApprovalContext,
    risk: Risk,
    policyRuleId: Id.nullable().describe("Null when the catalog default applied"),
    lockedAt: Timestamp.nullable(),
    state: ApprovalState,
    decidedBy: ApprovalDecider.nullable(),
    decidedAt: Timestamp.nullable(),
    note: z.string().min(1).nullable(),
    expiresAt: Timestamp.nullable(),
  }),
  "Approval",
);
export type Approval = z.infer<typeof Approval>;
