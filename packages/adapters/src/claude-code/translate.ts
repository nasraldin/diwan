import { randomUUID } from "node:crypto";
import { isAbsolute, relative } from "node:path";

import type { RunUsageDelta } from "@repo/contracts";

import type { AdapterEvent } from "../adapter.js";
import {
  ACCOUNT_ERRORS,
  AskUserQuestionInput,
  AssistantMessage,
  ControlCancelRequest,
  ControlRequest,
  FILE_TOOLS,
  FilePathOutput,
  FileWriteOutput,
  PermissionDenied,
  RATE_LIMIT_ERROR,
  RateLimitEvent,
  ResultMessage,
  SystemInit,
  TextBlock,
  UserMessage,
  ToolResultBlock,
  ToolUseBlock,
} from "./protocol.js";

/** A question Claude asked through `AskUserQuestion`, waiting for the owner's answer. */
export interface PendingQuestion {
  questionId: string;
  requestId: string;
  toolUseId: string | undefined;
  input: AskUserQuestionInput;
}

/** What the adapter must do about one message from Claude Code. */
export type Effect =
  | { kind: "event"; event: AdapterEvent }
  /** Answer a permission request: deny it, with the reason Claude gets. */
  | { kind: "deny"; requestId: string; toolUseId: string | undefined; message: string }
  /** A question for the owner; its `question` event is emitted alongside. */
  | { kind: "ask"; question: PendingQuestion }
  /** Claude Code withdrew a request it had sent (an interrupt, say). */
  | { kind: "withdrawn"; requestId: string }
  /** A turn ended; `failure` is set when it ended in an error that isn't a rate limit. */
  | { kind: "turnEnded"; failure: { message: string; retryable: boolean } | undefined }
  /** The account hit its usage limit: the run pauses until the limit resets (docs/06 §6). */
  | { kind: "rateLimited" }
  /** Claude Code's own version, from `system/init`. */
  | { kind: "version"; version: string };

/** The reason Claude gets for a permission prompt the adapter refuses (fail closed, P3). */
export const PERMISSION_DENIED_MESSAGE =
  "Moca Studio runs this task unattended and doesn't allow this action here. Don't retry it or work around it: finish what you can with the tools you are allowed, and note in HANDOFF.md what you needed and why.";

interface Totals {
  inputTokens: number;
  outputTokens: number;
  cacheTokens: number;
  costUsd: number;
}

const ZERO: Totals = { inputTokens: 0, outputTokens: 0, cacheTokens: 0, costUsd: 0 };

/**
 * Turns Claude Code's stream-json messages into Moca Studio's normalised run events (docs/03 §2.5),
 * for one run. Pure bookkeeping: it never writes to the process; the adapter acts on the
 * {@link Effect}s it returns.
 */
export class ClaudeTranslator {
  /** The run's worktree as given and as resolved, so paths can be shown relative to it. */
  private readonly roots: readonly string[];
  /** Tool calls seen, by id, until their result arrives. */
  private readonly tools = new Map<string, { name: string; input: Record<string, unknown> }>();
  /** Tool calls that were denied (by us or by Claude Code), so they don't count as run. */
  private readonly denied = new Set<string>();
  /** Usage reported so far (Claude's result totals are cumulative per process). */
  private reported: Totals = ZERO;
  /** No API key: a subscription or cloud sign-in, so cost is an estimate (docs/06 §7). */
  private subscription = true;
  /** In this turn: the account limit was hit. */
  private limited = false;
  private limitResetAt: string | null = null;
  /** In this turn: the API said the sign-in or account is the problem. */
  private accountError = false;
  private rateLimitedSent = false;

  constructor(workdirs: readonly string[]) {
    this.roots = workdirs;
  }

  /** Handles one parsed stdout message. Unknown or invalid messages yield nothing. */
  handle(message: unknown): Effect[] {
    if (typeof message !== "object" || message === null) return [];
    const type = (message as { type?: unknown }).type;
    switch (type) {
      case "system":
        return this.system(message);
      case "assistant":
        return this.assistant(message);
      case "user":
        return this.user(message);
      case "result":
        return this.result(message);
      case "rate_limit_event":
        return this.rateLimit(message);
      case "control_request":
        return this.controlRequest(message);
      case "control_cancel_request": {
        const parsed = ControlCancelRequest.safeParse(message);
        return parsed.success ? [{ kind: "withdrawn", requestId: parsed.data.request_id }] : [];
      }
      default:
        return [];
    }
  }

  /** Records that the adapter denied this tool call. */
  markDenied(toolUseId: string | undefined): void {
    if (toolUseId !== undefined) this.denied.add(toolUseId);
  }

  private system(message: object): Effect[] {
    const init = SystemInit.safeParse(message);
    if (init.success) {
      this.subscription = init.data.apiKeySource === "none";
      return [{ kind: "version", version: init.data.claude_code_version }];
    }
    const denial = PermissionDenied.safeParse(message);
    if (denial.success) this.denied.add(denial.data.tool_use_id);
    return [];
  }

