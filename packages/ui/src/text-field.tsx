import { type InputHTMLAttributes, type ReactNode, forwardRef, useId } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "children"> {
  label: string;
  /** Shown under the field; marks it invalid (Figma `State=Error`). */
  error?: string | undefined;
  /** A one-line helper under the field (in the success colour when `status` is Success). */
  helper?: string | undefined;
  /**
   * Figma `State=Validating` (a turning Icon/Retry, `aria-busy`) or `State=Success` (Icon/Check and
   * a green stroke). `error` wins over both.
   */
  status?: "Validating" | "Success" | undefined;
  /**
   * Figma `Trailing icon`: an element at the end of the field, e.g. the password reveal button.
   * Replaces the status icon.
   */
  trailing?: ReactNode;
}

/**
 * *Text Field* (42:104): label, field and an error or helper line. Default, Focus and Filled come
 * from the input itself; Disabled from `disabled`.
 */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, error, helper, status, trailing, className, id, disabled, ...rest },
  ref,
) {
  const generated = useId();
  const inputId = id ?? generated;
  const noteId = `${inputId}-note`;
  const note = error ?? helper;
  const shownStatus = error === undefined ? status : undefined;
  let statusIcon: ReactNode | undefined;
  if (shownStatus === "Validating") {
    statusIcon = <Icon className="dw-text-field__spinner" name="Retry" size={16} />;
  } else if (shownStatus === "Success") {
    statusIcon = <Icon name="Check" size={16} />;
  }
  const end = trailing ?? statusIcon;
  return (
    <div
      className={cx("dw-text-field", className)}
      data-invalid={error !== undefined || undefined}
      data-status={shownStatus?.toLowerCase()}
      data-disabled={disabled === true || undefined}
    >
      <label className="dw-text-field__label" htmlFor={inputId}>
        {label}
      </label>
      <div className="dw-text-field__field">
        <input
          ref={ref}
          id={inputId}
          className="dw-text-field__input"
          disabled={disabled}
          aria-invalid={error !== undefined || undefined}
          aria-busy={shownStatus === "Validating" || undefined}
          aria-describedby={note === undefined ? undefined : noteId}
          {...rest}
        />
        {end !== undefined && <span className="dw-text-field__trailing">{end}</span>}
      </div>
      {note !== undefined && (
        <p id={noteId} className="dw-text-field__note">
          {note}
        </p>
      )}
    </div>
  );
});
