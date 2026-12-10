import { useId } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";

export type TagTone =
  "neutral" | "success" | "running" | "warning" | "danger" | "review" | "accent";

export interface TagProps {
  children: string;
  tone?: TagTone;
  mono?: boolean;
  className?: string;
}

/** *Tag* (library 7:71): 20 px rounded status or metadata tag pill. */
export function Tag({
  children,
  tone = "neutral",
  mono = false,
  className,
}: Readonly<TagProps>): React.JSX.Element {
  return (
    <span className={cx("dw-tag", mono && "dw-mono dw-ltr", className)} data-tone={tone}>
      {children}
    </span>
  );
}

export interface DividerProps {
  className?: string;
}

/** *Divider* (library 737:10401): 1 px hairline separating grouped rows or sections. */
export function Divider({ className }: Readonly<DividerProps>): React.JSX.Element {
  return <div className={cx("dw-divider", className)} role="separator" />;
}

export interface SkeletonProps {
  shape?: "card" | "row" | "graph-node";
  className?: string;
}

/** *Skeleton* (library 79:1065): loading placeholder matching Card, Row or Graph node shapes. */
export function Skeleton({ shape = "row", className }: Readonly<SkeletonProps>): React.JSX.Element {
  return (
    <div
      className={cx("dw-skeleton", className)}
      data-shape={shape}
      aria-busy="true"
      aria-hidden="true"
    >
      <span className="dw-skeleton__line dw-skeleton__line--short" />
      <span className="dw-skeleton__line dw-skeleton__line--long" />
      {shape !== "row" && <span className="dw-skeleton__line dw-skeleton__line--med" />}
    </div>
  );
}

export interface ErrorStateProps {
  size?: "inline" | "full";
  title: string;
  message?: string;
  retryLabel?: string;
  onRetry?: () => void;
  className?: string;
}

/** *Error State* (library 79:1045): inline or full-area recoverable error callout. */
export function ErrorState({
  size = "inline",
  title,
  message,
  retryLabel,
  onRetry,
  className,
}: Readonly<ErrorStateProps>): React.JSX.Element {
  return (
    <div className={cx("dw-error-state", className)} data-size={size} role="alert">
      <span className="dw-error-state__icon" aria-hidden="true">
        <Icon name="Alert" size={18} />
      </span>
      <div className="dw-error-state__text">
        <p className="dw-error-state__title">{title}</p>
        {message && <p className="dw-error-state__message">{message}</p>}
      </div>
      {onRetry && retryLabel && (
        <button type="button" className="dw-error-state__retry" onClick={onRetry}>
          {retryLabel}
        </button>
      )}
    </div>
  );
}

export interface ToastProps {
  tone?: "success" | "undo";
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
  dismissLabel?: string;
  className?: string;
}

/** *Toast* (library 78:1124): transient glass confirmation pill with optional Undo action. */
export function Toast({
  tone = "success",
  message,
  actionLabel,
  onAction,
  onDismiss,
  dismissLabel = "Close",
  className,
}: Readonly<ToastProps>): React.JSX.Element {
  return (
    <div className={cx("dw-toast", className)} data-tone={tone} role="status" aria-live="polite">
      <span className="dw-toast__icon" aria-hidden="true">
        <Icon name={tone === "success" ? "Check" : "Retry"} size={16} />
      </span>
      <span className="dw-toast__message">{message}</span>
      {onAction && actionLabel && (
        <button type="button" className="dw-toast__action" onClick={onAction}>
          {actionLabel}
        </button>
      )}
      {onDismiss && (
        <button
          type="button"
          className="dw-toast__close"
          aria-label={dismissLabel}
          onClick={onDismiss}
        >
          <Icon name="Close" size={14} />
        </button>
      )}
    </div>
  );
}

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}

/** *Toggle* (library 8:97): 44 × 24 switch pill bound to semantic tokens. */
export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
  className,
}: Readonly<ToggleProps>): React.JSX.Element {
  const id = useId();
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={cx("dw-toggle", className)}
      data-checked={checked ? "true" : "false"}
      onClick={() => {
        onChange(!checked);
      }}
    >
      <span className="dw-toggle__thumb" aria-hidden="true" />
    </button>
  );
}
