import {
  BarChart,
  BudgetMeter,
  CapsuleButton,
  type ChartState,
  DonutChart,
  InlineAlert,
  KpiTile,
  Progress,
  SettingsGroup,
  SettingsRow,
  SideSheetShell,
  Skeleton,
  Tabs,
  Tag,
  TextField,
} from "@diwan/ui";
import { type ComponentProps, useState } from "react";

import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import { InstallationTable } from "../system.js";
import { PreviewHeading } from "./lifecycle.js";
import { UsageActivity } from "./usage-activity.js";

const chartStates = [
  "ready",
  "zero",
  "empty",
  "loading",
  "error",
  "unavailable",
] satisfies readonly ChartState[];
const usageTabs = ["overview", "breakdown", "budget", "activity"] as const;
type UsageTab = (typeof usageTabs)[number];
const periods = ["today", "week", "recent", "month", "previous", "custom"] as const;
type Period = (typeof periods)[number];

const baseCharges = [
  { subscriptions: 0.9, api: 0.3 },
  { subscriptions: 2.0, api: 0.8 },
  { subscriptions: 1.2, api: 0.4 },
  { subscriptions: 3.6, api: 0.6 },
  { subscriptions: 2.7, api: 0.3 },
  { subscriptions: 3.0, api: 0.4 },
  { subscriptions: 1.8, api: 0.4 },
] as const;
const spendRows = [
  { id: "AJR-142", title: "workPreview.cancel", runs: 4, providers: "Claude · Codex", cost: 1.84 },
  {
    id: "AJR-139",
    title: "workPreview.pagination",
    runs: 3,
    providers: "Claude · Codex",
    cost: 0.96,
  },
  { id: "AJR-133", title: "workPreview.rateLimiter", runs: 2, providers: "Codex", cost: 0.74 },
  {
    id: "AJR-144",
    title: "workPreview.checkout",
    runs: 2,
    providers: "Gemini · Codex",
    cost: 0.58,
  },
  {
    id: "AJR-147",
    title: "lifecycle.discussion.subject",
    runs: 1,
    providers: "Claude",
    cost: 0.42,
  },
] as const;
const accountRows = [
  { name: "Claude Max", id: "claude", progress: 0.42, paused: false },
  { name: "Codex · ChatGPT Pro", id: "codex", progress: 0.72, paused: true },
  { name: "Gemini API", id: "gemini", progress: 0.21, paused: false },
] as const;
const activityStats = [
  ["agent", "Builder · 62%"],
  ["model", "Opus · 48%"],
  ["effort", "High · 40%"],
  ["succeeded", "212"],
  ["failed", "18"],
  ["cancelled", "9"],
  ["handedOff", "14"],
  ["waited", "3 h 20 m"],
] as const;

