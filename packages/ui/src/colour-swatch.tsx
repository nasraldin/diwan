import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { RadioItemProps } from "./radio-group.js";

/** Figma `Color`: a `tile/*` token. */
export type SwatchColour = "indigo" | "green" | "orange" | "red" | "teal" | "blue" | "gray";

export interface ColourSwatchProps<T extends string> extends RadioItemProps<T> {
  colour: SwatchColour;
  /** Accessible name of the colour, in the current language (e.g. “Indigo”). */
  label: string;
}

/**
 * *Colour Swatch* (81:1095): a 28 px `tile/<colour>` radio; selected adds an accent ring and a
 * check. Put the swatches in a `RadioGroup` with the same `name`.
 */
export function ColourSwatch<T extends string>({
  name,
  value,
  checked,
  onChange,
  disabled,
  className,
  colour,
  label,
}: Readonly<ColourSwatchProps<T>>): React.JSX.Element {
  return (
    <label
      className={cx("dw-colour-swatch", className)}
      data-colour={colour}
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
      <span className="dw-colour-swatch__fill" aria-hidden="true">
        {checked && <Icon name="Check" size={12} />}
      </span>
    </label>
  );
}
