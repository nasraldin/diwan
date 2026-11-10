import { type InputHTMLAttributes, type ReactNode, forwardRef } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";

export interface CheckboxProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "checked" | "onChange" | "children"
> {
  /** Figma `Checked`. */
  checked: boolean;
  onChange: (checked: boolean) => void;
  /**
   * The text beside the box (in the library it sits next to the component, not inside it). Without
   * it, pass `aria-label`.
   */
  label?: ReactNode;
}

/** *Checkbox* (8:114): a 24 px native checkbox with an optional label beside it. */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { checked, onChange, label, disabled, className, ...rest },
  ref,
) {
  return (
    <label
      className={cx("dw-checkbox", className)}
      data-checked={checked || undefined}
      data-disabled={disabled === true || undefined}
    >
      <span className="dw-checkbox__box">
        <input
          ref={ref}
          type="checkbox"
          className="dw-native-input"
          checked={checked}
          disabled={disabled}
          onChange={(event) => {
            onChange(event.currentTarget.checked);
          }}
          {...rest}
        />
        {checked && <Icon name="Check" size={12} />}
      </span>
      {label !== undefined && <span className="dw-checkbox__label">{label}</span>}
    </label>
  );
});
