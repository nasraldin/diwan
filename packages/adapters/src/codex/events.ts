import { isAbsolute, relative, sep } from "node:path";

import { z } from "zod";

import type { AdapterEvent } from "../adapter.js";

/*
 * The JSONL events `codex exec --json` prints, written from `codex-rs/exec/src/exec_events.rs`
 * at `rust-v0.167.0` (the TypeScript SDK's `events.ts` / `items.ts` are a copy of it). Only the
 * fields the adapter reads are declared; unknown fields are ignored, and unknown event or item
 * types are skipped (they still reach the run log), so a field Codex adds does not fail a run.
 */

const Text = z.string();

const CommandExecution = z.object({
  type: z.literal("command_execution"),
  command: Text,
  exit_code: z.int().nullish(),
  status: Text,
});
const FileChange = z.object({
  type: z.literal("file_change"),
  changes: z.array(z.object({ path: Text, kind: z.enum(["add", "delete", "update"]) })),
  status: Text,
});
const McpToolCall = z.object({
  type: z.literal("mcp_tool_call"),
  server: Text,
  tool: Text,
  status: Text,
  error: z.object({ message: Text }).nullish(),
});
const CollabToolCall = z.object({
  type: z.literal("collab_tool_call"),
  tool: Text,
  status: Text,
});
const WebSearch = z.object({ type: z.literal("web_search"), query: Text });
const AgentMessage = z.object({ type: z.literal("agent_message"), text: Text });
const Reasoning = z.object({ type: z.literal("reasoning"), text: Text });
const TodoList = z.object({
  type: z.literal("todo_list"),
  items: z.array(z.object({ text: Text, completed: z.boolean() })),
});
const ErrorItem = z.object({ type: z.literal("error"), message: Text });

export const CodexItem = z.discriminatedUnion("type", [
  CommandExecution,
  FileChange,
  McpToolCall,
  CollabToolCall,
  WebSearch,
  AgentMessage,
  Reasoning,
  TodoList,
  ErrorItem,
]);
export type CodexItem = z.infer<typeof CodexItem>;

export const CodexUsage = z.object({
  input_tokens: z.int().nonnegative(),
  cached_input_tokens: z.int().nonnegative(),
  cache_write_input_tokens: z.int().nonnegative().default(0),
  output_tokens: z.int().nonnegative(),
  reasoning_output_tokens: z.int().nonnegative().default(0),
});
export type CodexUsage = z.infer<typeof CodexUsage>;

/** An item event; the item itself is checked separately, so an unknown item type is skippable. */
const ItemEvent = <T extends string>(type: T) =>
  z.object({ type: z.literal(type), item: z.object({ type: Text }).loose() });

export const CodexEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("thread.started"), thread_id: Text.min(1) }),
  z.object({ type: z.literal("turn.started") }),
  z.object({ type: z.literal("turn.completed"), usage: CodexUsage }),
  z.object({ type: z.literal("turn.failed"), error: z.object({ message: Text }) }),
  ItemEvent("item.started"),
  ItemEvent("item.updated"),
  ItemEvent("item.completed"),
  z.object({ type: z.literal("error"), message: Text }),
]);
export type CodexEvent = z.infer<typeof CodexEvent>;

/** Phases of an item event in the Codex JSONL stream. */
type CodexItemPhase = "item.started" | "item.updated" | "item.completed";

/** Parses one stdout line. Null for anything that is not a Codex event this version knows. */
export function parseCodexLine(line: string): CodexEvent | null {
  let json: unknown;
  try {
    json = JSON.parse(line);
  } catch {
    return null;
  }
  const event = CodexEvent.safeParse(json);
  return event.success ? event.data : null;
}

/** How a turn ended, as far as the JSONL says. */
export type TurnEnd =
  { status: "completed"; finalMessage: string | null } | { status: "failed"; message: string };

/** Longest summary the adapter writes (the runner's own cap is larger, docs/03 §2.5). */
export const SUMMARY_MAX_CHARS = 1_000;

