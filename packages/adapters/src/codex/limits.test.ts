import { describe, expect, it } from "vitest";

import { classifyFailure, parseResetAt } from "./limits.js";

// 9 Nov 2026, 04:05 local time: when the real rate-limit transcript was captured.
const now = new Date(2026, 10, 9, 4, 5);

describe("classifyFailure", () => {
  it("reads the real usage-limit message, with its reset time today (fixture rate-limited.jsonl)", () => {
    const message =
      "You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit https://chatgpt.com/settings/usage to purchase more credits or try again at 4:50 AM.";
    expect(classifyFailure(message, now)).toEqual({
      kind: "rate_limited",
      resetAt: new Date(2026, 10, 9, 4, 50),
    });
  });

  it.each([
    // Every UsageLimitReachedError shape in codex-rs/protocol/src/error.rs (rust-v0.167.0).
    [
      "You’ve hit your usage limit for GPT-5-Codex-Mini. Switch to another model now, or try again at Nov 10th, 2026 1:05 PM.",
      new Date(2026, 10, 10, 13, 5),
    ],
    [
      "You’ve hit your usage limit. Visit https://chatgpt.com/settings/usage to purchase more credits or try again at Dec 1st, 2026 12:00 AM.",
      new Date(2026, 11, 1, 0, 0),
    ],
    [
      "You’ve hit your usage limit. To get more access now, send a request to your admin or try again at 11:59 PM.",
      new Date(2026, 10, 9, 23, 59),
    ],
    ["You’ve hit your usage limit. Try again at 12:30 PM.", new Date(2026, 10, 9, 12, 30)],
    ["You've hit your usage limit. Try again later.", null],
    [
      "You’ve hit your usage limit. Upgrade to Plus to continue using Codex (https://chatgpt.com/explore/plus), or try again later.",
      null,
    ],
  ])("treats %j as a usage limit", (message, resetAt) => {
    expect(classifyFailure(message, now)).toEqual({ kind: "rate_limited", resetAt });
  });

  it.each([
    "Your workspace is out of credits. Add credits to continue.",
    "You hit your spend cap set by the owner of your workspace. Ask an owner to increase your spend cap to continue.",
    "Quota exceeded. Check your plan and billing details.",
    "rate limit exceeded: Rate limit reached for gpt-5 in organization on tokens per min",
    "exceeded retry limit, last status: 429 Too Many Requests, request id: req_1",
    "unexpected status 429 Too Many Requests: slow down, url: https://api.openai.com/v1/responses",
  ])("treats %j as a limit without a reset time", (message) => {
    expect(classifyFailure(message, now)).toEqual({ kind: "rate_limited", resetAt: null });
  });

  it.each([
    // The real signed-out transcript (fixture signed-out.jsonl).
    "unexpected status 401 Unauthorized: Missing bearer or basic authentication in header, url: https://api.openai.com/v1/responses",
    "Your access token could not be refreshed because your refresh token has expired. Please log out and sign in again.",
    "To use Codex with your ChatGPT plan, upgrade to Plus: https://chatgpt.com/explore/plus.",
    "Not logged in",
  ])("treats %j as a sign-in problem", (message) => {
    expect(classifyFailure(message, now)).toEqual({ kind: "auth" });
  });

  it.each([
    "Selected model is at capacity. Please try a different model.",
    "Codex ran out of room in the model's context window. Start a new thread or clear earlier history before retrying.",
    "stream disconnected before completion: connection reset",
  ])("leaves %j as an ordinary failure", (message) => {
    expect(classifyFailure(message, now)).toEqual({ kind: "other" });
  });
});

describe("parseResetAt", () => {
  it("refuses times and dates that do not exist", () => {
    expect(parseResetAt("try again at 13:10 PM.", now)).toBeNull();
    expect(parseResetAt("try again at 4:75 AM.", now)).toBeNull();
    expect(parseResetAt("try again at Feb 30th, 2027 4:50 AM.", now)).toBeNull();
    expect(parseResetAt("try again at Foo 3rd, 2027 4:50 AM.", now)).toBeNull();
  });
});
