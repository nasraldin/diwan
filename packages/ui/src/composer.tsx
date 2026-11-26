import { type Ref, type SyntheticEvent, useId } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";

export interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  /** Called with the trimmed text; never with an empty message. */
  onSubmit: (value: string) => void;
  /** Figma `Placeholder`. */
  placeholder: string;
  /** Accessible name of the text box (e.g. “Message Moca Studio”). */
  label: string;
  /** Accessible name of the send button. */
  sendLabel: string;
  /** Shows the attach button (Icon/Plus) only when given. */
  onAttach?: () => void;
  attachLabel?: string;
  /** Shows the microphone button only when given. */
  onMic?: () => void;
  micLabel?: string;
  /** The hint under the composer (e.g. “↵ to send · 1–9 to pick an answer”); describes the box. */
  hint?: string;
  disabled?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  className?: string;
}

/** *Composer* (library 70:1268): the glass message pill under a conversation. */
export function Composer({
  value,
  onChange,
  onSubmit,
  placeholder,
  label,
  sendLabel,
  onAttach,
  attachLabel,
  onMic,
  micLabel,
  hint,
  disabled,
  inputRef,
  className,
}: Readonly<ComposerProps>): React.JSX.Element {
  const hintId = useId();
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = value.trim();
    if (text !== "" && disabled !== true) onSubmit(text);
  };
  return (
    <div className={cx("dw-composer", className)}>
      <form
        className="dw-composer__field"
        onSubmit={submit}
        data-disabled={disabled === true ? true : undefined}
      >
        {onAttach !== undefined && (
          <button
            type="button"
            className="dw-composer__attach"
            aria-label={attachLabel}
            disabled={disabled}
            onClick={onAttach}
          >
            <Icon name="Plus" size={18} />
          </button>
        )}
        <input
          ref={inputRef}
          className="dw-composer__input"
          type="text"
          dir="auto"
          value={value}
          placeholder={placeholder}
          aria-label={label}
          aria-describedby={hint === undefined ? undefined : hintId}
          disabled={disabled}
          onChange={(event) => {
            onChange(event.currentTarget.value);
          }}
        />
        {onMic !== undefined && (
          <button
            type="button"
            className="dw-composer__mic"
            aria-label={micLabel}
            disabled={disabled}
            onClick={onMic}
          >
            <Icon name="Mic" size={18} />
          </button>
        )}
        <button
          type="submit"
          className="dw-composer__send"
          aria-label={sendLabel}
          disabled={disabled}
        >
          <Icon name="Arrow Up" size={18} />
        </button>
      </form>
      {hint !== undefined && (
        <p id={hintId} className="dw-composer__hint">
          {hint}
        </p>
      )}
    </div>
  );
}
