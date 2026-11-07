import { z } from "zod";

import { GitSha, Id, RunUsage, Timestamp } from "../primitives.js";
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

/** One event variant, published as `RunEvent<Type>` so generated clients get named cases. */
const event = <T extends RunEventType, P extends z.ZodType>(type: T, payload: P) =>
  publish(
    z.object({ ...envelope, type: z.literal(type), payload }),
    `RunEvent${type.replace(/(^|_)([a-z])/g, (_match, _sep: string, letter: string) => letter.toUpperCase())}`,
  );

export const RunEventStarted = event(
  "started",
  z.object({ adapter: z.string().min(1), adapterVersion: z.string().min(1) }),
);
export const RunEventActivity = event(
  "activity",
  z.object({ summary: z.string().min(1).describe("Plain-language summary") }),
);
export const RunEventToolCall = event(
  "tool_call",
  z.object({
    tool: z.string().min(1),
    summary: z.string().min(1).describe("Plain-language summary"),
  }),
);
export const RunEventFileChanged = event(
  "file_changed",
  z.object({
    path: z.string().min(1),
    change: z.enum(["added", "modified", "deleted", "renamed"]),
    previousPath: z.string().min(1).nullable().default(null).describe("Set when renamed"),
  }),
);
export const RunEventCommand = event(
  "command",
  z.object({ command: z.string().min(1), exitCode: z.int().nullable().default(null) }),
);
export const RunEventQuestion = event(
  "question",
  z.object({ questionId: Id, text: z.string().min(1) }),
);
export const RunEventUsage = event("usage", RunUsage);
export const RunEventRateLimited = event(
  "rate_limited",
  z.object({
    resetAt: Timestamp.nullable().default(null).describe("Null when the provider gave no time"),
  }),
);
export const RunEventCheckpoint = event("checkpoint", z.object({ sha: GitSha }));
export const RunEventFinished = event("finished", z.object({ outcome: RunOutcome }));
export const RunEventError = event(
  "error",
  z.object({ message: z.string().min(1), retryable: z.boolean() }),
);

export const RunEvent = publish(
  z.discriminatedUnion("type", [
    RunEventStarted,
    RunEventActivity,
    RunEventToolCall,
    RunEventFileChanged,
    RunEventCommand,
    RunEventQuestion,
    RunEventUsage,
    RunEventRateLimited,
    RunEventCheckpoint,
    RunEventFinished,
    RunEventError,
  ]),
  "RunEvent",
);
export type RunEvent = z.infer<typeof RunEvent>;
