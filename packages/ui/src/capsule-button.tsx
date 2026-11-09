import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";

export interface CapsuleButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * Figma `Style`: Prominent (the one default action of a view), Glass (secondary), Plain
   * (text only, accent colour).
   */
  variant?: "Prominent" | "Glass" | "Plain";
  /** Figma `Size`: Large fills a form column; Regular sits in toolbars and cards; Small in rows. */
  size?: "Large" | "Regular" | "Small";
  icon?: IconName;
  /** A key hint after the label, e.g. ↵. */
  shortcut?: string;
  children: ReactNode;
}

/** *Capsule Button* (macOS 27). One Prominent per view. */
export function CapsuleButton({
  variant = "Glass",
  size = "Regular",
  icon,
  shortcut,
  className,
  children,
  type = "button",
  ...rest
}: CapsuleButtonProps): React.JSX.Element {
  return (
    <button
      type={type}
      className={cx("dw-capsule-button", className)}
      data-variant={variant.toLowerCase()}
      data-size={size.toLowerCase()}
      {...rest}
    >
      {icon !== undefined && <Icon name={icon} size={size === "Small" ? 14 : 18} />}
      <span>{children}</span>
      {shortcut !== undefined && (
        <span className="dw-capsule-button__shortcut" aria-hidden="true">
          {shortcut}
        </span>
      )}
    </button>
  );
}
