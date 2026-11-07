import { z } from "zod";

import { GitSha, Id, Timestamp, TokenCount, Usd } from "../primitives.js";
import { publish } from "../registry.js";

/** Normalised run event types every adapter emits (docs/03 §2.5). */
export const RunEventType = publish(
  z.enum([
    "started",
    "activity",
    "tool_call",
    "file_changed",
    "command",
    "question",
    "usage",
    "rate_limited",
    "checkpoint",
    "finished",
    "error",
  ]),
  "RunEventType",
);
export type RunEventType = z.infer<typeof RunEventType>;

/** How a run ended. */
export const RunOutcome = publish(z.enum(["succeeded", "failed", "cancelled"]), "RunOutcome");
export type RunOutcome = z.infer<typeof RunOutcome>;

const envelope = {
  runId: Id,
  seq: z.int().nonnegative().describe("Position in the run's append-only log"),
  at: Timestamp,
};

const event = <T extends RunEventType, P extends z.ZodObject>(type: T, payload: P) =>
  z.object({ ...envelope, type: z.literal(type), payload });

export const RunEvent = publish(
  z.discriminatedUnion("type", [
    event("started", z.object({ adapter: z.string().min(1), adapterVersion: z.string().min(1) })),
    event("activity", z.object({ summary: z.string().min(1).describe("Plain-language summary") })),
    event(
      "tool_call",
      z.object({
        tool: z.string().min(1),
        summary: z.string().min(1).describe("Plain-language summary"),
      }),
    ),
    event(
      "file_changed",
      z.object({
        path: z.string().min(1),
        change: z.enum(["added", "modified", "deleted", "renamed"]),
        previousPath: z.string().min(1).nullable().describe("Set when renamed"),
      }),
    ),
    event("command", z.object({ command: z.string().min(1), exitCode: z.int().nullable() })),
    event("question", z.object({ questionId: Id, text: z.string().min(1) })),
    event(
      "usage",
      z.object({
        inputTokens: TokenCount,
        outputTokens: TokenCount,
        cacheTokens: TokenCount,
        costUsd: Usd,
        exact: z.boolean(),
      }),
    ),
    event(
      "rate_limited",
      z.object({ resetAt: Timestamp.nullable().describe("Null when the provider gave no time") }),
    ),
    event("checkpoint", z.object({ sha: GitSha })),
    event("finished", z.object({ outcome: RunOutcome })),
    event("error", z.object({ message: z.string().min(1), retryable: z.boolean() })),
  ]),
  "RunEvent",
);
export type RunEvent = z.infer<typeof RunEvent>;
