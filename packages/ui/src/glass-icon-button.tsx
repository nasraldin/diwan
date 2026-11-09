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
}

/** *Glass Icon Button*: round glass button for close, more and the sidebar toggle. */
export function GlassIconButton({
  icon,
  label,
  className,
  ...rest
}: GlassIconButtonProps): React.JSX.Element {
  return (
    <button
      type="button"
      className={cx("dw-glass-icon-button", className)}
      aria-label={label}
      {...rest}
    >
      <Icon name={icon} size={14} />
    </button>
  );
}
