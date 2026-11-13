import type { ReactNode } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";

export interface RunRowProps {
  /** The Agent Chip. */
  agent: ReactNode;
  taskKey: string;
  title: string;
  activity: string;
  /** Figma `State`: Running pulses its dot; Paused shows a still one; Waiting is amber. */
  state: "Running" | "Paused" | "Waiting" | "Queued";
  /** e.g. “3/5”, or null when the run has no criteria. */
  criteria: { met: number; total: number } | null;
  /**
   * The cost: a figure (“$0.42”, shown left to right in Mono), or a sentence in the page's
   * language (“1.5K tokens · no price”, in its direction and font) when `figure` is false.
   */
  cost: string | { text: string; figure: boolean };
  /** Opens the run. */
  onOpen: () => void;
  /** The row's control: Pause while running; absent otherwise. */
  control?: { label: string; onClick: () => void; disabled?: boolean } | undefined;
  className?: string;
}

/** *Run Row*: one run under Home › Running now. The whole row opens the run. */
export function RunRow({
  agent,
  taskKey,
  title,
  activity,
  state,
  criteria,
  cost,
  onOpen,
  control,
  className,
}: Readonly<RunRowProps>): React.JSX.Element {
  const percent =
    criteria === null || criteria.total === 0 ? 0 : (criteria.met / criteria.total) * 100;
  return (
    <div className={cx("dw-run-row", className)} data-state={state.toLowerCase()}>
      <button type="button" className="dw-run-row__open" onClick={onOpen}>
        {agent}
        <span className="dw-run-row__main">
          <span className="dw-run-row__head">
            <bdi className="dw-run-row__key" dir="ltr">
              {taskKey}
            </bdi>
            {/* The agent's or owner's own words: their direction, isolated (Arabic or English). */}
            <bdi className="dw-run-row__title">{title}</bdi>
          </span>
          <span className="dw-run-row__activity">
            <span className="dw-run-row__dot" aria-hidden="true" />
            <bdi className="dw-run-row__activity-text">{activity}</bdi>
          </span>
        </span>
        {criteria !== null && criteria.total > 0 && (
          <span className="dw-run-row__criteria">
            <bdi dir="ltr">{`${String(criteria.met)}/${String(criteria.total)}`}</bdi>
            <span className="dw-progress" aria-hidden="true">
              <span className="dw-progress__fill" style={{ inlineSize: `${String(percent)}%` }} />
            </span>
          </span>
        )}
        {typeof cost === "string" || cost.figure ? (
          <bdi className="dw-run-row__cost" dir="ltr">
            {typeof cost === "string" ? cost : cost.text}
          </bdi>
        ) : (
          // Inherits the page's direction (a bdi would resolve LTR from the leading figure).
          <span className="dw-run-row__cost dw-run-row__cost--text">{cost.text}</span>
        )}
      </button>
      {control !== undefined && (
        <button
          type="button"
          className="dw-run-row__control"
          aria-label={control.label}
          disabled={control.disabled}
          onClick={control.onClick}
        >
          <Icon name="Pause" size={14} />
        </button>
      )}
    </div>
  );
}
