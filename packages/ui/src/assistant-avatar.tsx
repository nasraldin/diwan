import { cx } from "./cx.js";
import { LogoSymbol } from "./logo-symbol.js";

export interface AssistantAvatarProps {
  /** Figma `Size`: SM 28 (chat), MD 40, LG 96. */
  size?: "SM" | "MD" | "LG";
  /** Figma `State`: Thinking adds the violet and cyan glow. */
  state?: "Idle" | "Thinking";
  className?: string;
}

/** Logo size inside the ring, per size (library table; SM as placed in the S12 chat). */
const LOGO = { SM: 15.68, MD: 22, LG: 54 } as const;

/**
 * *Moca Studio Avatar* (library 48:73): the symbol in a brand-gradient ring. Decorative: the message
 * or the surrounding text says who is speaking.
 */
export function AssistantAvatar({
  size = "SM",
  state = "Idle",
  className,
}: Readonly<AssistantAvatarProps>): React.JSX.Element {
  return (
    <span
      className={cx("dw-assistant-avatar", className)}
      data-size={size.toLowerCase()}
      data-state={state.toLowerCase()}
      aria-hidden="true"
    >
      <span className="dw-assistant-avatar__face">
        <LogoSymbol variant={size === "SM" ? "Small" : "Color"} size={LOGO[size]} />
      </span>
    </span>
  );
}
