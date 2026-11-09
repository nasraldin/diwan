import type { KeyboardEvent } from "react";

import { cx } from "./cx.js";

export interface LanguageSwitchProps {
  value: "en" | "ar";
  onChange: (value: "en" | "ar") => void;
  /** Accessible name of the group, in the current language. */
  label: string;
  className?: string;
}

/**
 * Each option names its language in that language (“EN”, «عربي»), on every screen, as in the
 * library: a switch to a language is written in that language (docs/19 §4).
 */
const OPTIONS = [
  { value: "en", label: "EN", lang: "en", dir: "ltr" },
  { value: "ar", label: "عربي", lang: "ar", dir: "rtl" },
] as const;

/**
 * *Language Switch*: EN | عربي. Switching applies the language and direction live. A radio group:
 * one tab stop (the chosen language), arrow keys move the choice (ARIA radio group pattern).
 */
export function LanguageSwitch({
  value,
  onChange,
  label,
  className,
}: LanguageSwitchProps): React.JSX.Element {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const index = OPTIONS.findIndex((option) => option.value === value);
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const forward = event.key === "ArrowDown" || event.key === (rtl ? "ArrowLeft" : "ArrowRight");
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? OPTIONS.length - 1
          : (index + (forward ? 1 : -1) + OPTIONS.length) % OPTIONS.length;
    const option = OPTIONS[next];
    if (option === undefined || option.value === value) return;
    onChange(option.value);
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-value="${option.value}"]`)?.focus();
  };
  return (
    <div
      className={cx("dw-language-switch", className)}
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
    >
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          tabIndex={value === option.value ? 0 : -1}
          data-value={option.value}
          lang={option.lang}
          dir={option.dir}
          className="dw-language-switch__option"
          onClick={() => {
            if (value !== option.value) onChange(option.value);
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
