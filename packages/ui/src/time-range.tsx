import type { KeyboardEventHandler } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";

/** A 24-hour `HH:MM` time, the value format of {@link TimeRange}. */
export const TIME_PATTERN = "([01][0-9]|2[0-3]):[0-5][0-9]";

/** True when `value` is a complete 24-hour `HH:MM` time. */
export function isTimeValue(value: string): boolean {
  return new RegExp(`^${TIME_PATTERN}$`).test(value);
}

export interface TimeRangeProps {
  /** Figma `Start`, `HH:MM`. */
  start: string;
  /** Figma `End`, `HH:MM`. */
  end: string;
  onStartChange: (value: string) => void;
  onEndChange: (value: string) => void;
  onInputKeyDown?: KeyboardEventHandler<HTMLInputElement> | undefined;
  /** Accessible name of the pair, e.g. “Working hours”. */
  label: string;
  /** Accessible name of the first box, e.g. “Start”. */
  startLabel: string;
  /** Accessible name of the second box, e.g. “End”. */
  endLabel: string;
  disabled?: boolean | undefined;
  className?: string | undefined;
}

/**
 * *Time Range* (82:937): two 24-hour `HH:MM` boxes with a dash between. Plain text inputs (not
 * `type="time"`, whose 12-hour display follows the OS locale); the digits stay left to right in
 * Arabic, and the start box sits at the start of the line.
 */
export function TimeRange({
  start,
  end,
  onStartChange,
  onEndChange,
  onInputKeyDown,
  label,
  startLabel,
  endLabel,
  disabled,
  className,
}: Readonly<TimeRangeProps>): React.JSX.Element {
  const box = (value: string, name: string, onChange: (value: string) => void) => (
    <label className="dw-time-range__box">
      <Icon name="Clock" size={14} />
      <input
        className="dw-time-range__input"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        dir="ltr"
        maxLength={5}
        pattern={TIME_PATTERN}
        aria-label={name}
        value={value}
        disabled={disabled}
        onKeyDown={onInputKeyDown}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
      />
    </label>
  );
  return (
    <fieldset
      aria-label={label}
      className={cx("dw-time-range", className)}
      data-disabled={disabled === true || undefined}
    >
      {box(start, startLabel, onStartChange)}
      <span className="dw-time-range__dash" aria-hidden="true">
        –
      </span>
      {box(end, endLabel, onEndChange)}
    </fieldset>
  );
}
