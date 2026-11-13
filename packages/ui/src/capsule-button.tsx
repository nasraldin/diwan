import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";

export interface CapsuleButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * Figma `Variant`: Prominent (the one default action of a view), Glass (secondary), Plain
   * (text only, accent colour).
   */
  variant?: "Prominent" | "Glass" | "Plain";
  /** Figma `Size`: LG (44, form footers), MD (36, toolbars, cards, quick replies). Default MD. */
  size?: "MD" | "LG";
  icon?: IconName;
  /** Figma `Key`: a key hint after the label, e.g. ↵. Hidden while loading. */
  shortcut?: string;
  /**
   * Figma `State=Loading`: the label becomes `loadingLabel`, the key hides, clicks do nothing
   * and the button reports `aria-busy`. It stays focusable.
   */
  loading?: boolean;
  /** Figma `Loading label` (e.g. “Working…”). Without it the label stays. */
  loadingLabel?: string;
  children: ReactNode;
}

/** *Capsule Button* (library 68:1215, macOS 27). One Prominent per view. */
export function CapsuleButton({
  variant = "Glass",
  size = "MD",
  icon,
  shortcut,
  loading = false,
  loadingLabel,
  className,
  children,
  type = "button",
  onClick,
  ...rest
}: Readonly<CapsuleButtonProps>): React.JSX.Element {
  const click = (event: MouseEvent<HTMLButtonElement>) => {
    if (loading) {
      // Also stops a submit button from submitting its form again.
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };
  return (
    <button
      type={type}
      className={cx("dw-capsule-button", className)}
      data-variant={variant.toLowerCase()}
      data-size={size.toLowerCase()}
      data-state={loading ? "loading" : undefined}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      onClick={click}
      {...rest}
    >
      {icon !== undefined && <Icon name={icon} size={size === "LG" ? 18 : 16} />}
      <span>{loading && loadingLabel !== undefined ? loadingLabel : children}</span>
      {shortcut !== undefined && !loading && (
        <span className="dw-capsule-button__shortcut" aria-hidden="true">
          {shortcut}
        </span>
      )}
    </button>
  );
}
