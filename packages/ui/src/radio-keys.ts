import type { KeyboardEvent } from "react";

const KEYS = new Set(["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "Home", "End"]);

/**
 * The option an arrow, Home or End key moves to in a one-tab-stop radio group (ARIA radio group
 * pattern): ↓ and the reading direction's forward arrow go to the next option, wrapping round.
 * Null for any other key. Pure, for the switches' tests.
 */
export function nextRadioOption<T>(
  options: readonly T[],
  value: T,
  key: string,
  rtl: boolean,
): T | null {
  if (!KEYS.has(key)) return null;
  const index = options.indexOf(value);
  const forward = key === "ArrowDown" || key === (rtl ? "ArrowLeft" : "ArrowRight");
  let next: number;
  if (key === "Home") next = 0;
  else if (key === "End") next = options.length - 1;
  else next = (index + (forward ? 1 : -1) + options.length) % options.length;
  return options[next] ?? null;
}

/**
 * The keydown handler of a radio group of buttons (Layout Switch, Language Switch): moves the
 * choice and the focus to the option each button marks with `data-value`.
 */
export function radioGroupKeyDown<T extends string>(
  options: readonly T[],
  value: T,
  onChange: (value: T) => void,
): (event: KeyboardEvent<HTMLElement>) => void {
  return (event) => {
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const option = nextRadioOption(options, value, event.key, rtl);
    if (option === null) return;
    event.preventDefault();
    if (option === value) return;
    onChange(option);
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-value="${option}"]`)?.focus();
  };
}