  private assistant(message: object): Effect[] {
    const parsed = AssistantMessage.safeParse(message);
    if (!parsed.success) return [];
    const { error } = parsed.data;
    if (error === RATE_LIMIT_ERROR) this.limited = true;
    if (error !== undefined && ACCOUNT_ERRORS.has(error)) this.accountError = true;
    // An API error comes as a synthetic assistant message whose text is the error; the turn's
    // result reports it, so it is not the agent's activity.
    if (error !== undefined) return [];
    const effects: Effect[] = [];
    for (const block of parsed.data.message.content) {
      const text = TextBlock.safeParse(block);
      if (text.success) {
        const summary = text.data.text.trim();
        if (summary !== "") effects.push(event({ type: "activity", payload: { summary } }));
        continue;
      }
      const tool = ToolUseBlock.safeParse(block);
      if (tool.success) {
        const { id, name, input } = tool.data;
        this.tools.set(id, { name, input });
        effects.push(
          event({
            type: "tool_call",
            payload: { tool: name, summary: this.summarise(name, input) },
          }),
        );
      }
    }
    return effects;
  }

  private effectsForToolResult(
    tool: { name: string; input: Record<string, unknown> },
    isError: boolean | undefined,
    toolUseResult: unknown,
  ): Effect[] {
    const effects: Effect[] = [];
    if (tool.name === "Bash" && typeof tool.input["command"] === "string") {
      // Claude Code's Bash result has no exit code (`BashOutput`), so it stays unknown.
      const command = tool.input["command"].trim();
      if (command !== "") {
        effects.push(event({ type: "command", payload: { command, exitCode: null } }));
      }
    }
    if (FILE_TOOLS.has(tool.name) && isError !== true) {
      const change = this.fileChange(tool, toolUseResult);
      if (change !== undefined) effects.push(change);
    }
    return effects;
  }

  private user(message: object): Effect[] {
    const parsed = UserMessage.safeParse(message);
    if (!parsed.success || typeof parsed.data.message.content === "string") return [];
    const effects: Effect[] = [];
    for (const block of parsed.data.message.content) {
      const result = ToolResultBlock.safeParse(block);
      if (!result.success) continue;
      const id = result.data.tool_use_id;
      const tool = this.tools.get(id);
      this.tools.delete(id);
      if (tool === undefined || this.denied.has(id)) continue;
      effects.push(
        ...this.effectsForToolResult(tool, result.data.is_error, parsed.data.tool_use_result),
      );
    }
    return effects;
  }

  private fileChange(
    tool: { name: string; input: Record<string, unknown> },
    output: unknown,
  ): Effect | undefined {
    const written = FileWriteOutput.safeParse(output);
    const withPath = FilePathOutput.safeParse(output);
    const inputPath = tool.input["file_path"] ?? tool.input["notebook_path"];
    let path: string | undefined;
    if (withPath.success) path = withPath.data.filePath;
    else if (typeof inputPath === "string") path = inputPath;
    if (path === undefined || path === "") return undefined;
    const change = written.success && written.data.type === "create" ? "added" : "modified";
    return event({
      type: "file_changed",
      payload: { path: this.show(path), change, previousPath: null },
    });
  }

  private result(message: object): Effect[] {
    const parsed = ResultMessage.safeParse(message);
    if (!parsed.success) {
      // The turn is over even if its result is not what we expect: say so rather than wait.
      return [
        {
          kind: "turnEnded",
          failure: {
            message:
              "Claude Code ended its turn with a result Moca Studio couldn’t read. The run log has the full output.",
            retryable: true,
          },
        },
      ];
    }
    const result = parsed.data;
    const effects: Effect[] = [];
    const usage = this.usage(result);
    if (usage !== undefined) effects.push(event({ type: "usage", payload: usage }));
    const limited = this.limited || result.api_error_status === 429;
    const failed = result.is_error || result.subtype !== "success";
    if (limited && failed) {
      if (!this.rateLimitedSent) {
        this.rateLimitedSent = true;
        effects.push(event({ type: "rate_limited", payload: { resetAt: this.limitResetAt } }));
      }
      effects.push({ kind: "rateLimited" }, { kind: "turnEnded", failure: undefined });
    } else {
      effects.push({
        kind: "turnEnded",
        failure: failed
          ? { message: failureText(result), retryable: !this.accountError }
          : undefined,
      });
    }
    this.limited = false;
    this.accountError = false;
    return effects;
  }

  private rateLimit(message: object): Effect[] {
    const parsed = RateLimitEvent.safeParse(message);
    if (!parsed.success) return [];
    const { status, resetsAt } = parsed.data.rate_limit_info;
    if (status !== "rejected") return [];
    this.limited = true;
    this.limitResetAt =
      resetsAt === undefined || !Number.isFinite(resetsAt)
        ? null
        : new Date(resetsAt * 1000).toISOString();
    return [];
  }

