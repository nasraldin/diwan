import type { ReactNode } from "react";

import { cx } from "./cx.js";

/**
 * What every radio-like card or cell takes (Choice Card, Preset Tile, Colour Swatch, Icon Cell).
 * Each renders a native `<input type="radio">` inside its `<label>`, so the browser gives the group
 * one tab stop and arrow keys in the reading direction; give every item of a group the same `name`.
 */
export interface RadioItemProps<T extends string> {
  /** Shared by every item of the group. */
  name: string;
  value: T;
  /** Figma `Selected`. */
  checked: boolean;
  /** Called with this item's value when it becomes the choice (click, Space or arrow keys). */
  onChange: (value: T) => void;
  /** Figma `State=Disabled`. */
  disabled?: boolean | undefined;
  className?: string | undefined;
}

export interface RadioGroupProps {
  /** Accessible name of the group, when no visible heading names it. */
  label?: string | undefined;
  /** Id of a visible heading that names the group. */
  labelledBy?: string | undefined;
  children: ReactNode;
  className?: string | undefined;
}

/** A `role="radiogroup"` around radio items that share a `name`; layout comes from `className`. */
export function RadioGroup({
  label,
  labelledBy,
  children,
  className,
}: Readonly<RadioGroupProps>): React.JSX.Element {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
      className={cx("dw-radio-group", className)}
    >
      {children}
    </div>
  );
}

/** *Choice Card* row: cards side by side, equal height, wrapping when the column is narrow. */
export function ChoiceCardGroup({
  className,
  ...rest
}: Readonly<RadioGroupProps>): React.JSX.Element {
  return <RadioGroup className={cx("dw-choice-card-group", className)} {...rest} />;
}
