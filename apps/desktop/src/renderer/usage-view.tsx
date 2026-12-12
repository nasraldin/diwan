import type {
  ProviderAccountState,
  Run,
  Runner,
  UsageAccount,
  UsageSummary,
} from "@diwan/contracts";
import {
  Avatar,
  BarChart,
  CapsuleButton,
  DonutChart,
  EmptyState,
  Icon,
  InlineAlert,
  KpiTile,
  Progress,
  type Status,
  StatusBadge,
} from "@diwan/ui";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { displayText } from "./agent-text.js";
import { api, useServerEvents } from "./api.js";
import { useT } from "./i18n.js";
import { agentOf, agentOfProvider } from "./present.js";
import { navigate } from "./route.js";
import { useRegisterShellChrome } from "./shell/shell-chrome.js";
import {
  formatTokens,
  formatUsd,
  limitCaption,
  ltr,
  totalTokens,
  totalsCost,
  usageWindow,
  zonedTime,
} from "./usage-present.js";

/** A failed load is tried again on its own after this long (S08 Couldn't load). */
const RETRY_MS = 30_000;
/** Run changes come in bursts; the summary is fetched again once they settle. */
const REFRESH_MS = 1_000;
/** setTimeout's largest delay (about 24.8 days). */
const MAX_DELAY_MS = 2_147_483_647;

/** Each account state's Status Badge (docs/04 §3.4); the badge names come from the library. */
const ACCOUNT_BADGE: Record<ProviderAccountState, { status: Status; key: string }> = {
  active: { status: "Active", key: "usage.account.state.active" },
  cooling: { status: "Cooling", key: "glossary.cooling" },
  exhausted: { status: "Exhausted", key: "usage.account.state.exhausted" },
  disabled: { status: "Disabled", key: "usage.account.state.disabled" },
  error: { status: "Failed", key: "usage.account.state.error" },
};

/** Parts of one caption line, with the library's `·` between them. */
function Parts({ parts }: Readonly<{ parts: readonly string[] }>): React.JSX.Element {
  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={part}>
          {index > 0 && <span aria-hidden="true"> · </span>}
          {part}
        </Fragment>
      ))}
    </>
  );
}

/**
 * The summary, kept fresh: loaded on open, again when a run changes (usage arrives with run
 * events), when the owner changes their time zone, at midnight, and every 30 seconds after a
 * failure. Shared by the Usage view and Home’s *Usage today* rail.
 */