/** One readable line: whitespace collapsed, Markdown emphasis dropped, bounded. */
export function summarise(text: string, max = SUMMARY_MAX_CHARS): string {
  const flat = text
    .replace(/\*\*|__/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`;
}

/** The heading of a reasoning summary (`**Planning the change**\n\n…`), or its first line. */
function reasoningSummary(text: string): string {
  const heading = /^\s*\*\*(.+?)\*\*/.exec(text)?.[1];
  const first = heading ?? text.split("\n").find((line) => line.trim() !== "") ?? "";
  return summarise(first);
}

/**
 * Turns one Codex turn's events into Moca Studio run events. One mapper per `codex exec` process;
 * the adapter makes a new one for each turn (a resumed thread is a new process).
 */
export class CodexTurnMapper {
  /** The thread this turn belongs to, from `thread.started`. */
  threadId: string | null = null;
  /** Set once the turn has ended (`turn.completed` or `turn.failed`). */
  end: TurnEnd | undefined;
  /** Usage `turn.completed` reported, as Codex counts it. */
  usage: CodexUsage | undefined;
  /** The last top-level `error` (Codex retries these; the turn may still succeed). */
  lastError: string | null = null;
  /** The latest agent message: the final answer if the turn ends after it, else an activity. */
  private pendingMessage: string | null = null;
  private lastTodo = "";

  /** The worktree, as given and as resolved (Codex may report either). */
  private readonly roots: readonly string[];

  /**
   * The run's redaction (`RunContext.redact`). Applied to the whole text before the mapper
   * shortens it: a cut through a secret would leave a fragment no later redaction recognises.
   */
  private readonly redact: (text: string) => string;

  constructor(roots: readonly string[], redact: (text: string) => string = (text) => text) {
    this.roots = roots;
    this.redact = redact;
  }

  /** Redacted, then shortened. */
  private say(text: string, max?: number): string {
    return summarise(this.redact(text), max);
  }

  private activity(text: string): AdapterEvent[] {
    const summary = this.say(text);
    return summary === "" ? [] : [{ type: "activity", payload: { summary } }];
  }

  /** The Moca Studio events for one Codex event. */
  map(event: CodexEvent): AdapterEvent[] {
    switch (event.type) {
      case "thread.started":
        this.threadId = event.thread_id;
        return [];
      case "turn.started":
        return [];
      case "turn.completed":
        this.usage = event.usage;
        this.end = { status: "completed", finalMessage: this.pendingMessage };
        this.pendingMessage = null;
        return [];
      case "turn.failed":
        this.end = { status: "failed", message: event.error.message };
        return this.flushMessage();
      case "error":
        this.lastError = event.message;
        return [];
      case "item.started":
      case "item.updated":
      case "item.completed": {
        const item = CodexItem.safeParse(event.item);
        if (!item.success) return [];
        return this.mapItem(event.type, item.data);
      }
    }
  }

  /** The agent message held back as a possible final answer, as an activity. */
  private flushMessage(): AdapterEvent[] {
    const text = this.pendingMessage;
    this.pendingMessage = null;
    return text === null ? [] : this.activity(text);
  }

  private mapCommand(
    phase: CodexItemPhase,
    item: Extract<CodexItem, { type: "command_execution" }>,
  ): AdapterEvent[] {
    if (phase === "item.started") {
      return [...this.flushMessage(), ...this.activity(`Running ${this.say(item.command, 200)}`)];
    }
    if (phase !== "item.completed") return [];
    return [
      ...this.flushMessage(),
      {
        type: "command",
        payload: {
          command: item.command === "" ? "(empty command)" : item.command,
          exitCode: item.exit_code ?? null,
        },
      },
    ];
  }

  private mapFileChange(
    phase: CodexItemPhase,
    item: Extract<CodexItem, { type: "file_change" }>,
  ): AdapterEvent[] {
    if (phase !== "item.completed") return [];
    if (item.status !== "completed") {
      return [
        ...this.flushMessage(),
        ...this.activity("A change to the files could not be applied"),
      ];
    }
    const kindOf = (kind: string): "added" | "deleted" | "modified" => {
      if (kind === "add") return "added";
      if (kind === "delete") return "deleted";
      return "modified";
    };
    return [
      ...this.flushMessage(),
      ...item.changes
        .filter((change) => change.path !== "")
        .map((change): AdapterEvent => ({
          type: "file_changed",
          payload: {
            path: this.relativePath(change.path),
            change: kindOf(change.kind),
            previousPath: null,
          },
        })),
    ];
  }

  private mapMcpTool(
    phase: CodexItemPhase,
    item: Extract<CodexItem, { type: "mcp_tool_call" }>,
  ): AdapterEvent[] {
    if (phase !== "item.completed") return [];
    const tool = `${item.server}.${item.tool}`;
    let summary: string;
    if (item.status === "failed") {
      const errorDetail = item.error ? this.say(item.error.message, 300) : "";
      const detail = errorDetail === "" ? "" : `: ${errorDetail}`;
      summary = `${tool} failed${detail}`;
    } else {
      summary = `Used ${tool}`;
    }
    return [...this.flushMessage(), { type: "tool_call", payload: { tool, summary } }];
  }

  private mapCompletedTool(phase: CodexItemPhase, tool: string, summary: string): AdapterEvent[] {
    if (phase !== "item.completed") return [];
    return [...this.flushMessage(), { type: "tool_call", payload: { tool, summary } }];
  }

  private mapTodoList(item: Extract<CodexItem, { type: "todo_list" }>): AdapterEvent[] {
    const done = item.items.filter((step) => step.completed).length;
    const next = item.items.find((step) => !step.completed);
    const summary =
      next === undefined
        ? `Plan: all ${String(item.items.length)} steps done`
        : `Plan: ${String(done)} of ${String(item.items.length)} steps done; next: ${this.say(next.text, 300)}`;
    if (item.items.length === 0 || summary === this.lastTodo) return [];
    this.lastTodo = summary;
    return this.activity(summary);
  }

  private mapItem(phase: CodexItemPhase, item: CodexItem): AdapterEvent[] {
    switch (item.type) {
      case "agent_message": {
        if (phase !== "item.completed") return [];
        const before = this.flushMessage();
        this.pendingMessage = item.text;
        return before;
      }
      case "reasoning":
        return phase === "item.completed"
          ? this.activity(reasoningSummary(this.redact(item.text)))
          : [];
      case "command_execution":
        return this.mapCommand(phase, item);
      case "file_change":
        return this.mapFileChange(phase, item);
      case "mcp_tool_call":
        return this.mapMcpTool(phase, item);
      case "collab_tool_call":
        return this.mapCompletedTool(
          phase,
          item.tool,
          COLLAB_SUMMARIES[item.tool] ?? `Used ${item.tool}`,
        );
      case "web_search":
        return this.mapCompletedTool(
          phase,
          "web_search",
          item.query === "" ? "Searched the web" : `Searched the web: ${this.say(item.query, 300)}`,
        );
      case "todo_list":
        return this.mapTodoList(item);
      case "error":
        // Non-fatal by Codex's own definition (warnings, model reroutes); the run log has them.
        return [];
    }
  }

  /** Codex reports absolute paths; Moca Studio shows them relative to the worktree. */
  private relativePath(path: string): string {
    if (!isAbsolute(path)) return path;
    for (const root of this.roots) {
      const inside = relative(root, path);
      if (
        inside !== "" &&
        inside !== ".." &&
        !inside.startsWith(`..${sep}`) &&
        !isAbsolute(inside)
      ) {
        return inside.split(sep).join("/");
      }
    }
    return path;
  }
}

/** Codex's sub-agent tools (`CollabTool` in exec_events.rs). */
const COLLAB_SUMMARIES: Readonly<Record<string, string>> = {
  spawn_agent: "Started a sub-agent",
  send_input: "Sent a sub-agent more instructions",
  wait: "Waited for a sub-agent",
  close_agent: "Closed a sub-agent",
};

/**
 * One turn's usage. `turn.completed` carries the thread's running total (`ThreadTokenUsage.total`
 * in the JSONL processor; a resumed thread keeps counting, as the real `question` / `answer`
 * transcripts show), so a resumed turn is the difference from the previous total. Each Moca Studio
 * `usage` event is what was used since the previous one (UsageRecords are summed).
 */
export function usageSince(total: CodexUsage, before: CodexUsage | undefined): CodexUsage {
  if (before === undefined) return total;
  const less = (now: number, then: number) => Math.max(0, now - then);
  return {
    input_tokens: less(total.input_tokens, before.input_tokens),
    cached_input_tokens: less(total.cached_input_tokens, before.cached_input_tokens),
    cache_write_input_tokens: less(total.cache_write_input_tokens, before.cache_write_input_tokens),
    output_tokens: less(total.output_tokens, before.output_tokens),
    reasoning_output_tokens: less(total.reasoning_output_tokens, before.reasoning_output_tokens),
  };
}

/** Moca Studio's token counts for one turn (docs/03 §2.5 `usage`). */
export function usageEvent(usage: CodexUsage): AdapterEvent {
  return {
    type: "usage",
    payload: {
      // OpenAI counts cached input inside input_tokens; Moca Studio keeps them apart.
      inputTokens: Math.max(0, usage.input_tokens - usage.cached_input_tokens),
      outputTokens: usage.output_tokens,
      cacheTokens: usage.cached_input_tokens,
      // Codex reports no model and no price, so nobody can price these tokens: the cost is
      // unknown (null), never $0. Usage shows the tokens and says they have no price.
      costUsd: null,
      exact: false,
    },
  };
}
