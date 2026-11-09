import type { ReactNode } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";

export interface InlineAlertProps {
  /** Figma `Tone`. */
  tone: "Error" | "Warning";
  title: string;
  body?: ReactNode;
  primary?: { label: string; onClick: () => void; disabled?: boolean } | undefined;
  className?: string;
}

/** *Inline Alert*: what happened, and the one thing to do about it. */
export function InlineAlert({
  tone,
  title,
  body,
  primary,
  className,
}: InlineAlertProps): React.JSX.Element {
  return (
    <div className={cx("dw-inline-alert", className)} data-tone={tone.toLowerCase()} role="alert">
      <Icon className="dw-inline-alert__icon" name="Alert" size={18} />
      <div className="dw-inline-alert__content">
        <p className="dw-inline-alert__title">{title}</p>
        {body !== undefined && <div className="dw-inline-alert__body">{body}</div>}
        {primary !== undefined && (
          <div className="dw-inline-alert__actions">
            <button
              type="button"
              className="dw-inline-alert__primary"
              onClick={primary.onClick}
              disabled={primary.disabled}
            >
              {primary.label}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
