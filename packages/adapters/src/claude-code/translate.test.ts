import { describe, expect, it } from "vitest";

import {
  answerInput,
  ClaudeTranslator,
  type Effect,
  PERMISSION_DENIED_MESSAGE,
  questionText,
} from "./translate.js";

const WORKDIR = "/runs/DIW-1-x";

const init = (apiKeySource: string) => ({
  type: "system",
  subtype: "init",
  session_id: "s",
  claude_code_version: "2.1.319",
  apiKeySource,
});

const result = (
  usage: Record<string, { in: number; out: number; read: number; write: number; cost: number }>,
  extra: Record<string, unknown> = {},
) => ({
  type: "result",
  subtype: "success",
  is_error: false,
  result: "done",
  modelUsage: Object.fromEntries(
    Object.entries(usage).map(([model, u]) => [
      model,
      {
        inputTokens: u.in,
        outputTokens: u.out,
        cacheReadInputTokens: u.read,
        cacheCreationInputTokens: u.write,
        costUSD: u.cost,
      },
    ]),
  ),
  ...extra,
});

const events = (effects: Effect[]) =>
  effects.flatMap((effect) => (effect.kind === "event" ? [effect.event] : []));

describe("ClaudeTranslator · usage", () => {
  it("reports each result's usage since the previous one, summed over models", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    t.handle(init("none"));
    expect(
      events(t.handle(result({ a: { in: 10, out: 5, read: 100, write: 50, cost: 0.5 } }))),
    ).toEqual([
      {
        type: "usage",
        payload: { inputTokens: 10, outputTokens: 5, cacheTokens: 150, costUsd: 0.5, exact: false },
      },
    ]);
    // Cumulative totals: a second turn with a second model.
    const second = events(
      t.handle(
        result({
          a: { in: 12, out: 9, read: 100, write: 50, cost: 0.75 },
          b: { in: 3, out: 1, read: 0, write: 0, cost: 0.25 },
        }),
      ),
    );
    expect(second).toEqual([
      {
        type: "usage",
        payload: { inputTokens: 5, outputTokens: 5, cacheTokens: 0, costUsd: 0.5, exact: false },
      },
    ]);
  });

  it("reports nothing for a result without new usage, and starts over after a reset", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    const usage = { a: { in: 10, out: 5, read: 0, write: 0, cost: 0.1 } };
    t.handle(result(usage));
    expect(events(t.handle(result(usage)))).toEqual([]);
    const reset = events(t.handle(result({ a: { in: 2, out: 1, read: 0, write: 0, cost: 0.01 } })));
    expect(reset).toMatchObject([{ type: "usage", payload: { inputTokens: 2, outputTokens: 1 } }]);
  });

  it("marks usage exact only when an API key pays for it (docs/06 §7)", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    t.handle(init("ANTHROPIC_API_KEY"));
    expect(
      events(t.handle(result({ a: { in: 1, out: 1, read: 0, write: 0, cost: 0.01 } }))),
    ).toMatchObject([{ type: "usage", payload: { exact: true } }]);
  });
});

describe("ClaudeTranslator · rate limits and errors", () => {
  const limitResult = (extra: Record<string, unknown> = {}) =>
    result(
      {},
      { is_error: true, result: "You've hit your session limit · resets 3:45pm", ...extra },
    );

  it("a rejected rate_limit_event and a failed result make rate_limited with the reset time", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    expect(
      t.handle({
        type: "rate_limit_event",
        rate_limit_info: { status: "rejected", resetsAt: 1_794_199_200 },
      }),
    ).toEqual([]);
    expect(t.handle(limitResult())).toEqual([
      {
        kind: "event",
        event: { type: "rate_limited", payload: { resetAt: "2026-11-09T04:40:00.000Z" } },
      },
      { kind: "rateLimited" },
      { kind: "turnEnded", failure: undefined },
    ]);
  });

  it("a 429 without a limit event is rate_limited with no reset time", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    expect(events(t.handle(limitResult({ api_error_status: 429 })))).toEqual([
      { type: "rate_limited", payload: { resetAt: null } },
    ]);
  });

  it("an assistant rate_limit error counts as the limit too", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    expect(
      t.handle({
        type: "assistant",
        message: { content: [{ type: "text", text: "You've hit your session limit" }] },
        error: "rate_limit",
      }),
    ).toEqual([]);
    expect(events(t.handle(limitResult()))).toEqual([
      { type: "rate_limited", payload: { resetAt: null } },
    ]);
  });

  it("allowed and allowed_warning limit events are not limits", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    t.handle({
      type: "rate_limit_event",
      rate_limit_info: { status: "allowed_warning", resetsAt: 1 },
    });
    expect(t.handle(result({}))).toEqual([{ kind: "turnEnded", failure: undefined }]);
  });

  it("a signed-out error is a non-retryable failure with Claude's reason", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    t.handle({
      type: "assistant",
      message: { content: [{ type: "text", text: "Not logged in · Please run /login" }] },
      error: "authentication_failed",
    });
    expect(
      t.handle(result({}, { is_error: true, result: "Not logged in · Please run /login" })),
    ).toEqual([
      {
        kind: "turnEnded",
        failure: {
          message: "Claude Code stopped with an error: Not logged in · Please run /login",
          retryable: false,
        },
      },
    ]);
  });

  it("an error result without text names its errors, and is retryable", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    const [effect] = t.handle({
      type: "result",
      subtype: "error_max_turns",
      is_error: true,
      errors: ["Reached maximum number of turns (3)"],
      modelUsage: {},
    });
    expect(effect).toEqual({
      kind: "turnEnded",
      failure: {
        message: "Claude Code stopped with an error: Reached maximum number of turns (3)",
        retryable: true,
      },
    });
  });
});

