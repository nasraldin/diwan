import { cx } from "./cx.js";

export interface CriteriaProgressProps {
  met: number;
  total: number;
  /** Accessible text, e.g. “3 of 5 criteria met”. */
  label: string;
  className?: string;
}

/** *Criteria Progress*: acceptance criteria met, as a bar and `met/total`. */
export function CriteriaProgress({
  met,
  total,
  label,
  className,
}: Readonly<CriteriaProgressProps>): React.JSX.Element {
  const percent = total === 0 ? 0 : (met / total) * 100;
  return (
    <span className={cx("dw-criteria-progress", className)} role="img" aria-label={label}>
      <span className="dw-progress" aria-hidden="true">
        <span className="dw-progress__fill" style={{ inlineSize: `${String(percent)}%` }} />
      </span>
      <bdi dir="ltr" aria-hidden="true">{`${String(met)}/${String(total)}`}</bdi>
    </span>
  );
}
