import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import type { AdapterEvent } from "../adapter.js";
import { CodexTurnMapper, parseCodexLine, summarise, usageEvent, usageSince } from "./events.js";
import { SUPPORTED_CODEX_VERSION } from "./version.js";

const workdir = "/home/owner/Moca Studio/.diwan/worktrees/diwan/DIW-110-codex";
const fixtureDir = fileURLToPath(
  new URL(`./fixtures/${SUPPORTED_CODEX_VERSION}/`, import.meta.url),
);

function mapAll(lines: readonly object[]): { mapper: CodexTurnMapper; events: AdapterEvent[] } {
  const mapper = new CodexTurnMapper([workdir]);
  const events = lines.flatMap((line) => {
    const event = parseCodexLine(JSON.stringify(line));
    if (event === null) throw new Error(`not a Codex event: ${JSON.stringify(line)}`);
    return mapper.map(event);
  });
  return { mapper, events };
}

describe("parseCodexLine", () => {
  it("parses every line of every real transcript", () => {
    const files = readdirSync(fixtureDir).filter((name) => name.endsWith(".jsonl"));
    expect(files.length).toBeGreaterThanOrEqual(3);
    for (const file of files) {
      for (const line of readFileSync(join(fixtureDir, file), "utf8").split("\n").filter(Boolean)) {
        expect(parseCodexLine(line), `${file}: ${line.slice(0, 120)}`).not.toBeNull();
      }
    }
  });

  it("skips what it does not know instead of failing", () => {
    expect(parseCodexLine("not json")).toBeNull();
    expect(parseCodexLine('{"type":"thread.archived"}')).toBeNull();
    expect(parseCodexLine('{"type":"turn.completed"}')).toBeNull();
    const { events } = mapAll([
      { type: "item.completed", item: { id: "item_9", type: "hologram", beam: 1 } },
    ]);
    expect(events).toEqual([]);
  });
});

