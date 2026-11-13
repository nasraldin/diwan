import { cx } from "./cx.js";
import { Icon } from "./icon.js";

export type StepItemState = "Done" | "Current" | "Upcoming" | "Failed" | "Skipped";

export interface StepItemProps {
  /** Figma `State`. Current is marked `aria-current="step"`. */
  state: StepItemState;
  /** The step number shown in the node (Current, Upcoming). */
  number: number | string;
  label: string;
  /** Figma `Value` (shown when given), e.g. the answer of a done step. */
  value?: string;
  /** The state in words for screen readers (e.g. “Done”), since the node shows it as a glyph. */
  stateLabel?: string;
  /** Makes the row a button (e.g. to go back to a done step). */
  onSelect?: () => void;
  className?: string;
}

const GLYPH = { Done: "Check", Failed: "Close", Skipped: "Arrow Right" } as const;

/** *Step Item* (library 70:1317): one row of the Step-by-step list. Render inside an `<ol>`. */
export function StepItem({
  state,
  number,
  label,
  value,
  stateLabel,
  onSelect,
  className,
}: Readonly<StepItemProps>): React.JSX.Element {
  const glyph = state in GLYPH ? GLYPH[state as keyof typeof GLYPH] : undefined;
  const content = (
    <>
      <span className="dw-step-item__node" aria-hidden="true">
        {glyph === undefined ? (
          <bdi>{number}</bdi>
        ) : (
          <Icon name={glyph} size={state === "Done" ? 14 : 12} />
        )}
      </span>
      <span className="dw-step-item__text">
        <bdi className="dw-step-item__label">{label}</bdi>
        {stateLabel !== undefined && <span className="dw-visually-hidden">, {stateLabel}</span>}
        {value !== undefined && <bdi className="dw-step-item__value">{value}</bdi>}
      </span>
    </>
  );
  return (
    <li
      className={cx("dw-step-item", className)}
      data-state={state.toLowerCase()}
      aria-current={state === "Current" ? "step" : undefined}
    >
      {onSelect === undefined ? (
        <span className="dw-step-item__row">{content}</span>
      ) : (
        <button type="button" className="dw-step-item__row" onClick={onSelect}>
          {content}
        </button>
      )}
    </li>
  );
}
