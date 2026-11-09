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

/** Usage sums as the database keeps them: whole tokens and micro-dollars. */
export interface UsageSums {
  inputTokens: number;
  outputTokens: number;
  cacheTokens: number;
  /** Priced by an API key. */
  exactMicroUsd: number;
  /** A subscription's cost-equivalent. */
  estimatedMicroUsd: number;
  /** Input, output and cache tokens with no known price. */
  unpricedTokens: number;
}

export const NO_USAGE: UsageSums = {
  inputTokens: 0,
  outputTokens: 0,
  cacheTokens: 0,
  exactMicroUsd: 0,
  estimatedMicroUsd: 0,
  unpricedTokens: 0,
};

/** Micro-dollars to dollars. Sums stay integers until here, so they add up exactly. */
const usd = (micro: number): number => micro / 1_000_000;

export function toTotals(sums: UsageSums): UsageTotals {
  return {
    inputTokens: sums.inputTokens,
    outputTokens: sums.outputTokens,
    cacheTokens: sums.cacheTokens,
    exactCostUsd: usd(sums.exactMicroUsd),
    estimatedCostUsd: usd(sums.estimatedMicroUsd),
    unpricedTokens: sums.unpricedTokens,
  };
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
  tokens: number;
  microUsd: number;
}

/** A learned limit's window (`5h`, `7d`, `30m`) in milliseconds. */
export function windowMs(window: string): number {
  const amount = Number(window.slice(0, -1));
  const unit = window.slice(-1);
  const minutes = unit === "m" ? 1 : unit === "h" ? 60 : 24 * 60;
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
    const consumed = limit.unit === "tokens" ? use.tokens : use.microUsd / 1_000_000;
    const fractionLeft = Math.min(1, Math.max(0, 1 - consumed / limit.limit));
    if (tightest === null || fractionLeft < tightest.fractionLeft) {
      tightest = { ...limit, fractionLeft };
    }
  }
  return tightest;
}
