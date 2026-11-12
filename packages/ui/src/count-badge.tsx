import { cx } from "./cx.js";

export interface CountBadgeProps {
  /** Already formatted with the UI locale (Western digits). */
  count: string;
  /** Figma `Tone`: Attention = something needs you; Neutral = unread; Accent. */
  tone?: "Neutral" | "Attention" | "Accent";
  className?: string;
}

/** *Count Badge*: an unread or pending count. */
export function CountBadge({
  count,
  tone = "Neutral",
  className,
}: Readonly<CountBadgeProps>): React.JSX.Element {
  return (
    <span className={cx("dw-count-badge", className)} data-tone={tone.toLowerCase()}>
      {count}
    </span>
  );
}
