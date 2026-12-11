import { type RunUsage, UsageAccount, type UsageTotals } from "@diwan/contracts";
import { describe, expect, it } from "vitest";

import { render } from "./first-run/test-render.js";
import {
  costBasis,
  formatCost,
  formatTokens,
  formatUsd,
  runCostShort,
  staleNotice,
  limitCaption,
  totalsCost,
  usageWindow,
} from "./usage-present.js";

const { AccountCard } = await import("./usage-view.js");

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
    // Capped and an estimate: both marks stay.
    expect(formatCost(usage({ capped: true, exact: false }))).toBe("≥ ≈ $0.42");
  });

  it("puts a run's cost in one short line for Home rows and the Run view header", () => {
    const t = (key: string, values?: Record<string, unknown>) =>
      `${key}:${String(values?.["tokens"])}`;
    expect(runCostShort(usage(), t)).toEqual({ text: "$0.42", figure: true });
    expect(runCostShort(usage({ exact: false }), t)).toEqual({ text: "≈ $0.42", figure: true });
    // A sentence, not a figure: it follows the page's direction and font (only the count is LTR).
    expect(runCostShort(usage({ costUsd: null }), t)).toEqual({
      text: "usage.run.unpriced:\u20661.5K\u2069",
      figure: false,
    });
    expect(
      runCostShort(usage({ inputTokens: 0, outputTokens: 0, cacheTokens: 0, costUsd: 0 }), t),
    ).toEqual({ text: "—", figure: true });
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

describe("an account's latest limit", () => {
  const asOf = "2026-11-10T10:00:00.000Z"; // 14:00 in Dubai
  it("says when it resets, on the owner's clock, with the date when that is another day", () => {
    expect(
      limitCaption(
        { at: "2026-11-10T09:10:00.000Z", resetAt: "2026-11-10T11:00:00.000Z" },
        asOf,
        "Asia/Dubai",
        "en-GB",
      ),
    ).toEqual({ key: "usage.limit.until", values: { time: "13:10", reset: "15:00" }, ahead: true });
    const weekly = limitCaption(
      { at: "2026-11-10T09:10:00.000Z", resetAt: "2026-11-13T05:00:00.000Z" },
      asOf,
      "Asia/Dubai",
      "en-GB",
    );
    expect(weekly.values["reset"]).toMatch(/Fri.*13.*Nov.*09:00|09:00.*Fri.*13.*Nov/);
  });

  it("leaves out a reset already past, or one the provider didn't give", () => {
    for (const resetAt of ["2026-11-09T14:00:00.000Z", null]) {
      expect(
        limitCaption({ at: "2026-11-10T00:41:00.000Z", resetAt }, asOf, "Asia/Dubai", "en-GB"),
      ).toEqual({ key: "usage.limit.at", values: { time: "04:41" }, ahead: false });
    }
  });
});

describe("Home's Usage today when a refresh fails (review R5)", () => {
  const t = (key: string, values?: Record<string, unknown>) =>
    `${key}${values === undefined ? "" : `:${String(values["time"])}`}`;
  const loadedAt = new Date("2026-11-12T10:02:00.000Z");

  it("says the kept figures are old, with the time they are from on the owner's clock", () => {
    expect(staleNotice({ failed: true, loadedAt, timeZone: "Asia/Dubai" }, t, "en")).toBe(
      "home.usageToday.stale:14:02",
    );
  });

  it("says nothing while the figures are fresh, or when nothing was loaded yet", () => {
    expect(staleNotice({ failed: false, loadedAt, timeZone: "Asia/Dubai" }, t, "en")).toBeNull();
    expect(
      staleNotice({ failed: true, loadedAt: null, timeZone: "Asia/Dubai" }, t, "en"),
    ).toBeNull();
    expect(staleNotice({ failed: true, loadedAt, timeZone: null }, t, "en")).toBeNull();
  });
});

describe("provider account usage cards", () => {
  const asOf = "2026-11-10T10:00:00.000Z";
  const timeZone = "Asia/Dubai";
  const provider = { id: "00000000-0000-4000-8000-000000000001", provider: "claude", limits: [] };

  it("shows a learned subscription balance and the reset in the owner’s time zone", () => {
    const usage = UsageAccount.parse({
      account: {
        ...provider,
        kind: "subscription",
        label: "Planning subscription",
        state: "cooling",
        resetAt: "2026-11-10T11:00:00.000Z",
      },
      billing: "subscription",
      usage: totals({ inputTokens: 1_240, estimatedCostUsd: 0.42 }),
      runCount: 1,
      limitEvents: 2,
      remaining: { window: "5h", limit: 2_000, unit: "tokens", confidence: 0.8, fractionLeft: 0.1 },
      lastLimit: { at: "2026-11-10T09:10:00.000Z", resetAt: "2026-11-10T11:00:00.000Z" },
    });
    const card = render(AccountCard, { usage, runners: [], asOf, timeZone });
    expect(card).toContain('aria-label="Planning subscription"');
    expect(card).toContain("≈ $0.42");
    expect(card).toContain("≈ 10%");
    expect(card).toContain("left in the last 5 hours");
    expect(card).toContain("learned from 2 limits");
    expect(card).toContain('data-tone="warning"');
    expect(card).toContain("Limit reached at 13:10 · resets at 15:00");
  });

  it("reports unpriced API tokens without showing a subscription allowance or an artificial zero cost", () => {
    const usage = UsageAccount.parse({
      account: { ...provider, kind: "apiKey", state: "active", label: "Research API" },
      billing: "api",
      usage: totals({ inputTokens: 950, unpricedTokens: 950 }),
      runCount: 1,
      limitEvents: 0,
      remaining: null,
      lastLimit: null,
    });
    const card = render(AccountCard, { usage, runners: [], asOf, timeZone });
    expect(card).toContain('aria-label="Research API"');
    expect(card).toContain("950");
    expect(card).toContain("no price");
    expect(card).not.toContain("$0.00");
    expect(card).not.toContain("Remaining");
    expect(card).not.toContain("dw-progress");
  });
});
