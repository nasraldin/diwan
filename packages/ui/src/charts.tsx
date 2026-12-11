import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";

import { cx } from "./cx.js";
import { keyedItems } from "./keys.js";
import { EmptyState } from "./empty-state.js";
import { ErrorState, Skeleton } from "./primitives.js";

export type ChartState = "ready" | "zero" | "empty" | "loading" | "error" | "unavailable";
type ChartSeriesToken = 1 | 2 | 3 | 4 | 5 | 6;

export interface ChartSeriesMeta {
  readonly key: string;
  readonly label: string;
  readonly colorToken?: ChartSeriesToken;
}

export interface ChartFrameProps {
  title: string;
  value?: string;
  state?: ChartState;
  series?: readonly ChartSeriesMeta[];
  emptyTitle?: string;
  emptyBody?: string;
  errorTitle?: string;
  errorMessage?: string;
  unavailableMessage?: string;
  retryLabel?: string;
  onRetry?: () => void;
  children: ReactNode;
  className?: string;
}

/**
 * *Chart Frame* (library 136:728): shared card container, legend and explicit state views
 * (Ready, Zero, Empty, Loading, Error, Unavailable). Plot geometry remains chronological LTR
 * in every language per Figma design rules.
 */
export function ChartFrame({
  title,
  value,
  state = "ready",
  series,
  emptyTitle = "No activity yet",
  emptyBody,
  errorTitle = "Could not load metric",
  errorMessage,
  unavailableMessage = "Unavailable on this node",
  retryLabel,
  onRetry,
  children,
  className,
}: Readonly<ChartFrameProps>): React.JSX.Element {
  return (
    <section className={cx("dw-chart-card", className)}>
      <div className="dw-chart-card__head">
        <h3 className="dw-chart-card__title">{title}</h3>
        {value !== undefined &&
          state !== "loading" &&
          state !== "empty" &&
          state !== "unavailable" && <p className="dw-chart-card__value dw-mono dw-ltr">{value}</p>}
      </div>

      {state === "loading" && <Skeleton shape="card" />}

      {state === "error" && (
        <ErrorState
          size="inline"
          title={errorTitle}
          {...(errorMessage !== undefined ? { message: errorMessage } : {})}
          {...(retryLabel !== undefined ? { retryLabel } : {})}
          {...(onRetry !== undefined ? { onRetry } : {})}
        />
      )}

      {state === "empty" && <EmptyState icon="Usage" title={emptyTitle} body={emptyBody ?? ""} />}

      {state === "unavailable" && (
        <p className="dw-chart-card__unavailable">{unavailableMessage}</p>
      )}

      {(state === "ready" || state === "zero") && (
        <>
          <div className="dw-chart-plot" dir="ltr">
            {children}
          </div>
          {series && series.length > 0 && (
            <div className="dw-chart-legend">
              {series.map((s, idx) => (
                <span key={s.key} className="dw-chart-legend__item">
                  <span
                    className="dw-chart-legend__dot"
                    data-series={s.colorToken ?? (idx % 6) + 1}
                    aria-hidden="true"
                  />
                  <span>{s.label}</span>
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

interface PlotSeries {
  /** Distinguishes separate categories that share a colour. */
  readonly id?: string;
  readonly series: ChartSeriesToken;
}

function seriesIdentity(series: PlotSeries): string {
  return series.id ?? String(series.series);
}

export interface BarChartDatum {
  readonly id?: string;
  readonly label: string;
  readonly segments: readonly (PlotSeries & { readonly value: number })[];
  readonly displayValue?: string;
}

export interface BarChartProps extends Omit<ChartFrameProps, "children"> {
  data: readonly BarChartDatum[];
  maxAxis?: number;
}

/** *Bar Chart* (library 88:1073): single or stacked vertical bars with hover value tooltip. */
export function BarChart({ data, maxAxis, ...frame }: Readonly<BarChartProps>): React.JSX.Element {
  const [hovered, setHovered] = useState<string | null>(null);
  const totals = data.map((d) => d.segments.reduce((acc, s) => acc + s.value, 0));
  const peak = Math.max(1, maxAxis ?? Math.max(0, ...totals));
  const mid = Math.round((peak / 2) * 100) / 100;

  return (
    <ChartFrame {...frame}>
      <div className="dw-bar-chart">
        <div className="dw-chart-yaxis dw-mono" aria-hidden="true">
          <span>{peak}</span>
          <span>{mid}</span>
          <span>0</span>
        </div>
        <div className="dw-bar-chart__plot">
          <div className="dw-chart-grid" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="dw-bar-chart__bars">
            {data.map((d, i) => {
              const total = totals[i] ?? 0;
              const id = d.id ?? d.label;
              return (
                <div
                  key={id}
                  className="dw-bar-chart__col"
                  onMouseEnter={() => {
                    setHovered(id);
                  }}
                  onMouseLeave={() => {
                    setHovered(null);
                  }}
                >
                  {hovered === id && (
                    <div className="dw-chart-tooltip dw-mono">{d.displayValue ?? total}</div>
                  )}
                  <div className="dw-bar-chart__stack-wrap">
                    <div
                      className="dw-bar-chart__stack"
                      style={{ blockSize: `${String(Math.min(100, (total / peak) * 100))}%` }}
                    >
                      {keyedItems(d.segments, seriesIdentity).map(({ item: seg, key }) => {
                        if (seg.value === 0) return null;
                        const pct = total > 0 ? (seg.value / total) * 100 : 0;
                        return (
                          <div
                            key={key}
                            className="dw-bar-chart__segment"
                            data-series={seg.series}
                            style={{ blockSize: `${String(pct)}%` }}
                          />
                        );
                      })}
                    </div>
                  </div>
                  <span className="dw-chart-xaxis__label dw-mono">{d.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ChartFrame>
  );
}

export interface LineChartSeries extends PlotSeries {
  readonly points: readonly number[];
}

export interface LineChartProps extends Omit<ChartFrameProps, "children"> {
  labels: readonly (string | { readonly id: string; readonly label: string })[];
  lines: readonly LineChartSeries[];
  maxAxis?: number;
}

/** *Line Chart* (library 136:1374): single or multi-series chronological trend lines. */
export function LineChart({
  labels,
  lines,
  maxAxis,
  ...frame
}: Readonly<LineChartProps>): React.JSX.Element {
  const allVals = lines.flatMap((l) => l.points);
  const peak = Math.max(1, maxAxis ?? Math.max(0, ...allVals));
  const mid = Math.round((peak / 2) * 100) / 100;
  // Labels can be sparse. Give every measured point a position inside the shared plot.
  const lastIndex = Math.max(1, labels.length - 1, ...lines.map(({ points }) => points.length - 1));
  const w = 540;
  const h = 144;

  const toPolyline = (pts: readonly number[]) =>
    pts
      .map((val, idx) => {
        const x = (idx / lastIndex) * w;
        const y = h - (Math.min(peak, Math.max(0, val)) / peak) * h;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  return (
    <ChartFrame {...frame}>
      <div className="dw-line-chart">
        <div className="dw-chart-yaxis dw-mono" aria-hidden="true">
          <span>{peak}</span>
          <span>{mid}</span>
          <span>0</span>
        </div>
        <div className="dw-line-chart__plot">
          <div className="dw-chart-grid" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <svg
            className="dw-line-chart__svg"
            role="img"
            aria-label={frame.title}
            viewBox={`0 0 ${String(w)} ${String(h)}`}
            preserveAspectRatio="none"
          >
            {keyedItems(lines, seriesIdentity).map(({ item: line, key }) => (
              <polyline
                key={key}
                className="dw-line-chart__path"
                data-series={line.series}
                fill="none"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={toPolyline(line.points)}
              />
            ))}
          </svg>
          <div className="dw-chart-xaxis">
            {keyedItems(labels, (label) => (typeof label === "string" ? label : label.id)).map(
              ({ item: label, key }) => (
                <span key={key} className="dw-chart-xaxis__label dw-mono">
                  {typeof label === "string" ? label : label.label}
                </span>
              ),
            )}
          </div>
        </div>
      </div>
    </ChartFrame>
  );
}

export interface DonutSegment {
  /** Identity of the category, independent of its value or position. */
  readonly key: string;
  readonly series: ChartSeriesToken;
  readonly value: number;
  readonly label: string;
}

export interface DonutChartProps extends Omit<ChartFrameProps, "children"> {
  segments: readonly DonutSegment[];
  centerValue?: string;
}

/** *Donut Chart* (library 136:1487): 192 px ring breakdown over `--ds-chart-track`. */
export function DonutChart({
  segments,
  centerValue,
  ...frame
}: Readonly<DonutChartProps>): React.JSX.Element {
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const r = 74;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <ChartFrame {...frame}>
      <div className="dw-donut-chart">
        <svg
          className="dw-donut-chart__svg"
          viewBox="0 0 192 192"
          role="img"
          aria-label={frame.title}
        >
          <circle
            className="dw-donut-chart__track"
            cx="96"
            cy="96"
            r={r}
            fill="none"
            strokeWidth="22"
          />
          {total > 0 &&
            segments.map((seg) => {
              const frac = Math.max(0, seg.value) / total;
              const len = frac * c;
              const dashOffset = -offset;
              offset += len;
              return (
                <circle
                  key={seg.key}
                  className="dw-donut-chart__seg"
                  data-series={seg.series}
                  cx="96"
                  cy="96"
                  r={r}
                  fill="none"
                  strokeWidth="22"
                  strokeDasharray={`${len.toFixed(2)} ${(c - len).toFixed(2)}`}
                  strokeDashoffset={dashOffset.toFixed(2)}
                  transform="rotate(-90 96 96)"
                />
              );
            })}
        </svg>
        {centerValue && <span className="dw-donut-chart__center dw-mono">{centerValue}</span>}
      </div>
    </ChartFrame>
  );
}

export interface HeatmapCell {
  readonly id?: string;
  readonly level: 0 | 1 | 2 | 3 | 4;
  readonly title?: string;
}

export interface ActivityHeatmapProps extends Omit<ChartFrameProps, "children"> {
  weeks: readonly (readonly HeatmapCell[])[];
  onSelectDay?: (week: number, day: number) => void;
  selectedDay?: { week: number; day: number } | undefined;
  lessLabel?: string;
  moreLabel?: string;
}

function firstSelectableDay(weeks: readonly (readonly HeatmapCell[])[]) {
  const hasTitle = (cell: HeatmapCell) => Boolean(cell.title);
  const week = weeks.findIndex((cells) => cells.some(hasTitle));
  const day = weeks[week]?.findIndex(hasTitle) ?? -1;
  return { week, day };
}

export function activityDateTarget(
  weeks: readonly (readonly HeatmapCell[])[],
  week: number,
  day: number,
  key: string,
): { week: number; day: number } | undefined {
  switch (key) {
    case "ArrowLeft":
      return { week: week - 1, day };
    case "ArrowRight":
      return { week: week + 1, day };
    case "ArrowUp":
      return { week, day: day - 1 };
    case "ArrowDown":
      return { week, day: day + 1 };
    case "Home":
      return { week: weeks.findIndex((cells) => Boolean(cells[day]?.title)), day };
    case "End":
      return { week: weeks.findLastIndex((cells) => Boolean(cells[day]?.title)), day };
    default:
      return undefined;
  }
}

/** *Activity Heatmap* (library 136:2376): chronological weeks × 7 days using chart/heat/1–4. */
export function ActivityHeatmap({
  weeks,
  onSelectDay,
  selectedDay,
  lessLabel = "Less",
  moreLabel = "More",
  ...frame
}: Readonly<ActivityHeatmapProps>): React.JSX.Element {
  const [lastFocus, setLastFocus] = useState({ week: 0, day: 0 });
  const focus = weeks[lastFocus.week]?.[lastFocus.day]?.title
    ? lastFocus
    : firstSelectableDay(weeks);
  const grid = useRef<HTMLDivElement>(null);

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, week: number, day: number): void {
    const target = activityDateTarget(weeks, week, day, event.key);
    if (target === undefined) return;
    event.preventDefault();
    grid.current
      ?.querySelector<HTMLButtonElement>(
        `button[data-week="${String(target.week)}"][data-day="${String(target.day)}"]`,
      )
      ?.focus();
  }

  return (
    <ChartFrame {...frame}>
      <div className="dw-heatmap">
        <div className="dw-heatmap__grid" ref={grid}>
          {keyedItems(weeks, (week) => {
            const anchor = week.find((cell) => cell.id !== undefined || cell.title !== undefined);
            return anchor?.id ?? anchor?.title ?? "";
          }).map(({ item: week, key: weekKey }, wIdx) => (
            <div key={weekKey} className="dw-heatmap__week">
              {keyedItems(week, (cell) => cell.id ?? cell.title ?? "").map(
                ({ item: cell, key: dayKey }, dIdx) =>
                  onSelectDay && cell.title ? (
                    <button
                      key={dayKey}
                      type="button"
                      className="dw-heatmap__cell"
                      data-level={cell.level}
                      data-week={wIdx}
                      data-day={dIdx}
                      title={cell.title}
                      aria-label={cell.title}
                      aria-pressed={selectedDay?.week === wIdx && selectedDay.day === dIdx}
                      tabIndex={focus.week === wIdx && focus.day === dIdx ? 0 : -1}
                      onKeyDown={(event) => {
                        moveFocus(event, wIdx, dIdx);
                      }}
                      onFocus={() => {
                        setLastFocus({ week: wIdx, day: dIdx });
                      }}
                      onClick={() => {
                        onSelectDay(wIdx, dIdx);
                      }}
                    />
                  ) : (
                    <span
                      key={dayKey}
                      className="dw-heatmap__cell"
                      data-level={cell.level}
                      title={cell.title}
                    />
                  ),
              )}
            </div>
          ))}
        </div>
        <div className="dw-heatmap__scale">
          <span>{lessLabel}</span>
          <span className="dw-heatmap__cell" data-level="0" />
          <span className="dw-heatmap__cell" data-level="1" />
          <span className="dw-heatmap__cell" data-level="2" />
          <span className="dw-heatmap__cell" data-level="3" />
          <span className="dw-heatmap__cell" data-level="4" />
          <span>{moreLabel}</span>
        </div>
      </div>
    </ChartFrame>
  );
}
