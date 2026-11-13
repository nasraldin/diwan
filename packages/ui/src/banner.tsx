import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";

export interface BannerProps {
  /** Figma `Tone`: Warning (paused), Offline. */
  tone: "Warning" | "Offline";
  title: string;
  body?: string | undefined;
  /** The banner's one action. */
  action?: { label: string; onClick: () => void; disabled?: boolean } | undefined;
  className?: string;
}

const ICON: Record<BannerProps["tone"], IconName> = { Warning: "Pause", Offline: "Globe" };

/** *Banner*: a full-width notice with at most one action. */
export function Banner({
  tone,
  title,
  body,
  action,
  className,
}: Readonly<BannerProps>): React.JSX.Element {
  return (
    <output className={cx("dw-banner", className)} data-tone={tone.toLowerCase()}>
      <Icon className="dw-banner__icon" name={ICON[tone]} size={18} />
      <span className="dw-banner__text">
        <span className="dw-banner__title">{title}</span>
        {body !== undefined && <span className="dw-banner__body">{body}</span>}
      </span>
      {action !== undefined && (
        <button
          type="button"
          className="dw-banner__action"
          onClick={action.onClick}
          disabled={action.disabled}
        >
          {action.label}
        </button>
      )}
    </output>
  );
}
