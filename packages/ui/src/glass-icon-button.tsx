import type { ButtonHTMLAttributes } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";

export interface GlassIconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children" | "aria-label"
> {
  icon: IconName;
  /** Accessible name; the button shows only its icon. */
  label: string;
  /** Figma `Size`: SM 28 (icon 14), MD 36 (icon 16). Default SM. */
  size?: "SM" | "MD";
}

/** *Glass Icon Button* (library 68:1224): round glass button for close, more and the sidebar toggle. */
export function GlassIconButton({
  icon,
  label,
  size = "SM",
  className,
  ...rest
}: Readonly<GlassIconButtonProps>): React.JSX.Element {
  return (
    <button
      type="button"
      className={cx("dw-glass-icon-button", className)}
      data-size={size.toLowerCase()}
      aria-label={label}
      {...rest}
    >
      <Icon name={icon} size={size === "MD" ? 16 : 14} />
    </button>
  );
}
