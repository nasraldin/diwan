import type { RunUsage, UsageTotals } from "@diwan/contracts";

/**
 * How usage reads on screen (S04, S01, S08; DIW-114): pure, so every surface shows a cost the
 * same way. Dollars and token counts are written the same in both languages and kept left to
 * right (`<bdi dir="ltr">`), like the Figma frames (`$18.40`, `41.2M`). An estimate is marked ≈,
 * a sum stopped at its cap ≥, and a cost nobody knows is never written as $0.00.
 */

/**
 * A figure passed into a sentence, kept left to right whatever surrounds it: `≈ $1.37` and
 * `≈ 58%` start with no strong letter, so in an Arabic sentence the bidi algorithm could put
 * the ≈ after the amount. A left-to-right isolate (U+2066 … U+2069) keeps it in order.
 */
export const ltr = (figure: string): string => `\u2066${figure}\u2069`;

/** How sure a run's cost is. `none`: no usage reported yet. */
export type CostBasis = "exact" | "estimated" | "unpriced" | "none";

const tokensOf = (usage: {
  inputTokens: number;
  outputTokens: number;
  cacheTokens: number;
}): number => usage.inputTokens + usage.outputTokens + usage.cacheTokens;

export function costBasis(usage: RunUsage): CostBasis {
  if (usage.costUsd === null) return "unpriced";
  if (tokensOf(usage) === 0 && usage.costUsd === 0) return "none";
  return usage.exact ? "exact" : "estimated";
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** Dollars to the cent; a cost too small to show as a cent is `<$0.01`, never `$0.00`. */
export function formatUsd(amount: number): string {
  return amount > 0 && amount < 0.005 ? "<$0.01" : usd.format(amount);
}

const mark = (value: string, estimated: boolean, capped: boolean): string =>
  `${capped ? "≥ " : ""}${estimated ? "≈ " : ""}${value}`;

/** A run's cost as written on Home and in the Run view; null when it has no known price. */
export function formatCost(usage: RunUsage): string | null {
  if (usage.costUsd === null) return null;
  return mark(formatUsd(usage.costUsd), !usage.exact, usage.capped);
}

const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Token counts, short: `950`, `1.2K`, `41.2M`. */
export const formatTokens = (count: number): string => compact.format(count);

/** All of a sum's tokens: input, output and cache. */
export const totalTokens = tokensOf;

/** How sure a period's total cost is. */
export type TotalsBasis = "exact" | "estimated" | "mixed" | "unpriced" | "none";

/** The total cost of a period: ≈ when any of it is an estimate; `—` when only unpriced tokens. */
export function totalsCost(totals: UsageTotals): { value: string; basis: TotalsBasis } {
  const priced = totals.exactCostUsd + totals.estimatedCostUsd;
  const estimated = totals.estimatedCostUsd > 0;
  let basis: TotalsBasis;
  if (totals.exactCostUsd > 0 && estimated) basis = "mixed";
  else if (estimated) basis = "estimated";
  else if (totals.exactCostUsd > 0) basis = "exact";
  else if (totals.unpricedTokens > 0) basis = "unpriced";
  else basis = "none";
  if (basis === "unpriced") return { value: "—", basis };
  return { value: mark(formatUsd(priced), estimated, totals.capped), basis };
}

/** A learned limit's window (`5h`) as a catalog key and count, for “the last 5 hours”. */
export function usageWindow(window: string): { key: string; count: number } {
  const count = Number(window.slice(0, -1));
  const unit = window.slice(-1);
  let key: string;
  if (unit === "m") key = "usage.window.minutes";
  else if (unit === "h") key = "usage.window.hours";
  else key = "usage.window.days";
  return { key, count };
}

/**
 * A run's cost in one short line (Home rows, the Run view header): `$0.42`, `≈ $0.42`, its
 * tokens when they have no price, and `—` before any usage is reported. `figure` says whether it
 * is a figure (shown left to right in Mono) or a sentence in the page's language (its direction
 * and font, with only the token count isolated left to right).
 */
export function runCostShort(
  usage: RunUsage,
  t: (key: string, values?: Record<string, unknown>) => string,
): { text: string; figure: boolean } {
  switch (costBasis(usage)) {
    case "none":
      return { text: "—", figure: true };
    case "unpriced":
      return {
        text: t("usage.run.unpriced", { tokens: ltr(formatTokens(totalTokens(usage))) }),
        figure: false,
      };
    case "exact":
    case "estimated":
      return { text: formatCost(usage) ?? "—", figure: true };
  }
}

/** A time on the owner's clock (24-hour), with the weekday and date when it is not on `sameDayAs`. */
export function zonedTime(iso: string, intl: string, timeZone: string, sameDayAs?: string): string {
  const day = (value: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone, dateStyle: "short" }).format(new Date(value));
  const otherDay = sameDayAs !== undefined && day(iso) !== day(sameDayAs);
  return new Intl.DateTimeFormat(intl, {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    ...(otherDay ? { weekday: "short", day: "numeric", month: "short" } : {}),
  }).format(new Date(iso));
}

/**
 * An account's latest limit as a caption: when it was reached and, while it has not reset yet,
 * when it resets (with the date when that is another day). A reset already past is left out.
 */
export function limitCaption(
  lastLimit: { at: string; resetAt: string | null },
  asOf: string,
  timeZone: string,
  intl: string,
): { key: string; values: Record<string, string>; ahead: boolean } {
  const time = zonedTime(lastLimit.at, intl, timeZone);
  const ahead = lastLimit.resetAt !== null && Date.parse(lastLimit.resetAt) > Date.parse(asOf);
  if (!ahead || lastLimit.resetAt === null)
    return { key: "usage.limit.at", values: { time }, ahead };
  return {
    key: "usage.limit.until",
    values: { time, reset: zonedTime(lastLimit.resetAt, intl, timeZone, asOf) },
    ahead,
  };
}

/**
 * Home's *Usage today* when a refresh failed but earlier figures are kept: says they are old and
 * the time they are from, on the owner's clock (as S08 does). Null while fresh or before any load.
 */
export function staleNotice(
  state: { failed: boolean; loadedAt: Date | null; timeZone: string | null },
  t: (key: string, values?: Record<string, unknown>) => string,
  intl: string,
): string | null {
  if (!state.failed || state.loadedAt === null || state.timeZone === null) return null;
  return t("home.usageToday.stale", {
    time: zonedTime(state.loadedAt.toISOString(), intl, state.timeZone),
  });
}
