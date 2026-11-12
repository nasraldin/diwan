import type { ReactNode } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";

export type InlineAlertTone = "Info" | "Warning" | "Handoff" | "Error";

export interface InlineAlertAction {
  label: string;
  onClick: () => void;
  disabled?: boolean | undefined;
}

export interface InlineAlertProps {
  /** Figma `Tone`. */
  tone: InlineAlertTone;
  title: string;
  body?: ReactNode;
  /** The one thing to do about it (accent). */
  primary?: InlineAlertAction | undefined;
  /** Figma `Secondary label`: a quieter second choice (glass). */
  secondary?: InlineAlertAction | undefined;
  className?: string;
}

const ICON: Record<InlineAlertTone, IconName> = {
  Info: "Question",
  Warning: "Alert",
  Handoff: "Retry",
  Error: "Alert",
};

/**
 * *Inline Alert* (78:1077): what happened, and the one thing to do about it. Error and Warning
 * interrupt (`role="alert"`); Info and Handoff are polite (`role="status"`).
 */
export function InlineAlert({
  tone,
  title,
  body,
  primary,
  secondary,
  className,
}: Readonly<InlineAlertProps>): React.JSX.Element {
  const urgent = tone === "Error" || tone === "Warning";
  return (
    <div
      className={cx("dw-inline-alert", className)}
      data-tone={tone.toLowerCase()}
      role={urgent ? "alert" : "status"}
    >
      <Icon className="dw-inline-alert__icon" name={ICON[tone]} size={18} />
      <div className="dw-inline-alert__content">
        <p className="dw-inline-alert__title">{title}</p>
        {body !== undefined && <div className="dw-inline-alert__body">{body}</div>}
        {(primary !== undefined || secondary !== undefined) && (
          <div className="dw-inline-alert__actions">
            {primary !== undefined && (
              <button
                type="button"
                className="dw-inline-alert__primary"
                onClick={primary.onClick}
                disabled={primary.disabled}
              >
                {primary.label}
              </button>
            )}
            {secondary !== undefined && (
              <button
                type="button"
                className="dw-inline-alert__secondary"
                onClick={secondary.onClick}
                disabled={secondary.disabled}
              >
                {secondary.label}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
