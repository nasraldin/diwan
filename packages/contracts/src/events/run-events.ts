import { z } from "zod";

import { GitSha, Id, RunUsageDelta, Timestamp } from "../primitives.js";
import { RunPauseReason } from "../entities/run.js";
import { ValidationMessage as M } from "../messages.js";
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
    "paused",
    "finished",
    "error",
  ]),
  "RunEventType",
);
export type RunEventType = z.infer<typeof RunEventType>;

/**
 * Longest text any run event field may hold. Adapters' output is unbounded; the runner shortens
 * longer text before it stores the event, so every event fits the runner channel and the log.
 */
export const RUN_EVENT_TEXT_MAX = 16_384;
const Text = z.string().min(1).max(RUN_EVENT_TEXT_MAX);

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
  z.object({ adapter: z.string().min(1).max(200), adapterVersion: z.string().min(1).max(200) }),
);
export const RunEventActivity = event(
  "activity",
  z.object({ summary: Text.describe("Plain-language summary") }),
);
export const RunEventToolCall = event(
  "tool_call",
  z.object({
    tool: Text,
    summary: Text.describe("Plain-language summary"),
  }),
);
export const RunEventFileChanged = event(
  "file_changed",
  z
    .object({
      path: Text,
      change: z.enum(["added", "modified", "deleted", "renamed"]),
      previousPath: Text.nullable().default(null).describe("Set when renamed, and only then"),
    })
    .refine((file) => (file.change === "renamed") === (file.previousPath !== null), {
      message: M.previousPath,
      path: ["previousPath"],
    }),
);
export const RunEventCommand = event(
  "command",
  z.object({ command: Text, exitCode: z.int().nullable().default(null) }),
);
export const RunEventQuestion = event("question", z.object({ questionId: Id, text: Text }));
export const RunEventUsage = event("usage", RunUsageDelta);
export const RunEventRateLimited = event(
  "rate_limited",
  z.object({
    resetAt: Timestamp.nullable().default(null).describe("Null when the provider gave no time"),
  }),
);
export const RunEventCheckpoint = event("checkpoint", z.object({ sha: GitSha }));
/**
 * The run stopped at a safe point without ending: its last event when it pauses (after its
 * checkpoint), so the server knows the machine is done with it and it can be resumed.
 */
export const RunEventPaused = event(
  "paused",
  z.object({
    reason: RunPauseReason.exclude(["machine_lost", "machine_revoked"]).describe(
      "Why the machine paused it",
    ),
  }),
);
export const RunEventFinished = event("finished", z.object({ outcome: RunOutcome }));
export const RunEventError = event(
  "error",
  z.object({
    message: Text.describe("The reason in English, for the run log and as a fallback"),
    retryable: z.boolean(),
    code: z
      .string()
      .regex(/^[A-Z][A-Z0-9_]{1,63}$/)
      .nullable()
      .default(null)
      .describe(
        "The runner's or adapter's failure code (e.g. HANDOFF_MISSING); clients show their own text for codes they know",
      ),
  }),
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
    RunEventPaused,
    RunEventFinished,
    RunEventError,
  ]),
  "RunEvent",
);
export type RunEvent = z.infer<typeof RunEvent>;
