import type {
  LimitEstimate,
  ProviderAccountKind,
  UsageBilling,
  UsageRemaining,
  UsageTotals,
} from "@diwan/contracts";

/**
 * The pure parts of the Usage view (S08): how sums read, how an account is paid for, and what is
 * left of a subscription. The queries are in `store.ts`.
 */

/**
 * Usage sums as exact big integers: whole tokens and micro-dollars. Postgres adds them as
 * `numeric` (no int64 overflow, whatever the agents reported), and they stay exact until
 * {@link toTotals}, the one place they become JSON numbers.
 */
export interface UsageSums {
  inputTokens: bigint;
  outputTokens: bigint;
  cacheTokens: bigint;
  /** Priced by an API key. */
  exactMicroUsd: bigint;
  /** A subscription's cost-equivalent. */
  estimatedMicroUsd: bigint;
  /** Input, output and cache tokens with no known price. */
  unpricedTokens: bigint;
}

export const NO_USAGE: UsageSums = {
  inputTokens: 0n,
  outputTokens: 0n,
  cacheTokens: 0n,
  exactMicroUsd: 0n,
  estimatedMicroUsd: 0n,
  unpricedTokens: 0n,
};

/** A database sum (`numeric` as text, null for none) as an exact integer. */
export function parseSum(value: string | null | undefined): bigint {
  if (value === null || value === undefined) return 0n;
  if (!/^\d+$/.test(value)) throw new Error(`usage sum is not a whole number: ${value}`);
  return BigInt(value);
}

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

/**
 * Sums as the API sends them. A sum past 2^53 − 1 (the largest whole number a JSON client holds
 * exactly) is sent at that cap with `capped: true`: a lower bound that says so, never a
 * silently rounded figure. Dollars come from micro-dollars only here, so cents add up.
 */
export function toTotals(sums: UsageSums): UsageTotals {
  let capped = false;
  const safe = (value: bigint): number => {
    if (value <= MAX_SAFE) return Number(value);
    capped = true;
    return Number.MAX_SAFE_INTEGER;
  };
  const totals = {
    inputTokens: safe(sums.inputTokens),
    outputTokens: safe(sums.outputTokens),
    cacheTokens: safe(sums.cacheTokens),
    exactCostUsd: safe(sums.exactMicroUsd) / 1_000_000,
    estimatedCostUsd: safe(sums.estimatedMicroUsd) / 1_000_000,
    unpricedTokens: safe(sums.unpricedTokens),
  };
  return { ...totals, capped };
}

export function addSums(a: UsageSums, b: UsageSums): UsageSums {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheTokens: a.cacheTokens + b.cacheTokens,
    exactMicroUsd: a.exactMicroUsd + b.exactMicroUsd,
    estimatedMicroUsd: a.estimatedMicroUsd + b.estimatedMicroUsd,
    unpricedTokens: a.unpricedTokens + b.unpricedTokens,
  };
}

/**
 * How an account is paid for (docs/06 §7). The kind says so for API keys and subscriptions; a
 * signed-in CLI (`localCli`) can be either, so its latest usage says: exact usage is billed by an
 * API key, an estimate is a subscription. With no usage yet, it is unknown.
 */
export function billingOf(kind: ProviderAccountKind, latestExact: boolean | null): UsageBilling {
  if (kind === "apiKey") return "api";
  if (kind === "subscription") return "subscription";
  if (latestExact === null) return "unknown";
  return latestExact ? "api" : "subscription";
}

/** What an account used in a recent window, for a remaining estimate. */
export interface WindowUse {
  tokens: bigint;
  microUsd: bigint;
}

/** A learned limit's window (`5h`, `7d`, `30m`) in milliseconds. */
export function windowMs(window: string): number {
  const amount = Number(window.slice(0, -1));
  const unit = window.slice(-1);
  let minutes: number;
  if (unit === "m") minutes = 1;
  else if (unit === "h") minutes = 60;
  else minutes = 24 * 60;
  return amount * minutes * 60_000;
}

/**
 * What is left of a subscription's learned limits: the tightest one (least left). Only
 * subscriptions have one; an API account's spend is exact, and its budget is DIW-502. Limits
 * counted in requests are skipped: usage records count tokens and dollars, not requests. Null
 * when no limit is learned yet, so nothing is shown as known that isn't.
 */
export function remainingOf(
  billing: UsageBilling,
  limits: readonly LimitEstimate[],
  used: (window: string) => WindowUse,
): UsageRemaining | null {
  if (billing !== "subscription") return null;
  let tightest: UsageRemaining | null = null;
  for (const limit of limits) {
    if (limit.unit === "requests" || limit.limit <= 0) continue;
    const use = used(limit.window);
    // A ratio needs no exactness past 2^53: Number() of a huge sum is still “more than the limit”.
    const consumed =
      limit.unit === "tokens" ? Number(use.tokens) : Number(use.microUsd) / 1_000_000;
    const fractionLeft = Math.min(1, Math.max(0, 1 - consumed / limit.limit));
    if (tightest === null || fractionLeft < tightest.fractionLeft) {
      tightest = { ...limit, fractionLeft };
    }
  }
  return tightest;
}
