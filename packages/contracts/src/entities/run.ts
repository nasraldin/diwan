import { z } from "zod";

import { ValidationMessage as M } from "../messages.js";
import { GitSha, Id, RunUsage, Timestamp, TokenUsage, Usd } from "../primitives.js";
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

/**
 * One attempt by one agent on one task. A run started on a local folder (DIW-113, before the
 * board exists) has no work item or agent profile: its title and key are its own.
 */
export const Run = publish(
  z.object({
    id: Id,
    workItemId: Id.nullable().describe("Null for a run started on a local folder"),
    profileId: Id.nullable().describe("Null for a run started on a local folder"),
    providerAccountId: Id,
    runnerId: Id,
    adapter: z.string().min(1).describe("AgentAdapter id, e.g. claude-code"),
    taskKey: z
      .string()
      .regex(/^[A-Z]{2,5}-[1-9]\d*$/)
      .describe("e.g. AJR-147, or RUN-12 for a run on a folder"),
    title: z.string().trim().min(1).max(200).describe("The task's title"),
    branch: z.string().min(1).describe("diwan/<taskKey>-<slug>"),
    folder: z
      .string()
      .min(1)
      .nullable()
      .default(null)
      .describe("The local folder of a run on a folder"),
    stage: RunStage,
    state: RunState,
    activity: z.string().describe("Latest plain-language summary"),
    criteriaProgress: z
      .object({ met: z.int().nonnegative(), total: z.int().nonnegative() })
      .refine((progress) => progress.met <= progress.total, {
        message: M.criteriaProgress,
        path: ["met"],
      }),
    startedAt: Timestamp.nullable().default(null),
    endedAt: Timestamp.nullable().default(null),
    durationMs: z.int().nonnegative().nullable().default(null),
    usage: RunUsage,
    handoffFrom: Id.nullable().default(null).describe("Previous run this continues"),
    checkpointSha: GitSha.nullable().default(null),
  }),
  "Run",
);
export type Run = z.infer<typeof Run>;

export const UsageRecord = publish(
  z.object({
    runId: Id,
    providerAccountId: Id,
    at: Timestamp,
    tokens: TokenUsage,
    costUsd: Usd,
    exact: z.boolean(),
  }),
  "UsageRecord",
);
export type UsageRecord = z.infer<typeof UsageRecord>;
