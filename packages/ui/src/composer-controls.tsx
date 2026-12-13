import { type ReactNode, type SyntheticEvent, useId } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";

export interface ControlPillProps {
  label: string;
  icon?: IconName;
  chevron?: boolean;
  active?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}

/** *Control Pill* (library 332:42533): 32 px compact pill for model, effort, scope, autonomy. */
export function ControlPill({
  label,
  icon,
  chevron = true,
  active = false,
  onClick,
  disabled = false,
  className,
}: Readonly<ControlPillProps>): React.JSX.Element {
  return (
    <button
      type="button"
      className={cx("dw-control-pill", className)}
      data-active={active ? "true" : undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {icon && <Icon name={icon} size={14} />}
      <span>{label}</span>
      {chevron && <Icon name="Chevron Down" size={16} />}
    </button>
  );
}

export interface ContextBarProps {
  summary: string;
  percent: number;
  tone?: "normal" | "warning";
  note?: string;
  className?: string;
}

/** *Context Bar* (library 332:42554): displays run context window consumption and optional warning note. */
export function ContextBar({
  summary,
  percent,
  tone = "normal",
  note,
  className,
}: Readonly<ContextBarProps>): React.JSX.Element {
  const summaryId = useId();
  const noteId = `${summaryId}-note`;
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className={cx("dw-context-bar", className)} data-tone={tone}>
      <p className="dw-context-bar__summary" id={summaryId}>
        {summary}
      </p>
      <meter
        className="dw-context-bar__track"
        min={0}
        max={100}
        value={clamped}
        aria-labelledby={summaryId}
        aria-describedby={note ? noteId : undefined}
      />
      {note && (
        <p className="dw-context-bar__note" id={noteId}>
          {note}
        </p>
      )}
    </div>
  );
}

export interface ComposerWithControlsProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  placeholder: string;
  label: string;
  sendLabel: string;
  stopLabel?: string;
  answering?: boolean;
  onStop?: () => void;
  onAttach?: () => void;
  attachLabel?: string;
  onMic?: () => void;
  micLabel?: string;
  voiceState?: "idle" | "listening" | "unavailable";
  controls?: ReactNode;
  contextRow?: ReactNode;
  disabled?: boolean;
  className?: string;
}

/**
 * *Composer With Controls* (library 338:42863): multi-control glass composer with
 * attach, model/effort pills, mic/voice state, send/stop and optional ContextBar.
 */
export function ComposerWithControls({
  value,
  onChange,
  onSubmit,
  placeholder,
  label,
  sendLabel,
  stopLabel = "Stop",
  answering = false,
  onStop,
  onAttach,
  attachLabel = "Attach",
  onMic,
  micLabel = "Voice",
  voiceState = "idle",
  controls,
  contextRow,
  disabled = false,
  className,
}: Readonly<ComposerWithControlsProps>): React.JSX.Element {
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (answering && onStop) {
      onStop();
      return;
    }
    const text = value.trim();
    if (text !== "" && !disabled) {
      onSubmit(text);
    }
  };

  return (
    <div className={cx("dw-composer-rich", className)}>
      <form className="dw-composer-rich__box" onSubmit={submit}>
        <textarea
          className="dw-composer-rich__input"
          rows={2}
          dir="auto"
          value={value}
          placeholder={placeholder}
          aria-label={label}
          disabled={disabled}
          onChange={(e) => {
            onChange(e.currentTarget.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              const text = value.trim();
              if (text !== "" && !disabled) onSubmit(text);
            }
          }}
        />
        <div className="dw-composer-rich__row">
          <div className="dw-composer-rich__controls">
            {onAttach && (
              <button
                type="button"
                className="dw-composer-rich__icon-btn"
                aria-label={attachLabel}
                disabled={disabled}
                onClick={onAttach}
              >
                <Icon name="Plus" size={18} />
              </button>
            )}
            {controls}
          </div>
          <div className="dw-composer-rich__actions">
            {onMic && (
              <button
                type="button"
                className="dw-composer-rich__mic"
                data-voice={voiceState}
                aria-label={micLabel}
                disabled={disabled || voiceState === "unavailable"}
                onClick={onMic}
              >
                <Icon name="Mic" size={18} />
              </button>
            )}
            <button
              type="submit"
              className="dw-composer-rich__send"
              data-answering={answering ? "true" : undefined}
              aria-label={answering ? stopLabel : sendLabel}
              disabled={disabled || (!answering && value.trim() === "")}
            >
              <Icon name={answering ? "Stop" : "Arrow Up"} size={18} />
            </button>
          </div>
        </div>
      </form>
      {contextRow}
    </div>
  );
}
