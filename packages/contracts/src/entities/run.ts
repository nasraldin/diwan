import { z } from "zod";

import { ValidationMessage as M } from "../messages.js";
import { GitSha, Id, RunUsage, Timestamp, TokenUsage, Usd } from "../primitives.js";
import { publish } from "../registry.js";
import { WorkItemKey } from "./work-item.js";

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
 * Why a run is paused. `requested`: the owner paused it. `runner_stopping`: its machine's
 * runner shut down. `outbox_full`: the server did not take its events for too long.
 * `rate_limited`: its provider's limit was reached. `machine_lost`: its machine came back
 * without it (restarted, reset) or answered that it does not have it. `machine_revoked`: its
 * machine was removed from Moca Studio.
 */
export const RunPauseReason = publish(
  z.enum([
    "requested",
    "runner_stopping",
    "outbox_full",
    "rate_limited",
    "machine_lost",
    "machine_revoked",
  ]),
  "RunPauseReason",
);
export type RunPauseReason = z.infer<typeof RunPauseReason>;

/**
 * One attempt by one agent on one task. A run started on a local folder (DIW-113, before the
 * board exists) has no work item or agent profile: its title and key are its own.
 */
export const Run = publish(
  z
    .object({
      id: Id,
      workItemId: Id.nullable().default(null).describe("Null for a run started on a local folder"),
      profileId: Id.nullable().default(null).describe("Null for a run started on a local folder"),
      providerAccountId: Id,
      runnerId: Id,
      adapter: z.string().min(1).describe("AgentAdapter id, e.g. claude-code"),
      taskKey: WorkItemKey.describe("e.g. AJR-147, or RUN-12 for a run on a folder"),
      title: z.string().trim().min(1).max(200).describe("The task's title"),
      branch: z.string().min(1).describe("moca/<taskKey>-<slug>"),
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
      pauseReason: RunPauseReason.nullable()
        .default(null)
        .describe("Why the run is paused; null unless state is paused"),
    })
    .refine((run) => (run.state === "paused") === (run.pauseReason !== null), {
      message: M.pauseReason,
      path: ["pauseReason"],
    }),
  "Run",
);
export type Run = z.infer<typeof Run>;

/** One `usage` run event, kept with its time and account (docs/04, FR-38). */
export const UsageRecord = publish(
  z.object({
    runId: Id,
    providerAccountId: Id,
    at: Timestamp,
    tokens: TokenUsage,
    costUsd: Usd.nullable().default(null).describe("Null when the tokens have no known price"),
    exact: z.boolean(),
  }),
  "UsageRecord",
);
export type UsageRecord = z.infer<typeof UsageRecord>;
