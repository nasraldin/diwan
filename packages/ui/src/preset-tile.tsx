import { useId } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";
import type { RadioItemProps } from "./radio-group.js";

export interface PresetTileProps<T extends string> extends RadioItemProps<T> {
  /** Figma `Level`: how much freedom the preset gives (1 Supervised, 2 Balanced, 3 Autopilot). */
  level: 1 | 2 | 3;
  /** Figma `Lead icon`. */
  icon: IconName;
  title: string;
  description: string;
  /** Figma `Key`: the digit that picks this preset (the parent handles the key). */
  shortcut?: string | undefined;
}

/** Bars of the four-bar meter filled per level: Supervised 1/4, Balanced 2/4, Autopilot 4/4. */
const FILLED = { 1: 1, 2: 2, 3: 4 } as const;

/**
 * *Preset Tile* (70:1541): a radio tile for an autonomy preset, with a four-bar freedom meter.
 * Put the tiles in a `RadioGroup` with the same `name`.
 */
export function PresetTile<T extends string>({
  name,
  value,
  checked,
  onChange,
  disabled,
  className,
  level,
  icon,
  title,
  description,
  shortcut,
}: Readonly<PresetTileProps<T>>): React.JSX.Element {
  const id = useId();
  return (
    <label
      className={cx("dw-preset-tile", className)}
      data-selected={checked || undefined}
      data-disabled={disabled === true || undefined}
      data-level={level}
    >
      <input
        type="radio"
        className="dw-native-input"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        aria-describedby={`${id}-description`}
        onChange={() => {
          onChange(value);
        }}
      />
      <span className="dw-preset-tile__title-row">
        <Icon name={icon} size={18} className="dw-preset-tile__icon" />
        <span className="dw-preset-tile__title">{title}</span>
        {shortcut !== undefined && (
          <span className="dw-preset-tile__key" aria-hidden="true">
            {shortcut}
          </span>
        )}
      </span>
      <span id={`${id}-description`} className="dw-preset-tile__description">
        {description}
      </span>
      <span className="dw-preset-tile__meter" aria-hidden="true">
        {[0, 1, 2, 3].map((bar) => (
          <span
            key={bar}
            className="dw-preset-tile__bar"
            data-filled={bar < FILLED[level] || undefined}
          />
        ))}
      </span>
    </label>
  );
}
