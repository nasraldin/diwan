import type { ButtonHTMLAttributes } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";

export type SidebarMode = "Expanded" | "Collapsed";

export interface NavItemProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  label: string;
  icon: IconName;
  /** Figma `Mode`. Collapsed shows the icon only; the label becomes the accessible name. */
  mode?: SidebarMode;
  /** Figma `State=Active`: the current destination. Hover and Focus are the CSS states. */
  active?: boolean;
  /** Items needing you (Attention). Collapsed shows a dot instead of the number. */
  count?: string | undefined;
}

/**
 * *Nav Item*: a sidebar destination. Figma's `Direction` variant is the document direction
 * here; logical properties mirror it.
 */
export function NavItem({
  label,
  icon,
  mode = "Expanded",
  active = false,
  count,
  className,
  ...rest
}: Readonly<NavItemProps>): React.JSX.Element {
  const collapsed = mode === "Collapsed";
  return (
    <button
      type="button"
      className={cx("dw-nav-item", className)}
      data-mode={mode.toLowerCase()}
      data-active={active || undefined}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? label : undefined}
      {...rest}
    >
      <Icon className="dw-nav-item__icon" name={icon} size={18} />
      {!collapsed && <span className="dw-nav-item__label">{label}</span>}
      {count !== undefined &&
        (collapsed ? (
          <span className="dw-nav-item__dot" />
        ) : (
          <span className="dw-count-badge" data-tone="attention">
            {count}
          </span>
        ))}
    </button>
  );
}
