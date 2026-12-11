import { type KeyboardEventHandler, type Ref, useId } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";
import type { RadioItemProps } from "./radio-group.js";

export interface ChoiceCardProps<T extends string> extends RadioItemProps<T> {
  /** Figma `Icon`, drawn in the 44 px tile. */
  icon: IconName;
  title: string;
  description: string;
  /** Figma `Tag` (e.g. “Recommended”); shown when set. */
  tag?: string | undefined;
  /** Figma `Key`: the digit that picks this card (the parent handles the key). */
  shortcut?: string | undefined;
  inputRef?: Ref<HTMLInputElement>;
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>;
}

/**
 * *Choice Card* (50:185): a radio card. Selected = accent tint and a 2 px accent border. Put the
 * cards of one question in a {@link ChoiceCardGroup} with the same `name`.
 */
export function ChoiceCard<T extends string>({
  name,
  value,
  checked,
  onChange,
  disabled,
  className,
  icon,
  title,
  description,
  tag,
  shortcut,
  inputRef,
  onKeyDown,
}: Readonly<ChoiceCardProps<T>>): React.JSX.Element {
  const id = useId();
  return (
    <label
      className={cx("dw-choice-card", className)}
      data-selected={checked || undefined}
      data-disabled={disabled === true || undefined}
    >
      <input
        type="radio"
        className="dw-native-input"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        ref={inputRef}
        aria-describedby={`${id}-description`}
        onKeyDown={onKeyDown}
        onChange={() => {
          onChange(value);
        }}
      />
      <span className="dw-choice-card__top">
        <span className="dw-choice-card__tile">
          <Icon name={icon} size={24} />
        </span>
        <span className="dw-choice-card__spacer" />
        {shortcut !== undefined && (
          <span className="dw-choice-card__key" aria-hidden="true">
            {shortcut}
          </span>
        )}
        <span className="dw-choice-card__check" aria-hidden="true">
          {checked && <Icon name="Check" size={14} />}
        </span>
      </span>
      <span className="dw-choice-card__body">
        <span className="dw-choice-card__title-row">
          <span className="dw-choice-card__title">{title}</span>
          {tag !== undefined && <span className="dw-choice-card__tag">{tag}</span>}
        </span>
        <span id={`${id}-description`} className="dw-choice-card__description">
          {description}
        </span>
      </span>
    </label>
  );
}
