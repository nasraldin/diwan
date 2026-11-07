import { z } from "zod";

import { GitSha, Id, Timestamp, TokenCount, Usd } from "../primitives.js";
import { publish } from "../registry.js";

export const RunStage = publish(z.enum(["plan", "implement", "review", "qa", "fix"]), "RunStage");
export type RunStage = z.infer<typeof RunStage>;

/** docs/04 §3.2. */
export const RunState = publish(
  z.enum([
    "queued",
    "starting",
    "running",
    "waiting",
    "paused",
    "rate_limited",
    "handed_off",
    "succeeded",
    "failed",
    "cancelled",
  ]),
  "RunState",
);
export type RunState = z.infer<typeof RunState>;

/** Token counts and cost. `exact` is false when estimated from a subscription. */
export const RunUsage = publish(
  z.object({
    inputTokens: TokenCount,
    outputTokens: TokenCount,
    cacheTokens: TokenCount,
    costUsd: Usd,
    exact: z.boolean(),
  }),
  "RunUsage",
);
export type RunUsage = z.infer<typeof RunUsage>;

/** One attempt by one agent on one task. */
export const Run = publish(
  z.object({
    id: Id,
    workItemId: Id,
    profileId: Id,
    providerAccountId: Id,
    runnerId: Id,
    stage: RunStage,
    state: RunState,
    activity: z.string().describe("Latest plain-language summary"),
    criteriaProgress: z
      .object({ met: z.int().nonnegative(), total: z.int().nonnegative() })
      .refine((progress) => progress.met <= progress.total, { message: "met cannot exceed total" }),
    startedAt: Timestamp.nullable(),
    endedAt: Timestamp.nullable(),
    durationMs: z.int().nonnegative().nullable(),
    usage: RunUsage,
    handoffFrom: Id.nullable().describe("Previous run this continues"),
    checkpointSha: GitSha.nullable(),
  }),
  "Run",
);
export type Run = z.infer<typeof Run>;

export const UsageRecord = publish(
  z.object({
    runId: Id,
    providerAccountId: Id,
    at: Timestamp,
    tokens: z.object({
      inputTokens: TokenCount,
      outputTokens: TokenCount,
      cacheTokens: TokenCount,
    }),
    costUsd: Usd,
    exact: z.boolean(),
  }),
  "UsageRecord",
);
export type UsageRecord = z.infer<typeof UsageRecord>;
