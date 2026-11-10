import { cx } from "./cx.js";

export type PasswordStrengthLevel = "Weak" | "Fair" | "Strong";

export interface PasswordStrengthProps {
  /** Figma `Strength`. */
  strength: PasswordStrengthLevel;
  /** What the strength means, e.g. “Weak · add more characters”. */
  label: string;
  /** For the password field's `aria-describedby`. */
  id?: string | undefined;
  className?: string | undefined;
}

/** Bars filled per strength, of four. */
const FILLED: Record<PasswordStrengthLevel, number> = { Weak: 1, Fair: 2, Strong: 4 };

/**
 * *Password Strength* (42:302): four bars and a label under the password field. The label is a
 * polite live region; the bars only repeat it.
 */
export function PasswordStrength({
  strength,
  label,
  id,
  className,
}: PasswordStrengthProps): React.JSX.Element {
  return (
    <div
      id={id}
      className={cx("dw-password-strength", className)}
      data-strength={strength.toLowerCase()}
    >
      <span className="dw-password-strength__bars" aria-hidden="true">
        {[0, 1, 2, 3].map((bar) => (
          <span
            key={bar}
            className="dw-password-strength__bar"
            data-filled={bar < FILLED[strength] || undefined}
          />
        ))}
      </span>
      <span role="status" className="dw-password-strength__label">
        {label}
      </span>
    </div>
  );
}
