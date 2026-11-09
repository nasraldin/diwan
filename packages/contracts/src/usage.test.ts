import { describe, expect, it } from "vitest";

import {
  USAGE_RUNS_LIMIT,
  UsageSummary,
  UsageTotals,
  apiRoutes,
  buildOpenApiDocument,
  getUsage,
} from "./index.js";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const zero: UsageTotals = {
  inputTokens: 0,
  outputTokens: 0,
  cacheTokens: 0,
  exactCostUsd: 0,
  estimatedCostUsd: 0,
  unpricedTokens: 0,
};
const account = {
  id: id(1),
  provider: "claude",
  kind: "localCli",
  label: "local:claude-code@This Mac",
  state: "cooling",
  resetAt: "2026-11-10T14:00:00.000Z",
  limits: [],
  runnerId: id(2),
};
const summary = {
  period: "today",
  from: "2026-11-09T20:00:00.000Z",
  to: "2026-11-10T20:00:00.000Z",
  timeZone: "Asia/Dubai",
  asOf: "2026-11-10T10:00:00.000Z",
  totals: { ...zero, inputTokens: 1200, estimatedCostUsd: 0.42 },
  accounts: [
    {
      account,
      billing: "subscription",
      usage: { ...zero, inputTokens: 1200, estimatedCostUsd: 0.42 },
      runCount: 1,
      limitEvents: 6,
      lastLimit: { at: "2026-11-10T09:00:00.000Z", resetAt: null },
      remaining: {
        window: "5h",
        limit: 1_000_000,
        unit: "tokens",
        confidence: 0.6,
        fractionLeft: 0.58,
      },
    },
  ],
  runs: [
    {
      runId: id(3),
      taskKey: "RUN-1",
      title: "Refund rules",
      adapter: "claude-code",
      providerAccountId: id(1),
      state: "rate_limited",
      usage: { ...zero, inputTokens: 1200, estimatedCostUsd: 0.42 },
    },
  ],
  runCount: 1,
};

describe("usage contract (DIW-114)", () => {
  it("parses a summary for today, by account", () => {
    expect(UsageSummary.safeParse(summary).error).toBeUndefined();
  });

  it("keeps remaining an estimate between 0 and 1, and lists at most the top runs", () => {
    const remaining = { ...summary.accounts[0]?.remaining, fractionLeft: 1.2 };
    const accounts = [{ ...summary.accounts[0], remaining }];
    expect(UsageSummary.safeParse({ ...summary, accounts }).success).toBe(false);
    const runs = Array.from({ length: USAGE_RUNS_LIMIT + 1 }, () => summary.runs[0]);
    expect(UsageSummary.safeParse({ ...summary, runs }).success).toBe(false);
  });

  it("refuses negative money and fractional tokens", () => {
    expect(UsageTotals.safeParse({ ...zero, exactCostUsd: -0.01 }).success).toBe(false);
    expect(UsageTotals.safeParse({ ...zero, unpricedTokens: 1.5 }).success).toBe(false);
  });

  it("is an owner route, today by default, and published in OpenAPI", () => {
    expect(apiRoutes).toContain(getUsage);
    expect(getUsage.auth).toBe("owner");
    expect(getUsage.query.parse({})).toEqual({ period: "today" });
    expect(getUsage.query.safeParse({ period: "week" }).success).toBe(false);
    const document = buildOpenApiDocument("0.0.0");
    expect(document.paths).toHaveProperty("/v1/usage");
    expect(document.components.schemas).toHaveProperty("UsageSummary");
  });
});
