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

/** *Language Switch*: EN | عربي. Switching applies the language and direction live. */
export function LanguageSwitch({
  value,
  onChange,
  label,
  className,
}: LanguageSwitchProps): React.JSX.Element {
  return (
    <div className={cx("dw-language-switch", className)} role="radiogroup" aria-label={label}>
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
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
