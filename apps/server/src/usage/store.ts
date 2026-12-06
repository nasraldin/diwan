import {
  type ProviderAccount,
  RunState,
  USAGE_RUNS_LIMIT,
  type UsageAccount,
  type UsageRun,
  type UsageSummary,
} from "@diwan/contracts";
import { type SQL, sql } from "drizzle-orm";

import type { Database, Executor } from "../db/client.js";
import { owner } from "../db/schema.js";
import { dayBounds } from "./period.js";
import {
  NO_USAGE,
  type UsageSums,
  addSums,
  billingOf,
  parseSum,
  remainingOf,
  toTotals,
  windowMs,
} from "./summary.js";

/** A row's tokens of every kind, added as `numeric` so three large bigints can't overflow. */
const ALL_TOKENS = sql`(input_tokens::numeric + output_tokens + cache_tokens)`;

/**
 * Sums of `usage_records` rows as exact whole numbers in text. Postgres sums bigints as
 * `numeric`, which has no int64 overflow; nothing is cast back to bigint, and the text becomes a
 * JS `bigint` ({@link parseSum}), so no sum is ever rounded or refused here.
 */
const SUMS = sql`
  coalesce(sum(input_tokens), 0)::text AS input_tokens,
  coalesce(sum(output_tokens), 0)::text AS output_tokens,
  coalesce(sum(cache_tokens), 0)::text AS cache_tokens,
  coalesce(sum(cost_micro_usd) FILTER (WHERE exact), 0)::text AS exact_micro_usd,
  coalesce(sum(cost_micro_usd) FILTER (WHERE NOT exact), 0)::text AS estimated_micro_usd,
  coalesce(sum(${ALL_TOKENS}) FILTER (WHERE cost_micro_usd IS NULL), 0)::text AS unpriced_tokens`;

interface SumsRow extends Record<string, unknown> {
  input_tokens: string;
  output_tokens: string;
  cache_tokens: string;
  exact_micro_usd: string;
  estimated_micro_usd: string;
  unpriced_tokens: string;
}

const toSums = (row: SumsRow): UsageSums => ({
  inputTokens: parseSum(row.input_tokens),
  outputTokens: parseSum(row.output_tokens),
  cacheTokens: parseSum(row.cache_tokens),
  exactMicroUsd: parseSum(row.exact_micro_usd),
  estimatedMicroUsd: parseSum(row.estimated_micro_usd),
  unpricedTokens: parseSum(row.unpriced_tokens),
});

/** The owner has no time zone yet: there is no owner (the routes need one, so a server fault). */
export class NoOwnerError extends Error {
  constructor() {
    super("usage needs the owner's time zone, and there is no owner");
    this.name = "NoOwnerError";
  }
}

/**
 * The Usage view's queries (S08): usage records and limit events, counted in the owner's day.
 * Every figure comes from `usage_records`, so the totals, accounts and runs add up.
 */
export class UsageStore {
  readonly db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  /**
   * Today in the owner's time zone, by account, with the runs that cost the most. One
   * read-only snapshot, so every figure is from the same moment and they add up.
   */
  today(now: Date, accounts: readonly ProviderAccount[]): Promise<UsageSummary> {
    return this.db.transaction((tx) => this.summarise(tx, now, accounts), {
      isolationLevel: "repeatable read",
      accessMode: "read only",
    });
  }

  private async summarise(
    tx: Executor,
    now: Date,
    accounts: readonly ProviderAccount[],
  ): Promise<UsageSummary> {
    const rows = async <T extends Record<string, unknown>>(query: SQL): Promise<T[]> =>
      (await tx.execute<T>(query)).rows as T[];
    const [found] = await tx.select({ timezone: owner.timezone }).from(owner);
    if (found === undefined) throw new NoOwnerError();
    const timeZone = found.timezone;
    const { from, to } = dayBounds(now, timeZone);
    const inPeriod = (column: string) =>
      sql`${sql.raw(column)} >= ${from.toISOString()}::timestamptz AND ${sql.raw(column)} < ${to.toISOString()}::timestamptz`;

    const maps = await loadUsageMaps(rows, inPeriod, accounts);
    const usageAccounts = await Promise.all(
      accounts.map((account) => buildUsageAccount(account, now, rows, maps)),
    );
    const runs = await loadTopRuns(rows, inPeriod);

    // Totals from every record of the day, so they add up with the accounts (and count usage
    // whose account is gone).
    const [total] = await rows<SumsRow & { run_count: string }>(sql`
      SELECT count(DISTINCT run_id) AS run_count, ${SUMS}
      FROM usage_records WHERE ${inPeriod("at")}`);
    const totals = total === undefined ? NO_USAGE : addSums(NO_USAGE, toSums(total));

    return {
      period: "today",
      from: from.toISOString(),
      to: to.toISOString(),
      timeZone,
      asOf: now.toISOString(),
      totals: toTotals(totals),
      accounts: usageAccounts,
      runs,
      runCount: total === undefined ? 0 : Number(total.run_count),
    };
  }
}

type RowsFn = <T extends Record<string, unknown>>(query: SQL) => Promise<T[]>;
type InPeriod = (column: string) => SQL;

interface UsageMaps {
  byAccount: Map<string, { sums: UsageSums; runCount: number }>;
  latestExact: Map<string, boolean>;
  limitCounts: Map<string, number>;
  lastLimits: Map<string, { at: Date; reset_at: Date | null }>;
}