export function useUsage(): {
  summary: UsageSummary | null;
  failed: boolean;
  loadedAt: Date | null;
  reload: () => void;
} {
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => {
    setTick((value) => value + 1);
  }, []);
  useEffect(() => {
    let live = true;
    api.getUsage().then(
      (next) => {
        if (!live) return;
        setSummary(next);
        setFailed(false);
        setLoadedAt(new Date());
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [tick]);
  useEffect(() => {
    if (!failed) return;
    const timer = setTimeout(reload, RETRY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [failed, tick, reload]);
  const periodEnd = summary?.to;
  // Armed again after every load, so a server clock a little behind this Mac's (a reload just
  // after midnight that still answers yesterday) tries again instead of stalling.
  useEffect(() => {
    if (periodEnd === undefined) return;
    const untilEnd = Date.parse(periodEnd) - Date.now();
    // Past the end already (this Mac's clock ahead of the server's): ask again every 30 seconds
    // until the server's day rolls over, not every second.
    const wait = Math.min(MAX_DELAY_MS, untilEnd < 0 ? RETRY_MS : untilEnd + 1_000);
    const timer = setTimeout(reload, wait);
    return () => {
      clearTimeout(timer);
    };
  }, [periodEnd, loadedAt, reload]);
  const refresh = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      clearTimeout(refresh.current);
    },
    [],
  );
  // At most one fetch a second while runs change: a busy agent streams events faster than that,
  // so waiting for a quiet second (a debounce) would never refresh while usage is growing.
  useServerEvents((event) => {
    const affectsUsage = event.type === "run.updated" || event.type === "owner.updated";
    if (!affectsUsage || refresh.current !== undefined) return;
    refresh.current = setTimeout(() => {
      refresh.current = undefined;
      reload();
    }, REFRESH_MS);
  });
  return { summary, failed, loadedAt, reload };
}

/**
 * S08 Usage for today, by account (DIW-114): today's total cost and tokens in the owner's time
 * zone, the runs that cost the most, and every provider account with what it used, how sure that
 * is (exact, ≈ estimate, no price), what is left of a subscription (always ≈) and its latest
 * limit. The period filter, scope, charts, budgets and the other KPIs are DIW-507.
 */
export function UsageView({
  runners,
  activeRuns,
  appLevel = false,
}: Readonly<{
  runners: Runner[];
  activeRuns: Run[];
  appLevel?: boolean;
}>): React.JSX.Element {
  const { t, intl } = useT();
  const { summary, failed, loadedAt, reload } = useUsage();
  const [period, setPeriod] = useState<"today" | "7d" | "30d">("today");
  const shellChrome = useMemo(
    () => ({
      trail: [
        { id: "usage", content: t("nav.usage") },
        { id: "today", content: t("usage.today") },
      ],
      current: appLevel ? ("app-usage" as const) : ("usage" as const),
      appLevel,
      runners,
      runs: activeRuns,
    }),
    [t, runners, activeRuns, appLevel],
  );
  useRegisterShellChrome(shellChrome);
  const problem = failed && (
    <InlineAlert
      tone="Error"
      title={t("usage.error.title")}
      body={
        loadedAt === null || summary === null
          ? t("usage.error.retrying", { seconds: RETRY_MS / 1000 })
          : t("usage.error.stale", {
              seconds: RETRY_MS / 1000,
              time: zonedTime(loadedAt.toISOString(), intl, summary.timeZone),
            })
      }
      primary={{ label: t("controlPlane.action.retry"), onClick: reload }}
    />
  );
  return (
    <div className="dw-usage">
      <div className="dw-usage__head">
        <h1 className="dw-usage__title">{t("nav.usage")}</h1>
        <CapsuleButton
          variant="Plain"
          icon="Activity"
          onClick={() => {
            navigate({
              page: "workflow",
              screen: appLevel ? "app-level-usage" : "usage",
              section: "activity",
            });
          }}
        >
          {t("systemFrames.activity")}
        </CapsuleButton>
        {summary !== null && (
          <span className="dw-usage__period">
            {t("usage.period", {
              date: new Intl.DateTimeFormat(intl, {
                weekday: "long",
                day: "numeric",
                month: "long",
                timeZone: summary.timeZone,
              }).format(new Date(summary.from)),
              timeZone: summary.timeZone,
            })}
          </span>
        )}
      </div>
      <fieldset className="dw-usage__periods">
        <legend className="dw-visually-hidden">{t("usage.periodGroup")}</legend>
        <CapsuleButton
          variant={period === "today" ? "Prominent" : "Glass"}
          size="MD"
          aria-pressed={period === "today"}
          onClick={() => {
            setPeriod("today");
          }}
        >
          {t("usage.today")}
        </CapsuleButton>
        <CapsuleButton
          variant={period === "7d" ? "Prominent" : "Glass"}
          size="MD"
          aria-pressed={period === "7d"}
          onClick={() => {
            setPeriod("7d");
          }}
        >
          7d
        </CapsuleButton>
        <CapsuleButton
          variant={period === "30d" ? "Prominent" : "Glass"}
          size="MD"
          aria-pressed={period === "30d"}
          onClick={() => {
            setPeriod("30d");
          }}
        >
          30d
        </CapsuleButton>
      </fieldset>
      {period !== "today" && (
        <InlineAlert
          tone="Info"
          title={t("usage.multiDayUnavailableTitle")}
          body={t("usage.multiDayUnavailableBody")}
        />
      )}
      {problem}
      {summary === null && !failed && <UsageLoading />}
      {summary !== null && period === "today" && <UsageBody summary={summary} runners={runners} />}
    </div>
  );
}

function UsageLoading(): React.JSX.Element {
  const { t } = useT();
  return (
    <div className="dw-usage__loading" aria-busy="true">
      <span className="dw-visually-hidden">{t("usage.loading")}</span>
      <div className="dw-usage__kpis">
        <div className="dw-skeleton dw-usage__skeleton-kpi" />
        <div className="dw-skeleton dw-usage__skeleton-kpi" />
      </div>
      <div className="dw-usage__lower">
        <div className="dw-list">
          <div className="dw-skeleton" />
          <div className="dw-skeleton" />
        </div>
        <div className="dw-list">
          <div className="dw-skeleton" />
          <div className="dw-skeleton" />
        </div>
      </div>
    </div>
  );
}

function UsageBody({
  summary,
  runners,
}: Readonly<{
  summary: UsageSummary;
  runners: Runner[];
}>): React.JSX.Element {
  const { t } = useT();
  const { totals } = summary;
  const cost = totalsCost(totals);
  let costCaption: string;
  if (cost.basis === "mixed") {
    costCaption = t("usage.cost.mixed", {
      exact: ltr(formatUsd(totals.exactCostUsd)),
      estimated: ltr(`≈ ${formatUsd(totals.estimatedCostUsd)}`),
    });
  } else if (cost.basis === "unpriced") {
    costCaption = t("usage.cost.unpriced", { tokens: ltr(formatTokens(totals.unpricedTokens)) });
  } else {
    costCaption = t(`usage.cost.${cost.basis}`);
  }
  const unpricedToo =
    cost.basis !== "unpriced" && totals.unpricedTokens > 0
      ? t("usage.cost.unpriced", { tokens: ltr(formatTokens(totals.unpricedTokens)) })
      : null;
  const tokens = totalTokens(totals);
  const runBars = summary.runs.slice(0, 8).map((run) => {
    const usdVal = run.usage.exactCostUsd + run.usage.estimatedCostUsd;
    return {
      id: run.runId,
      label: run.taskKey,
      segments: [
        { series: 1 as const, value: run.usage.estimatedCostUsd },
        { series: 2 as const, value: run.usage.exactCostUsd },
      ],
      displayValue: formatUsd(usdVal),
    };
  });
  const donutSegments = [
    ...(totals.estimatedCostUsd > 0
      ? [
          {
            key: "subscriptions",
            series: 1 as const,
            value: totals.estimatedCostUsd,
            label: t("usage.billing.subscriptions"),
          },
        ]
      : []),
    ...(totals.exactCostUsd > 0
      ? [
          {
            key: "api",
            series: 2 as const,
            value: totals.exactCostUsd,
            label: t("usage.billing.api"),
          },
        ]
      : []),
  ];
  return (
    <>
      <div className="dw-usage__kpis">
        <KpiTile
          label={t("usage.kpi.cost")}
          value={cost.value}
          caption={
            totals.capped ? (
              t("usage.cost.capped")
            ) : (
              <Parts parts={unpricedToo === null ? [costCaption] : [costCaption, unpricedToo]} />
            )
          }
          captionTone={totals.capped ? "Warning" : "Secondary"}
        />
        <KpiTile
          label={t("usage.kpi.tokens")}
          value={`${totals.capped ? "≥ " : ""}${formatTokens(tokens)}`}
          caption={t("run.tokens.split", {
            input: ltr(formatTokens(totals.inputTokens)),
            output: ltr(formatTokens(totals.outputTokens)),
            cache: ltr(formatTokens(totals.cacheTokens)),
          })}
        />
        <KpiTile
          label={t("usage.kpi.runs")}
          value={String(summary.runCount)}
          caption={t("usage.runs.activeAccounts", { count: summary.accounts.length })}
        />
      </div>
      <div className="dw-usage__charts">
        <BarChart
          title={t("usage.chart.byRun")}
          value={cost.value}
          state={runBars.length === 0 ? "empty" : "ready"}
          emptyTitle={t("usage.empty.title")}
          emptyBody={t("usage.empty.body")}
          data={runBars}
          series={[
            { key: "sub", label: t("usage.billing.subscriptions"), colorToken: 1 },
            { key: "api", label: t("usage.billing.api"), colorToken: 2 },
          ]}
        />
        <DonutChart
          title={t("usage.chart.mix")}
          value={cost.value}
          state={donutSegments.length === 0 ? "empty" : "ready"}
          emptyTitle={t("usage.empty.title")}
          emptyBody={t("usage.empty.body")}
          centerValue={cost.value}
          segments={donutSegments}
          series={donutSegments.map((s) => ({
            key: s.key,
            label: s.label,
            colorToken: s.series,
          }))}
        />
      </div>
      <div
        className="dw-usage__lower"
        data-accounts={summary.accounts.length > 0 ? "true" : "false"}
      >
        <UsageRuns summary={summary} />
        {summary.accounts.length > 0 && (
          <section className="dw-usage__accounts" aria-labelledby="usage-accounts">
            <h2 id="usage-accounts" className="dw-section__title">
              {t("usage.accounts")}
            </h2>
            {summary.accounts.map((each) => (
              <AccountCard
                key={each.account.id}
                usage={each}
                runners={runners}
                asOf={summary.asOf}
                timeZone={summary.timeZone}
              />
            ))}
          </section>
        )}
      </div>
    </>
  );
}

function UsageRuns({ summary }: Readonly<{ summary: UsageSummary }>): React.JSX.Element {
  const { t } = useT();
  return (
    <section className="dw-usage-card" aria-labelledby="usage-runs">
      <h2 id="usage-runs" className="dw-section__title dw-usage-card__title">
        {t("usage.runs.title")}
      </h2>
      {summary.runs.length === 0 ? (
        <EmptyState icon="Usage" title={t("usage.empty.title")} body={t("usage.empty.body")} />
      ) : (
        <table className="dw-usage-table">
          <thead>
            <tr>
              <th scope="col">{t("usage.runs.run")}</th>
              <th scope="col">{t("run.detail.agent")}</th>
              <th scope="col" className="dw-usage-table__number">
                {t("usage.kpi.tokens")}
              </th>
              <th scope="col" className="dw-usage-table__number">
                {t("usage.runs.cost")}
              </th>
            </tr>
          </thead>
          <tbody>
            {summary.runs.map((run) => {
              const agent = agentOf(run.adapter);
              const cost = totalsCost(run.usage);
              return (
                <tr key={run.runId}>
                  <td>
                    <button
                      type="button"
                      className="dw-usage-table__open"
                      onClick={() => {
                        navigate({ page: "run", runId: run.runId });
                      }}
                    >
                      <bdi className="dw-mono dw-usage-table__key" dir="ltr">
                        {run.taskKey}
                      </bdi>
                      <bdi className="dw-usage-table__title">{displayText(run.title)}</bdi>
                    </button>
                  </td>
                  <td>
                    <span className="dw-usage-table__agent">
                      <Avatar provider={agent.provider} size="SM" />
                      {agent.name}
                    </span>
                  </td>
                  <td className="dw-usage-table__number">
                    <bdi className="dw-mono" dir="ltr">
                      {formatTokens(totalTokens(run.usage))}
                    </bdi>
                  </td>
                  <td className="dw-usage-table__number">
                    {cost.basis === "unpriced" ? (
                      <span className="dw-usage-table__muted">{t("usage.account.unpriced")}</span>
                    ) : (
                      <bdi className="dw-mono" dir="ltr">
                        {cost.value}
                      </bdi>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {summary.runCount > summary.runs.length && (
        <p className="dw-usage-card__note">
          {t("usage.runs.more", { shown: summary.runs.length, total: summary.runCount })}
        </p>
      )}
    </section>
  );
}

function accountDisplayName(
  account: UsageAccount["account"],
  runners: readonly Runner[],
  t: ReturnType<typeof useT>["t"],
): string {
  const agent = agentOfProvider(account.provider).name;
  const machine = runners.find((runner) => runner.id === account.runnerId)?.name;
  if (account.kind !== "localCli") return account.label;
  if (machine === undefined) return agent;
  return t("usage.account.name", { agent, machine });
}

function accountUsedParts(usage: UsageAccount, t: ReturnType<typeof useT>["t"]): string[] {
  const cost = totalsCost(usage.usage);
  const tokens = totalTokens(usage.usage);
  const tokenText = t("usage.account.tokens", { tokens: ltr(formatTokens(tokens)) });
  const spent = t("usage.account.spent", { cost: ltr(cost.value) });
  if (tokens === 0) return [t("usage.cost.none")];
  if (cost.basis === "unpriced") return [tokenText, t("usage.account.unpriced")];
  if (cost.basis === "none") return [spent, tokenText];
  if (cost.basis === "mixed") {
    return [
      spent,
      tokenText,
      t("usage.cost.mixed", {
        exact: ltr(formatUsd(usage.usage.exactCostUsd)),
        estimated: ltr(`≈ ${formatUsd(usage.usage.estimatedCostUsd)}`),
      }),
    ];
  }
  return [
    spent,
    tokenText,
    t(cost.basis === "exact" ? "usage.account.exact" : "usage.account.estimated"),
  ];
}

function accountLeftParts(usage: UsageAccount, t: ReturnType<typeof useT>["t"]): string[] | null {
  // A subscription's remaining is learned, so it is always an estimate (≈), even unknown.
  if (usage.billing !== "subscription") return null;
  const { remaining } = usage;
  if (remaining === null) {
    return [
      t("usage.remaining.unknown"),
      t("usage.remaining.limits", { count: usage.limitEvents }),
    ];
  }
  const { key, count } = usageWindow(remaining.window);
  return [
    t("usage.remaining.left", {
      percent: ltr(`≈ ${String(Math.round(remaining.fractionLeft * 100))}%`),
      window: t(key, { count }),
    }),
    t("usage.remaining.learned", { count: usage.limitEvents }),
  ];
}

/**
 * One provider account today (S08 Accounts, and the Account Meters of S01's *Usage today*): state,
 * what it used, what is left, its limit. A cooling account's limit line carries a clock.
 */
export function AccountCard({
  usage,
  runners,
  asOf,
  timeZone,
}: Readonly<{
  usage: UsageAccount;
  runners: Runner[];
  asOf: string;
  timeZone: string;
}>): React.JSX.Element {
  const { t, intl } = useT();
  const { account, remaining, lastLimit } = usage;
  const name = accountDisplayName(account, runners, t);
  const badge = ACCOUNT_BADGE[account.state];
  const used = accountUsedParts(usage, t);
  const left = accountLeftParts(usage, t);
  const limit = lastLimit === null ? null : limitCaption(lastLimit, asOf, timeZone, intl);
  const tight =
    account.state === "cooling" ||
    account.state === "exhausted" ||
    (remaining !== null && remaining.fractionLeft < 0.2);
  return (
    <article className="dw-account" aria-label={name}>
      <div className="dw-account__top">
        <bdi className="dw-account__name">{name}</bdi>
        <StatusBadge status={badge.status} label={t(badge.key)} />
      </div>
      {remaining !== null && (
        <Progress value={1 - remaining.fractionLeft} tone={tight ? "Warning" : "Running"} />
      )}
      <p className="dw-account__caption">
        <Parts parts={used} />
      </p>
      {left !== null && (
        <p className="dw-account__caption">
          <Parts parts={left} />
        </p>
      )}
      {limit !== null && (
        <p className="dw-account__caption" data-tone={limit.ahead ? "warning" : undefined}>
          {account.state === "cooling" && (
            <Icon name="Clock" size={14} className="dw-account__clock" />
          )}
          {t(limit.key, limit.values)}
        </p>
      )}
    </article>
  );
}
