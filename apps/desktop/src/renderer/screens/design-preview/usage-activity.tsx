import {
  ActivityHeatmap,
  BarChart,
  CapsuleButton,
  LineChart,
  SectionHeader,
  type ChartFrameProps,
} from "@diwan/ui";
import { useState } from "react";

import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import { PreviewRows } from "./lifecycle.js";

const weekCount = 52;
const activityStart = new Date(Date.UTC(2025, 10, 2));
const counts = Array.from({ length: weekCount * 7 }, () => 0);
for (let day = 0; day < 244; day += 1) {
  const offset = (day * 27 + Math.floor(day / 5) * 13) % counts.length;
  counts[offset] = (counts[offset] ?? 0) + 1;
}
const busiestDay = Math.round((Date.UTC(2026, 9, 14) - activityStart.getTime()) / 86_400_000);
counts[busiestDay] = (counts[busiestDay] ?? 0) + 9;
const details = [
  ["AJR-147", "lifecycle.discussion.subject"],
  ["AJR-144", "workPreview.checkout"],
  ["AJR-139", "workPreview.pagination"],
] as const;

function activityLevel(runs: number): 0 | 1 | 2 | 3 | 4 {
  if (runs === 0) return 0;
  if (runs < 3) return 1;
  if (runs < 5) return 2;
  if (runs < 7) return 3;
  return 4;
}

export function UsageActivity({
  frame,
}: Readonly<{ frame: Omit<ChartFrameProps, "children" | "title"> }>): React.JSX.Element {
  const { t, intl } = useT();
  const [mode, setMode] = useState<"daily" | "weekly" | "cumulative">("daily");
  const [table, setTable] = useState(false);
  const [selected, setSelected] = useState<{ week: number; day: number }>();
  const ready = frame.state === "ready" || frame.state === "zero";
  const showTable = table && ready;
  const days = counts.map((runs, index) => ({
    date: new Date(activityStart.getTime() + index * 86_400_000),
    runs: frame.state === "zero" ? 0 : runs,
  }));
  const formatDay = new Intl.DateTimeFormat(intl, { dateStyle: "medium", timeZone: "UTC" });
  const formatWeek = new Intl.DateTimeFormat(intl, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const firstIndex = selected === undefined ? -1 : selected.week * 7 + selected.day;
  const detail = days[firstIndex];
  const weeks = Array.from({ length: weekCount }, (_, index) =>
    days.slice(index * 7, (index + 1) * 7),
  );
  const chartDays = weeks.map((week) => ({
    date: week[0]?.date ?? days[0]?.date ?? new Date(0),
    runs: week.reduce((sum, day) => sum + day.runs, 0),
  }));
  const cumulative = chartDays.map((_, index) =>
    chartDays.slice(0, index + 1).reduce((sum, day) => sum + day.runs, 0),
  );
  const shown = mode === "daily" ? days : chartDays;
  const total = days.reduce((sum, day) => sum + day.runs, 0);

  return (
    <div className="dw-review-section">
      <div className="dw-review-actions dw-usage-activity-controls">
        <h2 className="dw-type-title-s dw-task-title">{t("management.usage.activity")}</h2>
        {(["daily", "weekly", "cumulative"] as const).map((id) => (
          <CapsuleButton
            key={id}
            aria-pressed={mode === id}
            variant={mode === id ? "Prominent" : "Glass"}
            onClick={() => {
              setMode(id);
              setSelected(undefined);
            }}
          >
            {t(id === "weekly" ? "usageFrames.weekly" : `management.usage.${id}`)}
          </CapsuleButton>
        ))}
        <CapsuleButton
          variant="Glass"
          aria-pressed={table}
          onClick={() => {
            setTable(!table);
          }}
        >
          {t("management.usage.table")}
        </CapsuleButton>
      </div>
      {showTable && (
        <div className="dw-review-card dw-task-review">
          <table className="dw-usage-preview-table">
            <caption>{t("management.usage.activity")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("usageFrames.date")}</th>
                <th scope="col">{t("usage.kpi.runs")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ date, runs }, index) => (
                <tr key={date.toISOString()}>
                  <th scope="row">{formatDay.format(date)}</th>
                  <td>{mode === "cumulative" ? cumulative[index] : runs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!showTable && mode === "daily" && (
        <div className="dw-usage-activity-heatmap">
          <ActivityHeatmap
            {...frame}
            title={t("management.usage.activity")}
            value={t("usageFrames.runs", { count: total })}
            weeks={weeks.map((week) =>
              week.map(({ date, runs }) => ({
                id: date.toISOString(),
                level: activityLevel(runs),
                title: t("usageFrames.dayLabel", { date: formatDay.format(date), count: runs }),
              })),
            )}
            lessLabel={t("management.usage.less")}
            moreLabel={t("management.usage.more")}
            selectedDay={selected}
            onSelectDay={(week, day) => {
              setSelected({ week, day });
            }}
          />
        </div>
      )}
      {!showTable && mode === "weekly" && (
        <BarChart
          {...frame}
          title={t("usageFrames.weekly")}
          value={t("usageFrames.runs", { count: total })}
          data={chartDays.map(({ date, runs }) => ({
            id: date.toISOString(),
            label: formatWeek.format(date),
            segments: [{ series: 1, value: runs }],
            displayValue: String(runs),
          }))}
        />
      )}
      {!showTable && mode === "cumulative" && (
        <LineChart
          {...frame}
          title={t("management.usage.cumulative")}
          value={t("usageFrames.runs", { count: total })}
          lines={[{ series: 1, points: cumulative }]}
          labels={chartDays.map(({ date }) => ({
            id: date.toISOString(),
            label: formatWeek.format(date),
          }))}
        />
      )}
      {frame.state === "loading" && (
        <p className="dw-type-caption">
          <output>{t("usageScenes.loadingActivity")}</output>
        </p>
      )}
      {ready && mode === "daily" && !table && detail !== undefined && (
        <section
          className="dw-review-card dw-review-section dw-task-review"
          aria-label={t("usageFrames.dayDetail")}
        >
          <div className="dw-review-actions dw-preview-split">
            <SectionHeader label={formatDay.format(detail.date)} />
            <CapsuleButton
              variant="Plain"
              onClick={() => {
                setSelected(undefined);
              }}
            >
              {t("common.close")}
            </CapsuleButton>
          </div>
          <div className="dw-review-actions">
            <p>{t("usageFrames.runs", { count: detail.runs })}</p>
            <p>
              {t("usageFrames.dayTokens", {
                tokens: new Intl.NumberFormat(intl, {
                  notation: "compact",
                  maximumFractionDigits: 1,
                }).format(Math.round((detail.runs / 9) * 1_900_000)),
              })}
            </p>
          </div>
          {detail.runs > 0 && (
            <PreviewRows
              title={t("usageFrames.recentRuns")}
              rows={details.slice(0, Math.min(detail.runs, details.length)).map(([id, key]) => ({
                id,
                title: t(key),
                description: <bdi>{id}</bdi>,
                end: (
                  <CapsuleButton
                    onClick={() => {
                      navigateWithinWorkflow("run");
                    }}
                  >
                    {t("common.open")}
                  </CapsuleButton>
                ),
              }))}
            />
          )}
        </section>
      )}
    </div>
  );
}
