import type { RunUsage, UsageTotals } from "@diwan/contracts";
import { describe, expect, it } from "vitest";

import {
  costBasis,
  formatCost,
  formatTokens,
  formatUsd,
  runCostShort,
  totalsCost,
  usageWindow,
} from "./usage-present.js";

const usage = (over: Partial<RunUsage> = {}): RunUsage => ({
  inputTokens: 1_200,
  outputTokens: 340,
  cacheTokens: 0,
  costUsd: 0.42,
  exact: true,
  capped: false,
  ...over,
});
const totals = (over: Partial<UsageTotals> = {}): UsageTotals => ({
  inputTokens: 0,
  outputTokens: 0,
  cacheTokens: 0,
  exactCostUsd: 0,
  estimatedCostUsd: 0,
  unpricedTokens: 0,
  capped: false,
  ...over,
});

describe("cost on every run (DIW-114)", () => {
  it("says how sure a run's cost is: exact, ≈ estimate, no price, or no usage yet", () => {
    expect(costBasis(usage())).toBe("exact");
    expect(costBasis(usage({ exact: false }))).toBe("estimated");
    expect(costBasis(usage({ costUsd: null, exact: false }))).toBe("unpriced");
    // No usage reported yet is not “$0.00”.
    expect(costBasis(usage({ inputTokens: 0, outputTokens: 0, cacheTokens: 0, costUsd: 0 }))).toBe(
      "none",
    );
  });

  it("writes dollars to the cent, never a tiny cost as $0.00, and estimates with ≈", () => {
    expect(formatUsd(0)).toBe("$0.00");
    expect(formatUsd(0.004)).toBe("<$0.01");
    expect(formatUsd(0.005)).toBe("$0.01");
    expect(formatUsd(18.4)).toBe("$18.40");
    expect(formatUsd(1234.5)).toBe("$1,234.50");
    expect(formatCost(usage())).toBe("$0.42");
    expect(formatCost(usage({ exact: false }))).toBe("≈ $0.42");
    expect(formatCost(usage({ costUsd: null }))).toBeNull();
    expect(formatCost(usage({ capped: true }))).toBe("≥ $0.42");
  });

  it("puts a run's cost in one short line for Home rows and the Run view header", () => {
    const t = (key: string, values?: Record<string, unknown>) =>
      `${key}:${String(values?.["tokens"])}`;
    expect(runCostShort(usage(), t)).toBe("$0.42");
    expect(runCostShort(usage({ exact: false }), t)).toBe("≈ $0.42");
    expect(runCostShort(usage({ costUsd: null }), t)).toBe("usage.account.tokens:1.5K");
    expect(
      runCostShort(usage({ inputTokens: 0, outputTokens: 0, cacheTokens: 0, costUsd: 0 }), t),
    ).toBe("—");
  });

  it("writes token counts short, the same in both languages", () => {
    expect(formatTokens(950)).toBe("950");
    expect(formatTokens(1_240)).toBe("1.2K");
    expect(formatTokens(41_234_567)).toBe("41.2M");
  });
});

describe("the Usage view's total cost", () => {
  it("is exact, ≈ when any part is estimated, and keeps unpriced tokens apart", () => {
    expect(totalsCost(totals())).toEqual({ value: "$0.00", basis: "none" });
    expect(totalsCost(totals({ exactCostUsd: 3.2 }))).toEqual({ value: "$3.20", basis: "exact" });
    expect(totalsCost(totals({ estimatedCostUsd: 15.2 }))).toEqual({
      value: "≈ $15.20",
      basis: "estimated",
    });
    expect(totalsCost(totals({ exactCostUsd: 3.2, estimatedCostUsd: 15.2 }))).toEqual({
      value: "≈ $18.40",
      basis: "mixed",
    });
    // Only tokens with no price: no dollar figure is made up.
    expect(totalsCost(totals({ unpricedTokens: 1_240, inputTokens: 1_240 }))).toEqual({
      value: "—",
      basis: "unpriced",
    });
    expect(totalsCost(totals({ exactCostUsd: 1, capped: true })).value).toBe("≥ $1.00");
  });

  it("reads a learned limit's window", () => {
    expect(usageWindow("5h")).toEqual({ key: "usage.window.hours", count: 5 });
    expect(usageWindow("7d")).toEqual({ key: "usage.window.days", count: 7 });
    expect(usageWindow("30m")).toEqual({ key: "usage.window.minutes", count: 30 });
  });
});
