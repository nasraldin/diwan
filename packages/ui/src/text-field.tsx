import { type InputHTMLAttributes, forwardRef, useId } from "react";

import { cx } from "./cx.js";

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "children"> {
  label: string;
  /** Shown under the field; marks it invalid. */
  error?: string | undefined;
  /** A one-line helper under the field. */
  helper?: string | undefined;
}

/** *Text Field*: label, field, and an error or helper line. */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, error, helper, className, id, ...rest },
  ref,
) {
  const generated = useId();
  const inputId = id ?? generated;
  const noteId = `${inputId}-note`;
  const note = error ?? helper;
  return (
    <div className={cx("dw-text-field", className)} data-invalid={error !== undefined || undefined}>
      <label className="dw-text-field__label" htmlFor={inputId}>
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        className="dw-text-field__input"
        aria-invalid={error !== undefined || undefined}
        aria-describedby={note === undefined ? undefined : noteId}
        {...rest}
      />
      {note !== undefined && (
        <p id={noteId} className="dw-text-field__note">
          {note}
        </p>
      )}
    </div>
  );
});
