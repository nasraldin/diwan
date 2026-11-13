import { cx } from "./cx.js";
import { Icon } from "./icon.js";

export interface ChipProps {
  /**
   * Figma `Type`: Suggested (an offer; pressing adds it), Added (chosen; accent, removable),
   * Context (a path or identifier in mono, removable).
   */
  type: "Suggested" | "Added" | "Context";
  label: string;
  /** Suggested: adds the suggestion. */
  onAdd?: (() => void) | undefined;
  /** Added and Context: removes it. Shows the × button. */
  onRemove?: (() => void) | undefined;
  /** Accessible name of the × button, e.g. “Remove Home”. */
  removeLabel?: string | undefined;
  /** Figma `State=Disabled`. */
  disabled?: boolean | undefined;
  className?: string | undefined;
}

/**
 * *Chip* (81:1007): the form chip, e.g. workspace-name suggestions. A Suggested chip is one button;
 * an Added or Context chip is its label plus a separate × button.
 */
export function Chip({
  type,
  label,
  onAdd,
  onRemove,
  removeLabel,
  disabled,
  className,
}: Readonly<ChipProps>): React.JSX.Element {
  if (type === "Suggested") {
    return (
      <button
        type="button"
        className={cx("dw-chip", className)}
        data-type="suggested"
        disabled={disabled}
        onClick={onAdd}
      >
        <Icon name="Plus" size={14} />
        <bdi>{label}</bdi>
      </button>
    );
  }
  return (
    <span
      className={cx("dw-chip", className)}
      data-type={type.toLowerCase()}
      data-disabled={disabled === true || undefined}
    >
      {type === "Context" && <Icon name="Folder" size={14} />}
      <bdi>{label}</bdi>
      {onRemove !== undefined && (
        <button
          type="button"
          className="dw-chip__remove"
          aria-label={removeLabel}
          disabled={disabled}
          onClick={onRemove}
        >
          <Icon name="Close" size={12} />
        </button>
      )}
    </span>
  );
}
