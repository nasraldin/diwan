import type { LimitEstimate } from "@diwan/contracts";
import { describe, expect, it } from "vitest";

import { NO_USAGE, addSums, billingOf, remainingOf, toTotals, windowMs } from "./summary.js";

describe("usage sums (DIW-114)", () => {
  it("turn micro-dollars into dollars only at the end, so cents add up", () => {
    const tenth = { ...NO_USAGE, estimatedMicroUsd: 100_000 };
    let sum = NO_USAGE;
    for (let index = 0; index < 3; index += 1) sum = addSums(sum, tenth);
    // 0.1 + 0.1 + 0.1 in floating point is 0.30000000000000004.
    expect(toTotals(sum).estimatedCostUsd).toBe(0.3);
    expect(toTotals({ ...NO_USAGE, exactMicroUsd: 1 }).exactCostUsd).toBe(0.000001);
  });

  it("keep unpriced tokens apart from the priced cost", () => {
    const sum = addSums(
      { ...NO_USAGE, inputTokens: 10, exactMicroUsd: 420_000 },
      { ...NO_USAGE, inputTokens: 900, cacheTokens: 300, unpricedTokens: 1_200 },
    );
    expect(toTotals(sum)).toEqual({
      inputTokens: 910,
      outputTokens: 0,
      cacheTokens: 300,
      exactCostUsd: 0.42,
      estimatedCostUsd: 0,
      unpricedTokens: 1_200,
    });
  });
});

describe("billingOf", () => {
  it("follows the account kind, or a signed-in CLI's latest usage", () => {
    expect(billingOf("apiKey", false)).toBe("api");
    expect(billingOf("subscription", true)).toBe("subscription");
    expect(billingOf("localCli", true)).toBe("api");
    expect(billingOf("localCli", false)).toBe("subscription");
    expect(billingOf("localCli", null)).toBe("unknown");
  });
});

describe("remainingOf: a subscription's remaining is an estimate (≈)", () => {
  const fiveHours: LimitEstimate = {
    window: "5h",
    limit: 1_000_000,
    unit: "tokens",
    confidence: 0.6,
  };
  const weekly: LimitEstimate = { window: "7d", limit: 50, unit: "usd", confidence: 0.3 };
  const used = (window: string) =>
    window === "5h" ? { tokens: 420_000, microUsd: 0 } : { tokens: 0, microUsd: 36_000_000 };

  it("is the tightest learned limit, with how sure it is", () => {
    expect(remainingOf("subscription", [fiveHours, weekly], used)).toEqual({
      ...weekly,
      fractionLeft: expect.closeTo(0.28, 10) as number,
    });
    expect(remainingOf("subscription", [fiveHours], used)).toEqual({
      ...fiveHours,
      fractionLeft: expect.closeTo(0.58, 10) as number,
    });
  });

  it("is null before any limit is learned, for API accounts, and for request limits", () => {
    expect(remainingOf("subscription", [], used)).toBeNull();
    expect(remainingOf("api", [fiveHours], used)).toBeNull();
    expect(remainingOf("unknown", [fiveHours], used)).toBeNull();
    const requests: LimitEstimate = { window: "5h", limit: 100, unit: "requests", confidence: 1 };
    expect(remainingOf("subscription", [requests], used)).toBeNull();
  });

  it("never goes below nothing left", () => {
    const over = () => ({ tokens: 2_000_000, microUsd: 0 });
    expect(remainingOf("subscription", [fiveHours], over)?.fractionLeft).toBe(0);
  });

  it("reads limit windows", () => {
    expect(windowMs("30m")).toBe(1_800_000);
    expect(windowMs("5h")).toBe(18_000_000);
    expect(windowMs("7d")).toBe(604_800_000);
  });
});
