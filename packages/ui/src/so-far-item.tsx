import { cx } from "./cx.js";
import { Icon } from "./icon.js";

export interface SoFarItemProps {
  /** Figma `State`. Current is marked `aria-current="step"`. */
  state: "Done" | "Current" | "Upcoming";
  /** e.g. “Runs on”. */
  label: string;
  /** e.g. “This Mac”; “—” while upcoming. */
  value: string;
  /** The last item hides the line under its node (Figma `Show line` = false). */
  last?: boolean;
  /** The state in words for screen readers (e.g. “Done”). */
  stateLabel?: string;
  className?: string;
}

/**
 * *So-far Item* (library 50:275): one entry of the “Your Moca Studio so far” rail. Render inside an
 * `<ol>`.
 */
export function SoFarItem({
  state,
  label,
  value,
  last = false,
  stateLabel,
  className,
}: Readonly<SoFarItemProps>): React.JSX.Element {
  return (
    <li
      className={cx("dw-so-far-item", className)}
      data-state={state.toLowerCase()}
      aria-current={state === "Current" ? "step" : undefined}
    >
      <span className="dw-so-far-item__rail" aria-hidden="true">
        <span className="dw-so-far-item__node">
          {state === "Done" && <Icon name="Check" size={14} />}
        </span>
        {!last && <span className="dw-so-far-item__line" />}
      </span>
      <span className="dw-so-far-item__text">
        <bdi className="dw-so-far-item__label">{label}</bdi>
        {stateLabel !== undefined && <span className="dw-visually-hidden">, {stateLabel}</span>}
        <bdi className="dw-so-far-item__value">{value}</bdi>
      </span>
    </li>
  );
}
