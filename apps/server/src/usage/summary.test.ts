import type { LimitEstimate } from "@diwan/contracts";
import { describe, expect, it } from "vitest";

import {
  NO_USAGE,
  addSums,
  billingOf,
  parseSum,
  remainingOf,
  toTotals,
  windowMs,
} from "./summary.js";

describe("usage sums (DIW-114)", () => {
  it("turn micro-dollars into dollars only at the end, so cents add up", () => {
    const tenth = { ...NO_USAGE, estimatedMicroUsd: 100_000n };
    let sum = NO_USAGE;
    for (let index = 0; index < 3; index += 1) sum = addSums(sum, tenth);
    // 0.1 + 0.1 + 0.1 in floating point is 0.30000000000000004.
    expect(toTotals(sum).estimatedCostUsd).toBe(0.3);
    expect(toTotals({ ...NO_USAGE, exactMicroUsd: 1n }).exactCostUsd).toBe(0.000001);
  });

  it("keep unpriced tokens apart from the priced cost", () => {
    const sum = addSums(
      { ...NO_USAGE, inputTokens: 10n, exactMicroUsd: 420_000n },
      { ...NO_USAGE, inputTokens: 900n, cacheTokens: 300n, unpricedTokens: 1_200n },
    );
    expect(toTotals(sum)).toEqual({
      inputTokens: 910,
      outputTokens: 0,
      cacheTokens: 300,
      exactCostUsd: 0.42,
      estimatedCostUsd: 0,
      unpricedTokens: 1_200,
      capped: false,
    });
  });
});

describe("safe sums (DIW-114 security review)", () => {
  const big = (value: bigint) => ({ ...NO_USAGE, inputTokens: value });

  it("keep sums exact as big integers and cap only what a client can't hold, saying so", () => {
    const max = BigInt(Number.MAX_SAFE_INTEGER);
    expect(toTotals(big(max))).toMatchObject({
      inputTokens: Number.MAX_SAFE_INTEGER,
      capped: false,
    });
    // Past 2^53 − 1, and past int64 (2^63 − 1): shown at the cap, marked capped.
    for (const value of [max + 1n, 2n ** 63n * 3n]) {
      expect(toTotals(big(value))).toMatchObject({
        inputTokens: Number.MAX_SAFE_INTEGER,
        capped: true,
      });
    }
    const dollars = toTotals({ ...NO_USAGE, exactMicroUsd: 2n ** 64n });
    expect(dollars).toMatchObject({
      exactCostUsd: Number.MAX_SAFE_INTEGER / 1_000_000,
      capped: true,
    });
  });

  it("read database sums from text, never through a float", () => {
    expect(parseSum("9007199254740993")).toBe(9007199254740993n);
    expect(parseSum(null)).toBe(0n);
    expect(() => parseSum("1.5")).toThrow();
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
    window === "5h" ? { tokens: 420_000n, microUsd: 0n } : { tokens: 0n, microUsd: 36_000_000n };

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
    const over = () => ({ tokens: 2n ** 70n, microUsd: 0n });
    expect(remainingOf("subscription", [fiveHours], over)?.fractionLeft).toBe(0);
  });

  it("reads limit windows", () => {
    expect(windowMs("30m")).toBe(1_800_000);
    expect(windowMs("5h")).toBe(18_000_000);
    expect(windowMs("7d")).toBe(604_800_000);
  });
});
