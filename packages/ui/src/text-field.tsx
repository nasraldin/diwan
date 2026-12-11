import {
  cloneElement,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type TextareaHTMLAttributes,
  forwardRef,
  useId,
} from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";

interface FieldAppearance {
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

export interface TextFieldProps
  extends FieldAppearance, Omit<InputHTMLAttributes<HTMLInputElement>, "children"> {}

export interface TextAreaProps
  extends FieldAppearance, Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "children"> {}

type ControlAttributes = Pick<
  InputHTMLAttributes<HTMLInputElement>,
  "id" | "className" | "disabled" | "aria-invalid" | "aria-busy" | "aria-describedby"
>;

interface FieldFrameProps extends FieldAppearance {
  id?: string | undefined;
  className?: string | undefined;
  disabled?: boolean | undefined;
  multiline?: boolean;
  control: ReactElement<ControlAttributes>;
}

function FieldFrame({
  label,
  error,
  helper,
  status,
  trailing,
  className,
  id,
  disabled,
  multiline = false,
  control,
}: Readonly<FieldFrameProps>): React.JSX.Element {
  const generated = useId();
  const inputId = id ?? generated;
  const noteId = `${inputId}-note`;
  const note = error ?? helper;
  const description = [note === undefined ? undefined : noteId, control.props["aria-describedby"]]
    .filter(Boolean)
    .join(" ");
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
      data-multiline={multiline || undefined}
    >
      <label className="dw-text-field__label" htmlFor={inputId}>
        {label}
      </label>
      <div className="dw-text-field__field">
        {cloneElement(control, {
          id: inputId,
          className: "dw-text-field__input",
          disabled,
          ...control.props,
          "aria-invalid": error === undefined ? control.props["aria-invalid"] : true,
          "aria-busy": shownStatus === "Validating" ? true : control.props["aria-busy"],
          "aria-describedby": description || undefined,
        })}
        {end !== undefined && <span className="dw-text-field__trailing">{end}</span>}
      </div>
      {note !== undefined && (
        <p id={noteId} className="dw-text-field__note">
          {note}
        </p>
      )}
    </div>
  );
}

/** *Text Field* (42:104), with an optional helper, validation state or trailing control. */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, error, helper, status, trailing, className, id, disabled, ...rest },
  ref,
) {
  return (
    <FieldFrame
      label={label}
      error={error}
      helper={helper}
      status={status}
      trailing={trailing}
      className={className}
      id={id}
      disabled={disabled}
      control={<input ref={ref} {...rest} />}
    />
  );
});

/** *Textarea* (81:949), the multiline form control with the same states as Text Field. */
export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { label, error, helper, status, trailing, className, id, disabled, rows = 2, ...rest },
  ref,
) {
  return (
    <FieldFrame
      label={label}
      error={error}
      helper={helper}
      status={status}
      trailing={trailing}
      className={className}
      id={id}
      disabled={disabled}
      multiline
      control={<textarea ref={ref} rows={rows} {...rest} />}
    />
  );
});
