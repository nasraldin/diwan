import { z } from "zod";

/**
 * The parts of Claude Code's stream-json protocol the adapter reads, validated before use
 * (docs/16 §3). Sources: code.claude.com/docs/en/agent-sdk/typescript (`SDKMessage` and the tool
 * input/output types), …/headless, …/agent-sdk/user-input, and real transcripts from Claude Code
 * 2.1.319 (`fixtures/`). Objects are loose: the CLI adds fields often, and unknown fields and
 * unknown message types are ignored, never an error.
 */

const ContentBlock = z.looseObject({ type: z.string() });
const TextBlock = z.looseObject({ type: z.literal("text"), text: z.string() });
const ToolUseBlock = z.looseObject({
  type: z.literal("tool_use"),
  id: z.string(),
  name: z.string(),
  input: z.record(z.string(), z.unknown()).default({}),
});
const ToolResultBlock = z.looseObject({
  type: z.literal("tool_result"),
  tool_use_id: z.string(),
  is_error: z.boolean().optional(),
});

export const SystemInit = z.looseObject({
  type: z.literal("system"),
  subtype: z.literal("init"),
  session_id: z.string(),
  claude_code_version: z.string(),
  /** `none` means no API key: a claude.ai subscription sign-in, a bearer token or a cloud provider. */
  apiKeySource: z.string(),
});

export const PermissionDenied = z.looseObject({
  type: z.literal("system"),
  subtype: z.literal("permission_denied"),
  tool_use_id: z.string(),
});

export const AssistantMessage = z.looseObject({
  type: z.literal("assistant"),
  message: z.looseObject({ content: z.array(ContentBlock) }),
  /** `SDKAssistantMessageError`: `rate_limit`, `authentication_failed`, … */
  error: z.string().optional(),
});

export const UserMessage = z.looseObject({
  type: z.literal("user"),
  message: z.looseObject({ content: z.union([z.string(), z.array(ContentBlock)]) }),
  tool_use_result: z.unknown().optional(),
});

const ModelUsage = z.looseObject({
  inputTokens: z.number().nonnegative().default(0),
  outputTokens: z.number().nonnegative().default(0),
  cacheReadInputTokens: z.number().nonnegative().default(0),
  cacheCreationInputTokens: z.number().nonnegative().default(0),
  costUSD: z.number().nonnegative().default(0),
});

export const ResultMessage = z.looseObject({
  type: z.literal("result"),
  /** `success`, or `error_max_turns` · `error_during_execution` · `error_max_budget_usd` · … */
  subtype: z.string(),
  is_error: z.boolean(),
  result: z.string().optional(),
  errors: z.array(z.string()).optional(),
  api_error_status: z.number().nullable().optional(),
  /** Per model, cumulative over this process (the totals the docs say to account with). */
  modelUsage: z.record(z.string(), ModelUsage).default({}),
  terminal_reason: z.string().optional(),
});
export type ResultMessage = z.infer<typeof ResultMessage>;

export const RateLimitEvent = z.looseObject({
  type: z.literal("rate_limit_event"),
  rate_limit_info: z.looseObject({
    /** `allowed` · `allowed_warning` · `rejected` */
    status: z.string(),
    /** Unix time in seconds. */
    resetsAt: z.number().optional(),
  }),
});

export const ControlRequest = z.looseObject({
  type: z.literal("control_request"),
  request_id: z.string(),
  request: z.looseObject({
    subtype: z.string(),
    tool_name: z.string().optional(),
    input: z.record(z.string(), z.unknown()).optional(),
    tool_use_id: z.string().optional(),
  }),
});
export type ControlRequest = z.infer<typeof ControlRequest>;

export const ControlCancelRequest = z.looseObject({
  type: z.literal("control_cancel_request"),
  request_id: z.string(),
});

/** `AskUserQuestionInput`: 1–4 questions with 2–4 options each. */
export const AskUserQuestionInput = z.looseObject({
  questions: z
    .array(
      z.looseObject({
        question: z.string().min(1),
        header: z.string().optional(),
        options: z
          .array(z.looseObject({ label: z.string(), description: z.string().optional() }))
          .default([]),
        multiSelect: z.boolean().optional(),
      }),
    )
    .min(1),
});
export type AskUserQuestionInput = z.infer<typeof AskUserQuestionInput>;

/** `FileWriteOutput.type`: `create` for a new file, `update` for an existing one. */
export const FileWriteOutput = z.looseObject({
  type: z.enum(["create", "update"]),
  filePath: z.string(),
});

export const FilePathOutput = z.looseObject({ filePath: z.string() });

export { TextBlock, ToolResultBlock, ToolUseBlock };

/** Tool names whose successful results are file changes (`file_changed`). */
export const FILE_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);

/** Assistant errors that mean the sign-in or the account is the problem: retrying won't help. */
export const ACCOUNT_ERRORS = new Set([
  "authentication_failed",
  "oauth_org_not_allowed",
  "account_on_hold",
  "billing_error",
]);

/** The model's request was rejected against the account's quota (a 429). */
export const RATE_LIMIT_ERROR = "rate_limit";
