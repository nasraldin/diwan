import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import { radioGroupKeyDown } from "./radio-keys.js";

/** How a flow is shown (glossary *Layout*, ADR-0011): Conversation or Step by step. */
export type FlowLayout = "conversation" | "step-by-step";

export interface LayoutSwitchProps {
  /** Figma `Selected`. */
  value: FlowLayout;
  onChange: (value: FlowLayout) => void;
  /** Accessible name of the group (e.g. “Layout”). */
  label: string;
  /** Visible option names, in the current language. */
  conversationLabel: string;
  stepByStepLabel: string;
  className?: string;
}

const ORDER: readonly FlowLayout[] = ["conversation", "step-by-step"];
const ICON = { conversation: "Message", "step-by-step": "List" } as const;

/**
 * *Layout Switch* (library 68:1289): Conversation | Step by step. A radio group like the
 * Language Switch: one tab stop (the chosen layout), arrow keys move the choice.
 */
export function LayoutSwitch({
  value,
  onChange,
  label,
  conversationLabel,
  stepByStepLabel,
  className,
}: Readonly<LayoutSwitchProps>): React.JSX.Element {
  const labels = { conversation: conversationLabel, "step-by-step": stepByStepLabel };
  const onKeyDown = radioGroupKeyDown(ORDER, value, onChange);
  return (
    <div
      className={cx("dw-layout-switch", className)}
      role="radiogroup"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      {ORDER.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={value === option}
          tabIndex={value === option ? 0 : -1}
          data-value={option}
          className="dw-layout-switch__option"
          onClick={() => {
            if (value !== option) onChange(option);
          }}
        >
          <Icon name={ICON[option]} size={16} />
          <span>{labels[option]}</span>
        </button>
      ))}
    </div>
  );
}
