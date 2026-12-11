import { cx } from "./cx.js";
import { keyedItems } from "./keys.js";

export interface KbdProps {
  children: string;
  className?: string;
}

/** *Kbd* (library 7:90): keycap badge for shortcuts. Always isolated LTR mono. */
export function Kbd({ children, className }: Readonly<KbdProps>): React.JSX.Element {
  return (
    <kbd className={cx("dw-kbd", className)}>
      <bdi dir="ltr">{children}</bdi>
    </kbd>
  );
}

export interface KeyboardHintItem {
  readonly keys: readonly string[];
  readonly label: string;
}

export interface KeyboardHintRowProps {
  hints: readonly KeyboardHintItem[];
  withDivider?: boolean;
  className?: string;
}

/** *Keyboard Hint Row* (library 732:1109): up to 5 hints with keycaps at foot of palette or panel. */
export function KeyboardHintRow({
  hints,
  withDivider = true,
  className,
}: Readonly<KeyboardHintRowProps>): React.JSX.Element {
  return (
    <div className={cx("dw-kbd-hint-wrap", className)}>
      {withDivider && <div className="dw-divider" aria-hidden="true" />}
      <div className="dw-kbd-hint-row">
        {keyedItems(hints.slice(0, 5), (hint) => hint.label).map(({ item: hint, key }) => (
          <span key={key} className="dw-kbd-hint-row__item">
            <span className="dw-kbd-hint-row__keys">
              {keyedItems(hint.keys.slice(0, 3), (label) => label).map(({ item: label, key }) => (
                <Kbd key={key}>{label}</Kbd>
              ))}
            </span>
            <span className="dw-kbd-hint-row__label">{hint.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
