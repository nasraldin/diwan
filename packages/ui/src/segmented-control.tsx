import { cx } from "./cx.js";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  /** The label's language when it differs from the page's (e.g. “العربية” on an English page). */
  lang?: string | undefined;
}

export interface SegmentedControlProps<T extends string> {
  /** Figma `Label 1…3`: two or three options (`Segmented Control/2` and `/3`). */
  options: readonly SegmentedOption<T>[];
  /** Figma `Selected`. */
  value: T;
  onChange: (value: T) => void;
  /** Shared by the options' radio inputs. */
  name: string;
  /** Accessible name of the group, when no visible heading names it. */
  label?: string | undefined;
  /** Id of a visible heading that names the group. */
  labelledBy?: string | undefined;
  /** Figma `State=Disabled`. */
  disabled?: boolean | undefined;
  className?: string | undefined;
}

/**
 * *Segmented Control/2* (42:172) and *Segmented Control/3* (42:194): one choice among a few short
 * options on a `bg/subtle` track. Native radios: one tab stop, arrow keys along the reading
 * direction; the first option sits at the start (the right in Arabic).
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  name,
  label,
  labelledBy,
  disabled,
  className,
}: Readonly<SegmentedControlProps<T>>): React.JSX.Element {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
      className={cx("dw-segmented-control", className)}
      data-disabled={disabled === true || undefined}
    >
      {options.map((option) => (
        <label
          key={option.value}
          className="dw-segmented-control__option"
          data-selected={option.value === value || undefined}
          lang={option.lang}
        >
          <input
            type="radio"
            className="dw-native-input"
            name={name}
            value={option.value}
            checked={option.value === value}
            disabled={disabled}
            onChange={() => {
              onChange(option.value);
            }}
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}