describe("CodexTurnMapper", () => {
  it("maps commands, file changes and tools, and holds back the last message as the final answer", () => {
    const { mapper, events } = mapAll([
      { type: "thread.started", thread_id: "019a0000-0000-7000-8000-000000000001" },
      { type: "turn.started" },
      {
        type: "item.completed",
        item: { id: "item_0", type: "reasoning", text: "**Reading the tests**\n\nI look at…" },
      },
      {
        type: "item.completed",
        item: { id: "item_1", type: "agent_message", text: "I'll check the tests first." },
      },
      {
        type: "item.started",
        item: {
          id: "item_2",
          type: "command_execution",
          command: "/bin/zsh -lc 'pnpm test'",
          aggregated_output: "",
          status: "in_progress",
        },
      },
      {
        type: "item.completed",
        item: {
          id: "item_2",
          type: "command_execution",
          command: "/bin/zsh -lc 'pnpm test'",
          aggregated_output: "ok",
          exit_code: 0,
          status: "completed",
        },
      },
      {
        type: "item.completed",
        item: {
          id: "item_3",
          type: "file_change",
          changes: [
            { path: `${workdir}/src/a.ts`, kind: "update" },
            { path: `${workdir}/src/b.ts`, kind: "add" },
            { path: "/etc/hosts", kind: "delete" },
          ],
          status: "completed",
        },
      },
      {
        type: "item.completed",
        item: {
          id: "item_4",
          type: "mcp_tool_call",
          server: "github",
          tool: "get_issue",
          arguments: {},
          status: "failed",
          error: { message: "not found" },
        },
      },
      {
        type: "item.completed",
        item: {
          id: "item_5",
          type: "web_search",
          query: "zod 4 loose object",
          action: { type: "search" },
        },
      },
      {
        type: "item.completed",
        item: {
          id: "item_6",
          type: "collab_tool_call",
          tool: "spawn_agent",
          sender_thread_id: "a",
          receiver_thread_ids: [],
          prompt: null,
          agents_states: {},
          status: "completed",
        },
      },
      {
        type: "item.updated",
        item: {
          id: "item_7",
          type: "todo_list",
          items: [
            { text: "Write the test", completed: true },
            { text: "Fix the bug", completed: false },
          ],
        },
      },
      {
        type: "item.updated",
        item: {
          id: "item_7",
          type: "todo_list",
          items: [
            { text: "Write the test", completed: true },
            { text: "Fix the bug", completed: false },
          ],
        },
      },
      {
        type: "item.completed",
        item: { id: "item_8", type: "error", message: "model rerouted: a -> b" },
      },
      { type: "error", message: "Reconnecting... 1/5 (stream disconnected)" },
      {
        type: "item.completed",
        item: {
          id: "item_9",
          type: "agent_message",
          text: '{"status":"done","message":"Fixed it."}',
        },
      },
      {
        type: "turn.completed",
        usage: {
          input_tokens: 1200,
          cached_input_tokens: 1000,
          cache_write_input_tokens: 0,
          output_tokens: 80,
          reasoning_output_tokens: 30,
        },
      },
    ]);
    expect(events).toEqual([
      { type: "activity", payload: { summary: "Reading the tests" } },
      { type: "activity", payload: { summary: "I'll check the tests first." } },
      { type: "activity", payload: { summary: "Running /bin/zsh -lc 'pnpm test'" } },
      { type: "command", payload: { command: "/bin/zsh -lc 'pnpm test'", exitCode: 0 } },
      {
        type: "file_changed",
        payload: { path: "src/a.ts", change: "modified", previousPath: null },
      },
      { type: "file_changed", payload: { path: "src/b.ts", change: "added", previousPath: null } },
      {
        type: "file_changed",
        payload: { path: "/etc/hosts", change: "deleted", previousPath: null },
      },
      {
        type: "tool_call",
        payload: { tool: "github.get_issue", summary: "github.get_issue failed: not found" },
      },
      {
        type: "tool_call",
        payload: { tool: "web_search", summary: "Searched the web: zod 4 loose object" },
      },
      { type: "tool_call", payload: { tool: "spawn_agent", summary: "Started a sub-agent" } },
      { type: "activity", payload: { summary: "Plan: 1 of 2 steps done; next: Fix the bug" } },
    ]);
    expect(mapper.threadId).toBe("019a0000-0000-7000-8000-000000000001");
    expect(mapper.lastError).toBe("Reconnecting... 1/5 (stream disconnected)");
    expect(mapper.end).toEqual({
      status: "completed",
      finalMessage: '{"status":"done","message":"Fixed it."}',
    });
    expect(usageEvent(mapper.usage ?? (undefined as never))).toEqual({
      type: "usage",
      payload: {
        inputTokens: 200,
        outputTokens: 80,
        cacheTokens: 1000,
        costUsd: null,
        exact: false,
      },
    });
  });

  it("a failed turn keeps its message and reports the interim answer as activity", () => {
    const { mapper, events } = mapAll([
      { type: "item.completed", item: { id: "item_0", type: "agent_message", text: "Starting." } },
      { type: "turn.failed", error: { message: "boom" } },
    ]);
    expect(events).toEqual([{ type: "activity", payload: { summary: "Starting." } }]);
    expect(mapper.end).toEqual({ status: "failed", message: "boom" });
  });

  it("reports a patch that could not be applied, and skips empty text", () => {
    const { events } = mapAll([
      {
        type: "item.completed",
        item: {
          id: "item_0",
          type: "file_change",
          changes: [{ path: "a", kind: "add" }],
          status: "failed",
        },
      },
      { type: "item.completed", item: { id: "item_1", type: "reasoning", text: "   " } },
      {
        type: "item.completed",
        item: {
          id: "item_2",
          type: "command_execution",
          command: "",
          aggregated_output: "",
          exit_code: 1,
          status: "failed",
        },
      },
    ]);
    expect(events).toEqual([
      { type: "activity", payload: { summary: "A change to the files could not be applied" } },
      { type: "command", payload: { command: "(empty command)", exitCode: 1 } },
    ]);
  });
});

