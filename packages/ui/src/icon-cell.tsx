import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";
import type { RadioItemProps } from "./radio-group.js";

export interface IconCellProps<T extends string> extends RadioItemProps<T> {
  /** Figma `Icon`. */
  icon: IconName;
  /** Accessible name of the icon, in the current language (e.g. “Home”). */
  label: string;
}

/**
 * *Icon Cell* (81:1104): a 40 px icon-picker radio. Put the cells in a `RadioGroup` with the same
 * `name`.
 */
export function IconCell<T extends string>({
  name,
  value,
  checked,
  onChange,
  disabled,
  className,
  icon,
  label,
}: Readonly<IconCellProps<T>>): React.JSX.Element {
  return (
    <label
      className={cx("dw-icon-cell", className)}
      data-selected={checked || undefined}
      data-disabled={disabled === true || undefined}
    >
      <input
        type="radio"
        className="dw-native-input"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        aria-label={label}
        onChange={() => {
          onChange(value);
        }}
      />
      <Icon name={icon} size={20} />
    </label>
  );
}