describe("ClaudeTranslator · unreadable results", () => {
  it("a result it can't read still ends the turn, as a retryable failure", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    expect(t.handle({ type: "result", subtype: 42 })).toEqual([
      {
        kind: "turnEnded",
        failure: { message: expect.stringContaining("couldn’t read") as string, retryable: true },
      },
    ]);
  });

  it("missing usage fields count as zero", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    expect(
      events(
        t.handle({
          type: "result",
          subtype: "success",
          is_error: false,
          modelUsage: { a: { outputTokens: 3 } },
        }),
      ),
    ).toEqual([
      {
        type: "usage",
        payload: { inputTokens: 0, outputTokens: 3, cacheTokens: 0, costUsd: 0, exact: false },
      },
    ]);
  });
});

describe("ClaudeTranslator · tools and files", () => {
  const toolUse = (id: string, name: string, input: Record<string, unknown>) => ({
    type: "assistant",
    message: { content: [{ type: "tool_use", id, name, input }] },
  });
  const toolResult = (id: string, output: unknown, isError = false) => ({
    type: "user",
    message: {
      content: [{ type: "tool_result", tool_use_id: id, is_error: isError, content: "" }],
    },
    tool_use_result: output,
  });

  it("a Bash call that ran is a command; one that was denied is not", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    expect(events(t.handle(toolUse("1", "Bash", { command: "pnpm test" })))).toEqual([
      { type: "tool_call", payload: { tool: "Bash", summary: "pnpm test" } },
    ]);
    expect(
      events(t.handle(toolResult("1", { stdout: "ok", stderr: "", interrupted: false }))),
    ).toEqual([{ type: "command", payload: { command: "pnpm test", exitCode: null } }]);
    t.handle(toolUse("2", "Bash", { command: "rm -rf /", description: "Remove everything" }));
    const denial = t.handle({
      type: "control_request",
      request_id: "r1",
      request: { subtype: "can_use_tool", tool_name: "Bash", input: {}, tool_use_id: "2" },
    });
    expect(denial).toEqual([
      { kind: "deny", requestId: "r1", toolUseId: "2", message: PERMISSION_DENIED_MESSAGE },
    ]);
    expect(events(t.handle(toolResult("2", "Error: denied", true)))).toEqual([]);
  });

  it("a call Claude Code denied on its own (permission_denied) is not a command either", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    t.handle(toolUse("3", "Bash", { command: "curl example.com" }));
    t.handle({ type: "system", subtype: "permission_denied", tool_use_id: "3", tool_name: "Bash" });
    expect(events(t.handle(toolResult("3", "Error: denied", true)))).toEqual([]);
  });

  it("Write and Edit results are file changes, relative to the worktree", () => {
    const t = new ClaudeTranslator([WORKDIR, "/private/runs/DIW-1-x"]);
    t.handle(toolUse("w", "Write", { file_path: `${WORKDIR}/src/a.ts`, content: "x" }));
    expect(
      events(t.handle(toolResult("w", { type: "create", filePath: `${WORKDIR}/src/a.ts` }))),
    ).toEqual([
      { type: "file_changed", payload: { path: "src/a.ts", change: "added", previousPath: null } },
    ]);
    t.handle(toolUse("e", "Edit", { file_path: "/private/runs/DIW-1-x/b.ts" }));
    expect(
      events(t.handle(toolResult("e", { filePath: "/private/runs/DIW-1-x/b.ts", oldString: "a" }))),
    ).toEqual([
      { type: "file_changed", payload: { path: "b.ts", change: "modified", previousPath: null } },
    ]);
    t.handle(toolUse("f", "Edit", { file_path: `${WORKDIR}/c.ts` }));
    expect(events(t.handle(toolResult("f", "Error: string not found", true)))).toEqual([]);
  });

  it("summarises tool calls from their input, falling back to the tool name", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    const summary = (name: string, input: Record<string, unknown>) =>
      events(t.handle(toolUse(name, name, input)));
    expect(summary("Read", { file_path: `${WORKDIR}/README.md` })).toMatchObject([
      { payload: { summary: "README.md" } },
    ]);
    expect(summary("Grep", { pattern: "TODO" })).toMatchObject([{ payload: { summary: "TODO" } }]);
    expect(summary("Task", { description: "Explore the repo", prompt: "…" })).toMatchObject([
      { payload: { summary: "Explore the repo" } },
    ]);
    expect(summary("TodoWrite", { todos: [] })).toMatchObject([
      { payload: { summary: "TodoWrite" } },
    ]);
  });

  it("skips thinking, empty text, API error text and messages it doesn't know", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    expect(
      t.handle({
        type: "assistant",
        message: {
          content: [
            { type: "thinking", thinking: "" },
            { type: "text", text: "  " },
          ],
        },
      }),
    ).toEqual([]);
    expect(t.handle({ type: "stream_event", event: {} })).toEqual([]);
    expect(t.handle({ type: "assistant" })).toEqual([]);
    expect(t.handle(null)).toEqual([]);
    expect(t.handle("text")).toEqual([]);
  });
});

