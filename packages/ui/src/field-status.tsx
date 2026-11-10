import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";

export type FieldStatusState = "Checking" | "Success" | "Error" | "Taken";

export interface FieldStatusProps {
  /** Figma `State`. */
  state: FieldStatusState;
  message: string;
  /** For a field's `aria-describedby`. */
  id?: string | undefined;
  className?: string | undefined;
}

const ICON: Record<FieldStatusState, IconName> = {
  Checking: "Retry",
  Success: "Check",
  Error: "Alert",
  Taken: "Close",
};

/**
 * *Field Status* (82:1001): the result of checking what was typed (an address, a name). A polite
 * live region, so each new state is read out; Checking turns its icon (unless motion is reduced).
 */
export function FieldStatus({
  state,
  message,
  id,
  className,
}: FieldStatusProps): React.JSX.Element {
  return (
    <p
      id={id}
      role="status"
      className={cx("dw-field-status", className)}
      data-state={state.toLowerCase()}
    >
      <Icon className="dw-field-status__icon" name={ICON[state]} size={14} />
      <span>{message}</span>
    </p>
  );
}