function date(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

function money(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

const sampleProjectSpend = { ajrly: 14.1, auvra: 4.3 } as const;
const sampleTotalSpend = 18.4;
type UsageProject = keyof typeof sampleProjectSpend;
type UsageScope = UsageProject | "all";

function projectCost(total: number, project: UsageProject, scope: UsageScope): number {
  if (scope === "all") return (total * sampleProjectSpend[project]) / sampleTotalSpend;
  return project === scope ? total : 0;
}

function UsageMetrics({
  rows,
  loading,
  empty,
}: Readonly<{
  rows: readonly { title: string; value: string; caption: string }[];
  loading: boolean;
  empty: boolean;
}>): React.JSX.Element {
  if (loading) {
    return (
      <div className="dw-usage-overview-metrics">
        {rows.map(({ title }) => (
          <Skeleton key={title} shape="card" />
        ))}
      </div>
    );
  }
  return (
    <div className="dw-usage-overview-metrics">
      {rows.map(({ title, value, caption }) => {
        const details = empty ? {} : { caption };
        return <KpiTile key={title} label={title} value={value} {...details} />;
      })}
    </div>
  );
}

function UsageAccounts({ loading }: Readonly<{ loading: boolean }>): React.JSX.Element {
  const { t } = useT();
  return (
    <aside className="dw-review-fields">
      <h2 className="dw-type-title-s dw-task-title">{t("usageFrames.accounts")}</h2>
      {accountRows.map(({ name, id, progress, paused }) => (
        <section key={id} className="dw-review-card dw-review-fields dw-usage-account">
          {loading ? (
            <Skeleton shape="row" />
          ) : (
            <>
              <div className="dw-review-actions dw-preview-split">
                <strong>
                  <bdi dir="ltr">{name}</bdi>
                </strong>
                <Tag tone={paused ? "warning" : "success"}>
                  {t(paused ? "homeFrames.cooldown" : "installation.active")}
                </Tag>
              </div>
              <Progress value={progress} tone={paused ? "Warning" : "Running"} />
              <p className="dw-type-caption dw-text-secondary">{t(`usageScenes.account.${id}`)}</p>
            </>
          )}
        </section>
      ))}
    </aside>
  );
}

interface UsageDates {
  start: string;
  end: string;
}

function UsagePeriodPicker({
  period,
  setPeriod,
  dates,
  setDates,
  dateRange,
}: Readonly<{
  period: Period;
  setPeriod: (period: Period) => void;
  dates: UsageDates;
  setDates: (dates: UsageDates) => void;
  dateRange: string;
}>): React.JSX.Element {
  const { t } = useT();
  const [pickDates, setPickDates] = useState(false);
  const label = (id: string) => t(`usageScenes.${id}`);
  return (
    <div className="dw-review-fields">
      <CapsuleButton
        icon="Clock"
        variant="Glass"
        aria-expanded={pickDates}
        onClick={() => {
          setPickDates(!pickDates);
        }}
      >
        {dateRange}
      </CapsuleButton>
      {pickDates && (
        <div className="dw-review-actions">
          <TextField
            type="date"
            label={label("from")}
            value={dates.start}
            max={dates.end}
            onChange={(event) => {
              const start = event.currentTarget.value;
              if (start && start <= dates.end) setDates({ ...dates, start });
            }}
          />
          <TextField
            type="date"
            label={label("to")}
            value={dates.end}
            min={dates.start}
            onChange={(event) => {
              const end = event.currentTarget.value;
              if (end && end >= dates.start) setDates({ ...dates, end });
            }}
          />
          <CapsuleButton
            disabled={dates.start > dates.end}
            onClick={() => {
              setPeriod("custom");
              setPickDates(false);
            }}
          >
            {t("common.save")}
          </CapsuleButton>
        </div>
      )}
      <Tabs
        idPrefix="usage-window"
        label={t("usage.periodGroup")}
        items={periods.map((id) => ({
          id,
          label: id === "today" ? t("management.usage.period1") : label(`period.${id}`),
        }))}
        selected={period}
        onSelect={(id) => {
          setPeriod(id);
          setPickDates(id === "custom");
        }}
      />
    </div>
  );
}

function UsageHistory({
  display,
  frame,
  data,
  subscriptions,
  api,
}: Readonly<{
  display: "daily" | "cumulative" | "table";
  frame: Pick<
    ComponentProps<typeof BarChart>,
    | "state"
    | "emptyTitle"
    | "emptyBody"
    | "errorTitle"
    | "errorMessage"
    | "unavailableMessage"
    | "retryLabel"
    | "onRetry"
  >;
  data: ComponentProps<typeof BarChart>["data"];
  subscriptions: number;
  api: number;
}>): React.JSX.Element {
  const { t } = useT();
  const label = (id: string) => t(`usageScenes.${id}`);
  const historyTitle = display === "daily" ? label("perDay") : t("management.usage.cumulative");
  const showTotal = frame.state === "ready" || frame.state === "unavailable";
  const historyValue = showTotal ? { value: money(subscriptions + api) } : {};
  return display === "table" && frame.state === "ready" ? (
    <InstallationTable
      label={label("perDay")}
      columns={[t("usageFrames.date"), t("usage.kpi.cost")]}
      rows={data.map(({ label, displayValue }) => ({
        id: label,
        cells: [
          label,
          <bdi key="cost" dir="ltr">
            {displayValue}
          </bdi>,
        ],
      }))}
    />
  ) : (
    <BarChart
      {...frame}
      title={historyTitle}
      {...historyValue}
      data={data}
      series={[
        {
          key: "subscriptions",
          label: `${t("usage.billing.subscriptions")} · ${money(subscriptions)}`,
          colorToken: 1,
        },
        {
          key: "api",
          label: `${t("usage.billing.api")} · ${money(api)}`,
          colorToken: 2,
        },
      ]}
    />
  );
}

export function UsagePreview({
  initialTab,
}: Readonly<{ initialTab?: string | undefined }> = {}): React.JSX.Element {
  const { t, intl } = useT();
  const [tab, setTab] = useState<UsageTab>(usageTabs.find((id) => id === initialTab) ?? "overview");
  const [period, setPeriod] = useState<Period>("week");
  const [project, setProject] = useState<UsageScope>("all");
  const [state, setState] = useState<ChartState>("ready");
  const [display, setDisplay] = useState<"daily" | "cumulative" | "table">("daily");
  const [limit, setLimit] = useState(25);
  const [edit, setEdit] = useState(false);
  const [dates, setDates] = useState({ start: "2026-09-01", end: "2026-09-07" });
  const label = (id: string) => t(`usageScenes.${id}`);
  const empty = state === "zero" || state === "empty";
  const loading = state === "loading";
  const range = {
    today: ["2026-10-30", "2026-10-30", 1],
    week: ["2026-10-24", "2026-10-30", 7],
    recent: ["2026-10-01", "2026-10-30", 30],
    month: ["2026-10-01", "2026-10-30", 30],
    previous: ["2026-09-01", "2026-09-30", 30],
    custom: [dates.start, dates.end, 7],
  } as const satisfies Record<Period, readonly [string, string, number]>;
  const [first, last, numberOfDays] = range[period];
  const formatter = new Intl.DateTimeFormat(intl, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  const tick = new Intl.DateTimeFormat(intl, { month: "short", day: "numeric", timeZone: "UTC" });
  const dateRange =
    first === last ? formatter.format(date(first)) : formatter.formatRange(date(first), date(last));
  const shownRange =
    empty && period === "week"
      ? formatter.formatRange(date(dates.start), date(dates.end))
      : dateRange;
  const share = project === "all" ? 1 : sampleProjectSpend[project] / sampleTotalSpend;
  const initial = first === "2026-10-30" ? baseCharges.length - 1 : 0;
  const samples = Array.from({ length: numberOfDays }, (_, index) => {
    const day = baseCharges[(index + initial) % baseCharges.length] ?? baseCharges[0];
    const at = date(first);
    at.setUTCDate(at.getUTCDate() + index);
    return {
      label: tick.format(at),
      subscriptions: empty ? 0 : day.subscriptions * share,
      api: empty ? 0 : day.api * share,
    };
  });
  const subscriptions = samples.reduce((sum, day) => sum + day.subscriptions, 0);
  const api = samples.reduce((sum, day) => sum + day.api, 0);
  const total = subscriptions + api;
  const tasks = empty ? 0 : Math.max(1, Math.round(numberOfDays * (9 / 7) * share));
  const data = samples.map((day, index) => {
    const observed = display === "cumulative" ? samples.slice(0, index + 1) : [day];
    const sumSubscriptions = observed.reduce((sum, each) => sum + each.subscriptions, 0);
    const sumApi = observed.reduce((sum, each) => sum + each.api, 0);
    return {
      label: day.label,
      segments: [
        { series: 1 as const, value: sumSubscriptions },
        { series: 2 as const, value: sumApi },
      ],
      displayValue: money(sumSubscriptions + sumApi),
    };
  });
  const frame = {
    state: empty ? ("empty" as const) : state,
    emptyTitle: label("noPeriod"),
    emptyBody: t("usage.empty.body"),
    errorTitle: label("costUnavailable"),
    errorMessage: label("costReturns"),
    unavailableMessage: t("usage.multiDayUnavailableBody"),
    retryLabel: t("management.retry"),
    onRetry: () => {
      setState("ready");
    },
  };
  const showBudget = tab === "budget";
  const ajrlySpend = showBudget ? 25 : 6.2;
  const canEditBudget = showBudget && project !== "auvra";
  const reached = canEditBudget && limit <= ajrlySpend;
  const budgets = (
    <section className="dw-review-fields">
      <h2 className="dw-type-title-s dw-task-title">{label("budgets")}</h2>
      {[
        { name: "Ajrly", used: ajrlySpend, max: limit, policy: "budget.exceed → Ask" },
        { name: "Auvra", used: 1.1, max: 10, policy: "budget.exceed → Notify" },
      ]
        .filter(({ name }) => project === "all" || name.toLowerCase() === project)
        .map(({ name, used, max, policy }) => (
          <BudgetMeter
            key={name}
            title={t("usageScenes.projectBudget", { name: `\u2066${name}\u2069` })}
            policyLabel={policy}
            consumedAndLimit={`${money(used)} / ${money(max)}`}
            percent={max === 0 ? 0 : used / max}
            remainingLabel={label("remaining")}
            remainingValue={money(Math.max(0, max - used))}
          />
        ))}
      {canEditBudget && !reached && (
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            setEdit(true);
          }}
        >
          {t("management.usage.editBudget")}
        </CapsuleButton>
      )}
    </section>
  );
  const metricRows = [
    { title: t("usage.kpi.cost"), value: money(total), caption: label("costTrend") },
    {
      title: t("usage.kpi.tokens"),
      value: empty ? "0" : `${(((41.2 * numberOfDays) / 7) * share).toFixed(1)}M`,
      caption: label("tokensTrend"),
    },
    { title: label("done"), value: String(tasks), caption: label("tasksTrend") },
    {
      title: label("perTask"),
      value: tasks === 0 ? "—" : money(total / tasks),
      caption: label("perTaskTrend"),
    },
    {
      title: label("handoffs"),
      value: empty ? "0" : String(Math.max(1, Math.round(((numberOfDays * 3) / 7) * share))),
      caption: label("handoffTrend"),
    },
  ];

  return (
    <div className="dw-review-section dw-usage-preview">
      <PreviewHeading title={t("nav.usage")}>
        <label className="dw-select-field">
          <span>{t("usageFrames.scope")}</span>
          <select
            value={project}
            onChange={(event) => {
              const scope = event.currentTarget.value;
              if (scope === "all" || scope === "ajrly" || scope === "auvra") setProject(scope);
            }}
          >
            <option value="all">{t("usageFrames.workspace")}</option>
            <option value="ajrly">Ajrly</option>
            <option value="auvra">Auvra</option>
          </select>
        </label>
      </PreviewHeading>
      <UsagePeriodPicker
        period={period}
        setPeriod={setPeriod}
        dates={dates}
        setDates={setDates}
        dateRange={shownRange}
      />
      <Tabs
        items={usageTabs.map((id) => ({ id, label: t(`management.usage.${id}`) }))}
        selected={tab}
        onSelect={(next) => {
          setTab(next);
          if (next === "budget") setPeriod("today");
        }}
        idPrefix="usage-preview"
        label={t("nav.usage")}
      />
      <div
        className="dw-review-section"
        role="tabpanel"
        id={`usage-preview-panel-${tab}`}
        aria-labelledby={`usage-preview-tab-${tab}`}
      >
        {tab === "overview" && (
          <>
            {state === "error" && (
              <InlineAlert
                tone="Error"
                title={t("usage.error.title")}
                body={label("stale")}
                primary={{ label: t("management.retry"), onClick: frame.onRetry }}
              />
            )}
            <UsageMetrics rows={metricRows} loading={loading} empty={empty} />
            <div className="dw-usage-overview-columns">
              <div className="dw-review-fields">
                <UsageHistory
                  display={display}
                  frame={frame}
                  data={data}
                  subscriptions={subscriptions}
                  api={api}
                />
                {loading && (
                  <p className="dw-type-caption">
                    <output>{label("loadingUsage")}</output>
                  </p>
                )}
                <div className="dw-review-actions">
                  {(["daily", "cumulative", "table"] as const).map((id) => (
                    <CapsuleButton
                      key={id}
                      variant="Plain"
                      aria-pressed={display === id}
                      onClick={() => {
                        setDisplay(id);
                      }}
                    >
                      {t(`management.usage.${id}`)}
                    </CapsuleButton>
                  ))}
                </div>
              </div>
              <UsageAccounts loading={loading} />
            </div>
          </>
        )}
        {tab === "breakdown" && (
          <>
            <div className="dw-usage-overview-columns">
              <DonutChart
                {...frame}
                title={label("costByProject")}
                value={money(total)}
                segments={[
                  {
                    key: "ajrly",
                    series: 1,
                    value: projectCost(total, "ajrly", project),
                    label: "Ajrly",
                  },
                  {
                    key: "auvra",
                    series: 2,
                    value: projectCost(total, "auvra", project),
                    label: "Auvra",
                  },
                ]}
                series={[
                  { key: "ajrly", label: "Ajrly", colorToken: 1 },
                  { key: "auvra", label: "Auvra", colorToken: 2 },
                ]}
              />
              {budgets}
            </div>
            <h2 className="dw-type-title-s dw-task-title">{label("topTasks")}</h2>
            <InstallationTable
              label={label("topTasks")}
              columns={[
                t("usage.chart.byRun"),
                t("usage.kpi.runs"),
                t("management.provider"),
                t("usage.kpi.cost"),
              ]}
              rows={(empty ? [] : spendRows).map(({ id, title, runs, providers, cost }) => ({
                id,
                cells: [
                  <button
                    key="task"
                    type="button"
                    className="dw-member-name"
                    onClick={() => {
                      navigateWithinWorkflow("task");
                    }}
                  >
                    <bdi>{id}</bdi> {t(title)}
                  </button>,
                  String(runs),
                  <bdi key="providers" dir="ltr">
                    {providers}
                  </bdi>,
                  <bdi key="cost" dir="ltr">
                    {money(cost)}
                  </bdi>,
                ],
              }))}
            />
          </>
        )}
        {showBudget && (
          <>
            {reached && (
              <InlineAlert
                tone="Warning"
                title={t("usageScenes.budgetReached", { name: "\u2066Ajrly\u2069" })}
                body={label("budgetLead")}
                primary={{
                  label: label("raiseBudget"),
                  onClick: () => {
                    setEdit(true);
                  },
                }}
              />
            )}
            <div className="dw-usage-overview-columns">
              {budgets}
              <UsageAccounts loading={false} />
            </div>
          </>
        )}
        {tab === "activity" && (
          <>
            <div className="dw-usage-overview-metrics">
              {[
                ["allTime", "48.2M", "0"],
                ["busiest", tick.format(date("2026-10-14")), "—"],
                ["longest", "2 h 14 m", "—"],
                ["runs", "253", "0"],
                ["streak", label("streakValue"), "0"],
              ].map(([id, value, unavailable]) => (
                <KpiTile
                  key={id}
                  label={id === "runs" ? t("usage.kpi.runs") : label(id ?? "allTime")}
                  value={(empty ? unavailable : value) ?? "—"}
                />
              ))}
            </div>
            <div className="dw-usage-overview-columns">
              <UsageActivity
                frame={{
                  ...frame,
                  emptyTitle: label("noActivity"),
                  emptyBody: label("noActivityLead"),
                  errorTitle: label("activityError"),
                  errorMessage: label("activityErrorLead"),
                }}
              />
              <aside className="dw-review-fields">
                <h2 className="dw-type-title-s dw-task-title">{label("workPattern")}</h2>
                <SettingsGroup>
                  {activityStats.map(([id, value]) => (
                    <SettingsRow
                      key={id}
                      label={label(`stat.${id}`)}
                      control={<bdi dir="ltr">{state === "ready" ? value : "—"}</bdi>}
                    />
                  ))}
                </SettingsGroup>
              </aside>
            </div>
          </>
        )}
      </div>
      <label className="dw-select-field dw-review-scenario">
        <span>{t("languagesPreview.scenario")}</span>
        <select
          value={state}
          onChange={(event) => {
            const value = chartStates.find((id) => id === event.currentTarget.value);
            if (value !== undefined) setState(value);
            if (value === "empty" && tab === "overview") setPeriod("custom");
          }}
        >
          {chartStates.map((id) => (
            <option key={id} value={id}>
              {t(`management.usage.state.${id}`)}
            </option>
          ))}
        </select>
      </label>
      {edit && (
        <SideSheetShell
          open
          title={t("management.usage.editBudget")}
          closeLabel={t("common.close")}
          onClose={() => {
            setEdit(false);
          }}
        >
          <form
            className="dw-review-fields"
            onSubmit={(event) => {
              event.preventDefault();
              const value = Number(new FormData(event.currentTarget).get("budget"));
              if (Number.isFinite(value) && value >= 0) {
                setLimit(value);
                setEdit(false);
              }
            }}
          >
            <TextField
              label={t("management.usage.budget")}
              type="number"
              min="0"
              step="0.01"
              name="budget"
              defaultValue={limit}
              required
            />
            <CapsuleButton type="submit" variant="Prominent">
              {t("common.save")}
            </CapsuleButton>
          </form>
        </SideSheetShell>
      )}
    </div>
  );
}