  private controlRequest(message: object): Effect[] {
    const parsed = ControlRequest.safeParse(message);
    if (!parsed.success) return [];
    const { request_id: requestId, request } = parsed.data;
    if (request.subtype !== "can_use_tool") return [];
    const toolUseId = request.tool_use_id;
    if (request.tool_name === "AskUserQuestion") {
      const input = AskUserQuestionInput.safeParse(request.input);
      if (input.success) {
        const question: PendingQuestion = {
          questionId: randomUUID(),
          requestId,
          toolUseId,
          input: input.data,
        };
        return [
          event({
            type: "question",
            payload: { questionId: question.questionId, text: questionText(input.data) },
          }),
          { kind: "ask", question },
        ];
      }
    }
    this.markDenied(toolUseId);
    return [{ kind: "deny", requestId, toolUseId, message: PERMISSION_DENIED_MESSAGE }];
  }

  /** The usage since the last report, or undefined when there is none. */
  private usage(result: ResultMessage): RunUsageDelta | undefined {
    const total = Object.values(result.modelUsage).reduce<Totals>(
      (sum, model) => ({
        inputTokens: sum.inputTokens + model.inputTokens,
        outputTokens: sum.outputTokens + model.outputTokens,
        cacheTokens: sum.cacheTokens + model.cacheReadInputTokens + model.cacheCreationInputTokens,
        costUsd: sum.costUsd + model.costUSD,
      }),
      ZERO,
    );
    // The totals are cumulative; a crashed or reset session can report less than before, and
    // then the new totals are all new.
    const base =
      total.inputTokens < this.reported.inputTokens ||
      total.outputTokens < this.reported.outputTokens ||
      total.cacheTokens < this.reported.cacheTokens ||
      total.costUsd < this.reported.costUsd
        ? ZERO
        : this.reported;
    const delta = {
      inputTokens: Math.round(total.inputTokens - base.inputTokens),
      outputTokens: Math.round(total.outputTokens - base.outputTokens),
      cacheTokens: Math.round(total.cacheTokens - base.cacheTokens),
      costUsd: Math.max(0, total.costUsd - base.costUsd),
    };
    this.reported = total;
    if (
      delta.inputTokens === 0 &&
      delta.outputTokens === 0 &&
      delta.cacheTokens === 0 &&
      delta.costUsd === 0
    ) {
      return undefined;
    }
    return { ...delta, exact: !this.subscription };
  }

  /** One plain line about a tool call, from its input. */
  private summarise(name: string, input: Record<string, unknown>): string {
    const text = (key: string): string | undefined => {
      const value = input[key];
      return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
    };
    const path = text("file_path") ?? text("notebook_path") ?? text("path");
    let summary: string | undefined;
    if (name === "Bash") {
      summary = text("description") ?? text("command");
    } else {
      const shown = path === undefined ? undefined : this.show(path);
      summary =
        text("description") ??
        shown ??
        text("pattern") ??
        text("url") ??
        text("query") ??
        text("prompt");
    }
    return summary ?? name;
  }

  /** A path relative to the worktree when it is inside it. */
  private show(path: string): string {
    if (!isAbsolute(path)) return path;
    for (const root of this.roots) {
      const inside = relative(root, path);
      if (inside !== "" && !inside.startsWith("..") && !isAbsolute(inside)) return inside;
    }
    return path;
  }
}

const event = (value: AdapterEvent): Effect => ({ kind: "event", event: value });

/** The question as the owner reads it: each question, then its numbered options. */
export function questionText(input: AskUserQuestionInput): string {
  return input.questions
    .map((question) => {
      const options = question.options.map((option, index) => {
        const description = option.description?.trim();
        return description === undefined || description === "" || description === option.label
          ? `${String(index + 1)}. ${option.label}`
          : `${String(index + 1)}. ${option.label} — ${description}`;
      });
      return [question.question, ...options].join("\n");
    })
    .join("\n\n");
}

/**
 * The `updatedInput` that answers a question (agent-sdk/user-input “Response format”). One
 * question: the answer is its `answers` entry, where a number (or a comma-separated list for a
 * multi-select) picks options by position. Several questions: the owner's text is a free reply
 * (`response`), which Claude reads as “The user responded: …”.
 */
export function answerInput(input: AskUserQuestionInput, answer: string): Record<string, unknown> {
  const text = answer.trim();
  const [only, ...rest] = input.questions;
  if (only === undefined || rest.length > 0) return { ...input, response: text };
  let value = text;
  if (/^\d+(\s*,\s*\d+)*$/.test(text)) {
    const labels = text
      .split(",")
      .map((part) => only.options[Number(part.trim()) - 1]?.label)
      .filter((label): label is string => label !== undefined);
    if (labels.length > 0) value = labels.join(", ");
  }
  return { ...input, answers: { [only.question]: value } };
}

function failureText(result: ResultMessage): string {
  const detail =
    result.result?.trim() ??
    result.errors
      ?.map((line) => line.trim())
      .filter((line) => line !== "")
      .join("; ") ??
    "";
  const reason = detail === "" ? (result.terminal_reason ?? result.subtype) : detail;
  return `Claude Code stopped with an error: ${reason}`;
}