describe("summarise", () => {
  it("collapses whitespace and bounds length", () => {
    expect(summarise("  a\n\n**b**  c ")).toBe("a b c");
    const long = summarise("x".repeat(5_000));
    expect(long).toHaveLength(1_000);
    expect(long.endsWith("…")).toBe(true);
  });
});

describe("real transcripts", () => {
  const replay = (file: string, root: string) => {
    const mapper = new CodexTurnMapper([root]);
    const events = readFileSync(join(fixtureDir, file), "utf8")
      .split("\n")
      .filter(Boolean)
      .flatMap((line) => {
        const event = parseCodexLine(line);
        return event === null ? [] : mapper.map(event);
      });
    return { mapper, events };
  };

  it("file-change.jsonl: an apply_patch edit becomes file_changed, relative to the worktree", () => {
    const { events, mapper } = replay("file-change.jsonl", "/tmp/studio-codex-real");
    expect(events).toEqual([
      { type: "file_changed", payload: { path: "hello.txt", change: "added", previousPath: null } },
    ]);
    expect(mapper.end).toEqual({
      status: "completed",
      finalMessage: '{"status":"done","message":"Created hello.txt containing hi."}',
    });
  });

  it("command.jsonl: commands with exit codes, interim messages as activity", () => {
    const { events } = replay("command.jsonl", "/tmp/studio-codex-real");
    expect(events.find((event) => event.type === "command")).toEqual({
      type: "command",
      payload: { command: "/bin/zsh -lc 'ls -1'", exitCode: 0 },
    });
    expect(events[0]).toEqual({
      type: "activity",
      payload: {
        summary:
          "I’ll run `ls` in the current folder and count its entries without changing anything.",
      },
    });
  });

  it("usageSince: a resumed thread's running total becomes that turn's share", () => {
    const first = {
      input_tokens: 10,
      cached_input_tokens: 4,
      cache_write_input_tokens: 0,
      output_tokens: 3,
      reasoning_output_tokens: 1,
    };
    const total = {
      input_tokens: 25,
      cached_input_tokens: 9,
      cache_write_input_tokens: 0,
      output_tokens: 5,
      reasoning_output_tokens: 1,
    };
    expect(usageSince(total, first)).toEqual({
      input_tokens: 15,
      cached_input_tokens: 5,
      cache_write_input_tokens: 0,
      output_tokens: 2,
      reasoning_output_tokens: 0,
    });
    expect(usageSince(first, undefined)).toBe(first);
    expect(usageSince(first, total).input_tokens).toBe(0);
  });
});

describe("redaction before shortening", () => {
  it("never leaves a fragment of a secret where a summary is cut", () => {
    const secret = "sk-diwan-secret-0123456789";
    const redact = (text: string) => text.replaceAll(secret, "[redacted]");
    const mapper = new CodexTurnMapper([workdir], redact);
    // The secret straddles the 1,000-character summary bound.
    const text = `${"x".repeat(990)}${secret} tail`;
    const events = [
      { type: "item.completed", item: { id: "item_0", type: "agent_message", text } },
      { type: "item.completed", item: { id: "item_1", type: "reasoning", text } },
      {
        type: "item.started",
        item: {
          id: "item_2",
          type: "command_execution",
          command: `${"y".repeat(190)}${secret}`,
          status: "in_progress",
        },
      },
    ].flatMap((line) => mapper.map(parseCodexLine(JSON.stringify(line)) ?? (undefined as never)));
    const summaries = events.flatMap((event) =>
      event.type === "activity" ? [event.payload.summary] : [],
    );
    expect(summaries).toHaveLength(3);
    for (const summary of summaries) expect(summary).not.toMatch(/sk-diwan|secret-0/);
  });
});
