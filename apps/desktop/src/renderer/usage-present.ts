import type { RunUsage, UsageTotals } from "@diwan/contracts";

/**
 * How usage reads on screen (S04, S01, S08; DIW-114): pure, so every surface shows a cost the
 * same way. Dollars and token counts are written the same in both languages and kept left to
 * right (`<bdi dir="ltr">`), like the Figma frames (`$18.40`, `41.2M`). An estimate is marked ≈,
 * a sum stopped at its cap ≥, and a cost nobody knows is never written as $0.00.
 */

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
  `${capped ? "≥ " : estimated ? "≈ " : ""}${value}`;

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
  const basis: TotalsBasis =
    totals.exactCostUsd > 0 && estimated
      ? "mixed"
      : estimated
        ? "estimated"
        : totals.exactCostUsd > 0
          ? "exact"
          : totals.unpricedTokens > 0
            ? "unpriced"
            : "none";
  if (basis === "unpriced") return { value: "—", basis };
  return { value: mark(formatUsd(priced), estimated, totals.capped), basis };
}

/** A learned limit's window (`5h`) as a catalog key and count, for “the last 5 hours”. */
export function usageWindow(window: string): { key: string; count: number } {
  const count = Number(window.slice(0, -1));
  const unit = window.slice(-1);
  const key =
    unit === "m"
      ? "usage.window.minutes"
      : unit === "h"
        ? "usage.window.hours"
        : "usage.window.days";
  return { key, count };
}

/**
 * A run's cost in one short line (Home rows, the Run view header): `$0.42`, `≈ $0.42`, its
 * tokens when they have no price, and `—` before any usage is reported.
 */
export function runCostShort(
  usage: RunUsage,
  t: (key: string, values?: Record<string, unknown>) => string,
): string {
  switch (costBasis(usage)) {
    case "none":
      return "—";
    case "unpriced":
      return t("usage.account.tokens", { tokens: formatTokens(totalTokens(usage)) });
    case "exact":
    case "estimated":
      return formatCost(usage) ?? "—";
  }
}
