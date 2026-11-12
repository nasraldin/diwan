import { cx } from "./cx.js";

export interface ProgressProps {
  /** How full, 0 to 1 (clamped). */
  value: number;
  /** Figma fill: Running (accent) by default; Warning for an account near or at its limit. */
  tone?: "Running" | "Warning";
  className?: string;
}

/**
 * *Progress*: a 4 px track filled from the start side. Decorative: the figure it shows is always
 * written next to it, so it is hidden from assistive technology.
 */
export function Progress({
  value,
  tone = "Running",
  className,
}: Readonly<ProgressProps>): React.JSX.Element {
  const percent = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0)) * 100;
  return (
    <span
      className={cx("dw-progress", className)}
      data-tone={tone.toLowerCase()}
      aria-hidden="true"
    >
      <span className="dw-progress__fill" style={{ inlineSize: `${String(percent)}%` }} />
    </span>
  );
}
