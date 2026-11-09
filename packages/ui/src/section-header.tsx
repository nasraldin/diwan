import { cx } from "./cx.js";

export interface SectionHeaderProps {
  /** e.g. “Building” (shown upper case in Latin scripts). */
  label: string;
  /** Figma `Show action`: a text button at the end (e.g. “Reset to Balanced”). */
  action?: { label: string; onClick: () => void };
  /** Id of the label, for the section's `aria-labelledby`. */
  id?: string;
  /** Heading level. Default 3. */
  level?: 2 | 3 | 4;
  className?: string;
}

/** *Section Header* (library 70:1328): overline label over a group, with an optional action. */
export function SectionHeader({
  label,
  action,
  id,
  level = 3,
  className,
}: SectionHeaderProps): React.JSX.Element {
  const Heading = level === 2 ? "h2" : level === 3 ? "h3" : "h4";
  return (
    <div className={cx("dw-section-header", className)}>
      <Heading id={id} className="dw-section-header__label">
        {label}
      </Heading>
      {action !== undefined && (
        <button type="button" className="dw-section-header__action" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}