async function loadUsageMaps(
  rows: RowsFn,
  inPeriod: InPeriod,
  accounts: readonly ProviderAccount[],
): Promise<UsageMaps> {
  const byAccount = new Map(
    (
      await rows<SumsRow & { provider_account_id: string; run_count: string }>(sql`
          SELECT provider_account_id, count(DISTINCT run_id) AS run_count, ${SUMS}
          FROM usage_records WHERE ${inPeriod("at")} GROUP BY provider_account_id`)
    ).map((row) => [
      row.provider_account_id,
      { sums: toSums(row), runCount: Number(row.run_count) },
    ]),
  );

  // Both read from any day, but only for the accounts shown, one index lookup each
  // (`…_account_at_idx`), so a refresh never scans every row ever written.
  const ids = `{${accounts.map((account) => account.id).join(",")}}`;
  // How a signed-in CLI is paid for follows its latest usage, from any day.
  const latestExact = new Map(
    (
      await rows<{ provider_account_id: string; exact: boolean }>(sql`
          SELECT account.id AS provider_account_id, latest.exact
          FROM unnest(${ids}::uuid[]) AS account(id)
          CROSS JOIN LATERAL (
            SELECT exact FROM usage_records
            WHERE provider_account_id = account.id
            ORDER BY at DESC, seq DESC LIMIT 1
          ) AS latest`)
    ).map((row) => [row.provider_account_id, row.exact]),
  );

  const limitCounts = new Map(
    (
      await rows<{ provider_account_id: string; count: string }>(sql`
          SELECT account.id AS provider_account_id,
            (SELECT count(*) FROM limit_events WHERE provider_account_id = account.id) AS count
          FROM unnest(${ids}::uuid[]) AS account(id)`)
    ).map((row) => [row.provider_account_id, Number(row.count)]),
  );
  const lastLimits = new Map(
    (
      await rows<{ provider_account_id: string; at: Date; reset_at: Date | null }>(sql`
          SELECT DISTINCT ON (provider_account_id) provider_account_id, at, reset_at
          FROM limit_events WHERE ${inPeriod("at")}
          ORDER BY provider_account_id, at DESC, seq DESC`)
    ).map((row) => [row.provider_account_id, row]),
  );
  return { byAccount, latestExact, limitCounts, lastLimits };
}

function subscriptionWindowKeys(
  billing: ReturnType<typeof billingOf>,
  limits: ProviderAccount["limits"],
): string[] {
  if (billing !== "subscription") return [];
  const keys: string[] = [];
  for (const limit of limits) {
    if (!keys.includes(limit.window)) keys.push(limit.window);
  }
  return keys;
}

function lastLimitOf(
  last: { at: Date; reset_at: Date | null } | undefined,
): UsageAccount["lastLimit"] {
  if (last === undefined) return null;
  return {
    at: new Date(last.at).toISOString(),
    resetAt: last.reset_at === null ? null : new Date(last.reset_at).toISOString(),
  };
}

async function windowUsage(
  accountId: string,
  window: string,
  now: Date,
  rows: RowsFn,
): Promise<readonly [string, { tokens: bigint; microUsd: bigint }]> {
  const since = new Date(now.getTime() - windowMs(window));
  const [row] = await rows<SumsRow>(sql`
          SELECT ${SUMS} FROM usage_records
          WHERE provider_account_id = ${accountId}
            AND at > ${since.toISOString()}::timestamptz AND at <= ${now.toISOString()}::timestamptz`);
  const sums = row === undefined ? NO_USAGE : toSums(row);
  return [
    window,
    {
      tokens: sums.inputTokens + sums.outputTokens + sums.cacheTokens,
      microUsd: sums.exactMicroUsd + sums.estimatedMicroUsd,
    },
  ];
}

async function buildUsageAccount(
  account: ProviderAccount,
  now: Date,
  rows: RowsFn,
  maps: UsageMaps,
): Promise<UsageAccount> {
  const own = maps.byAccount.get(account.id);
  const billing = billingOf(account.kind, maps.latestExact.get(account.id) ?? null);
  const windowKeys = subscriptionWindowKeys(billing, account.limits);
  const windows = new Map(
    await Promise.all(windowKeys.map((window) => windowUsage(account.id, window, now, rows))),
  );
  return {
    account,
    billing,
    usage: toTotals(own?.sums ?? NO_USAGE),
    runCount: own?.runCount ?? 0,
    limitEvents: maps.limitCounts.get(account.id) ?? 0,
    lastLimit: lastLimitOf(maps.lastLimits.get(account.id)),
    remaining: remainingOf(
      billing,
      account.limits,
      (window) => windows.get(window) ?? { tokens: 0n, microUsd: 0n },
    ),
  };
}

async function loadTopRuns(rows: RowsFn, inPeriod: InPeriod): Promise<UsageRun[]> {
  const runRows = await rows<
    SumsRow & {
      run_id: string;
      task_key: string;
      title: string;
      adapter: string;
      provider_account_id: string;
      state: string;
    }
  >(sql`
      SELECT s.*, r.task_key, r.title, r.adapter, r.provider_account_id, r.state
      FROM (
        SELECT run_id, ${SUMS},
          coalesce(sum(cost_micro_usd), 0) AS priced_micro_usd,
          sum(${ALL_TOKENS}) AS all_tokens
        FROM usage_records WHERE ${inPeriod("at")} GROUP BY run_id
      ) s JOIN runs r ON r.id = s.run_id
      ORDER BY s.priced_micro_usd DESC, s.all_tokens DESC, s.run_id
      LIMIT ${USAGE_RUNS_LIMIT}`);
  return runRows.map((row) => ({
    runId: row.run_id,
    taskKey: row.task_key,
    title: row.title,
    adapter: row.adapter,
    providerAccountId: row.provider_account_id,
    state: RunState.parse(row.state),
    usage: toTotals(toSums(row)),
  }));
}
