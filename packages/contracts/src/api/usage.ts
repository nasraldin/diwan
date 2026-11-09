import { z } from "zod";

import { LimitEstimate, ProviderAccount } from "../entities/provider-account.js";
import { RunState } from "../entities/run.js";
import { Id, TimeZone, Timestamp, TokenCount, Usd } from "../primitives.js";
import { publish } from "../registry.js";
import { commonErrors, ownerUnauthorized } from "./responses.js";
import { defineRoute } from "./route.js";

/** The periods the Usage view can show (S08). More come with DIW-507. */
export const UsagePeriod = publish(z.enum(["today"]), "UsagePeriod");
export type UsagePeriod = z.infer<typeof UsagePeriod>;

/**
 * Usage summed over some usage records. Cost is split by how sure it is: `exactCostUsd` was
 * billed by price (an API key), `estimatedCostUsd` is a subscription's cost-equivalent (shown
 * with ≈), and `unpricedTokens` are tokens nobody has a price for (never counted as $0).
 * Sums are kept exactly on the server; one that passes what a client can hold is `capped`.
 */
export const UsageTotals = publish(
  z.object({
    inputTokens: TokenCount,
    outputTokens: TokenCount,
    cacheTokens: TokenCount,
    exactCostUsd: Usd,
    estimatedCostUsd: Usd,
    unpricedTokens: TokenCount.describe("Tokens (input, output and cache) with no known price"),
    capped: z
      .boolean()
      .describe(
        "A sum passed 2^53 − 1 (the largest whole number clients hold exactly) and is shown at that cap: a lower bound",
      ),
  }),
  "UsageTotals",
);
export type UsageTotals = z.infer<typeof UsageTotals>;

/**
 * How an account is paid for: `api` (each token at its price: consumed is exact),
 * `subscription` (a plan: cost is a cost-equivalent, remaining is learned, both ≈) or `unknown`
 * (a signed-in CLI that has not reported usage yet).
 */
export const UsageBilling = publish(z.enum(["api", "subscription", "unknown"]), "UsageBilling");
export type UsageBilling = z.infer<typeof UsageBilling>;

/**
 * What is left of a subscription's learned limit (docs/06 §7), always an estimate: the share of
 * `limit` not used in the last `window`.
 */
export const UsageRemaining = publish(
  LimitEstimate.extend({
    fractionLeft: z.number().min(0).max(1),
  }),
  "UsageRemaining",
);
export type UsageRemaining = z.infer<typeof UsageRemaining>;

/** One provider account in the period: its state, what it used, and what is left. */
export const UsageAccount = publish(
  z.object({
    account: ProviderAccount,
    billing: UsageBilling,
    usage: UsageTotals,
    runCount: z.int().nonnegative().describe("Runs with usage on this account in the period"),
    limitEvents: z
      .int()
      .nonnegative()
      .describe("Limits this account has reached, ever: what its remaining estimate learns from"),
    lastLimit: z
      .object({
        at: Timestamp,
        resetAt: Timestamp.nullable().describe("Null when the provider gave no time"),
      })
      .nullable()
      .describe("The account's latest limit in the period; null when none"),
    remaining: UsageRemaining.nullable().describe(
      "Subscriptions only, from a learned limit; null when none is learned yet",
    ),
  }),
  "UsageAccount",
);
export type UsageAccount = z.infer<typeof UsageAccount>;

/** One run's usage in the period. */
export const UsageRun = publish(
  z.object({
    runId: Id,
    taskKey: z.string().min(1),
    title: z.string().min(1),
    adapter: z.string().min(1),
    providerAccountId: Id,
    state: RunState,
    usage: UsageTotals,
  }),
  "UsageRun",
);
export type UsageRun = z.infer<typeof UsageRun>;

/** Most runs a summary lists; `runCount` says how many there were. */
export const USAGE_RUNS_LIMIT = 20;

/**
 * The Usage view for one period (S08): totals, every provider account, and the runs that cost
 * the most. A day is the owner's calendar day in their time zone (`Owner.timezone`).
 */
export const UsageSummary = publish(
  z.object({
    period: UsagePeriod,
    from: Timestamp.describe("Start of the period (inclusive)"),
    to: Timestamp.describe("End of the period (exclusive); the next period starts here"),
    timeZone: TimeZone.describe("The owner's time zone the period is counted in"),
    asOf: Timestamp.describe("When the server made this summary"),
    totals: UsageTotals,
    accounts: z.array(UsageAccount),
    runs: z
      .array(UsageRun)
      .max(USAGE_RUNS_LIMIT)
      .describe(`The ${String(USAGE_RUNS_LIMIT)} runs that cost the most, then by tokens`),
    runCount: z.int().nonnegative().describe("Runs with usage in the period"),
  }),
  "UsageSummary",
);
export type UsageSummary = z.infer<typeof UsageSummary>;

export const GetUsageQuery = z.object({
  period: UsagePeriod.default("today"),
});

export const getUsage = defineRoute({
  operationId: "getUsage",
  method: "GET",
  path: "/v1/usage",
  summary: "Usage",
  description:
    "Tokens and cost in a period, by provider account, with the runs that cost the most (S08). Usage arrives as `usage` run events; refetch on `run.updated`.",
  tags: ["usage"],
  auth: "owner",
  query: GetUsageQuery,
  responses: {
    200: { description: "The period's usage", schema: UsageSummary },
    ...commonErrors,
    ...ownerUnauthorized,
  },
});