describe("questions", () => {
  const input = {
    questions: [
      {
        question: "Do you prefer tea or coffee?",
        header: "Drink",
        options: [
          { label: "Tea", description: "Tea" },
          { label: "Coffee", description: "Strong and black" },
        ],
        multiSelect: false,
      },
    ],
  };

  it("an AskUserQuestion request is a question with a fresh id; other requests are denied", () => {
    const t = new ClaudeTranslator([WORKDIR]);
    const effects = t.handle({
      type: "control_request",
      request_id: "q1",
      request: { subtype: "can_use_tool", tool_name: "AskUserQuestion", input, tool_use_id: "t1" },
    });
    expect(effects).toMatchObject([
      {
        kind: "event",
        event: {
          type: "question",
          payload: { text: "Do you prefer tea or coffee?\n1. Tea\n2. Coffee — Strong and black" },
        },
      },
      { kind: "ask", question: { requestId: "q1", toolUseId: "t1" } },
    ]);
    const [first, second] = effects;
    if (first?.kind !== "event" || first.event.type !== "question" || second?.kind !== "ask") {
      throw new Error("unexpected effects");
    }
    expect(second.question.questionId).toBe(first.event.payload.questionId);
    expect(
      t.handle({
        type: "control_request",
        request_id: "q2",
        request: {
          subtype: "can_use_tool",
          tool_name: "AskUserQuestion",
          input: { questions: [] },
        },
      }),
    ).toMatchObject([{ kind: "deny", requestId: "q2" }]);
    expect(
      t.handle({ type: "control_request", request_id: "x", request: { subtype: "hook_callback" } }),
    ).toEqual([]);
    expect(t.handle({ type: "control_cancel_request", request_id: "q1" })).toEqual([
      { kind: "withdrawn", requestId: "q1" },
    ]);
  });

  it("lists every question with its numbered options", () => {
    expect(
      questionText({
        questions: [
          ...input.questions,
          { question: "Milk?", options: [{ label: "Yes" }, { label: "No", description: "" }] },
        ],
      }),
    ).toBe(
      "Do you prefer tea or coffee?\n1. Tea\n2. Coffee — Strong and black\n\nMilk?\n1. Yes\n2. No",
    );
  });

  it("maps an answer to the question: text as is, or option numbers to their labels", () => {
    expect(answerInput(input, " Green tea ")).toEqual({
      ...input,
      answers: { "Do you prefer tea or coffee?": "Green tea" },
    });
    expect(answerInput(input, "2")).toEqual({
      ...input,
      answers: { "Do you prefer tea or coffee?": "Coffee" },
    });
    expect(answerInput(input, "1, 2")).toEqual({
      ...input,
      answers: { "Do you prefer tea or coffee?": "Tea, Coffee" },
    });
    expect(answerInput(input, "7")).toEqual({
      ...input,
      answers: { "Do you prefer tea or coffee?": "7" },
    });
  });

  it("answers several questions with one free reply", () => {
    const two = { questions: [...input.questions, { question: "Milk?", options: [] }] };
    expect(answerInput(two, "Tea, with milk")).toEqual({ ...two, response: "Tea, with milk" });
  });
});
