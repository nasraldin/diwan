/**
 * Shared Motion presets for the desktop renderer. Every animation runs inside `<MotionConfig
 * reducedMotion="user">` in `main.tsx` so macOS Reduce Motion is respected automatically.
 */

/** Smooth macOS-like exponential ease-out curve. */
export const EASE_SMOOTH = [0.22, 1, 0.36, 1] as const;

/** Crisp spring for messages, buttons, badges and small state pops. */
export const SPRING_SNAPPY = {
  type: "spring",
  stiffness: 420,
  damping: 30,
  mass: 0.8,
} as const;

/** Soft spring for panels, progress fills and larger layout shifts. */
export const SPRING_GENTLE = {
  type: "spring",
  stiffness: 280,
  damping: 26,
  mass: 0.9,
} as const;

/** Playful bouncy spring for the Bloom brand mark and completion icons. */
export const SPRING_BOUNCY = {
  type: "spring",
  stiffness: 340,
  damping: 15,
  mass: 0.85,
} as const;

/** Soft crossfade used when swapping whole first-run screens (Welcome ↔ layout ↔ Skip). */
export const SCREEN_TRANSITION = {
  duration: 0.32,
  ease: EASE_SMOOTH,
} as const;

/** Directional step enter/exit inside Conversation panel and Step-by-step pages. */
export const STEP_TRANSITION = {
  type: "spring",
  stiffness: 320,
  damping: 32,
  mass: 0.85,
} as const;


/**
 * When the owner presses Enter inside a form field before the whole form is ready to submit,
 * advance focus to the next empty editable input inside `container` so Enter walks smoothly
 * through the fields until submission succeeds.
 */
export function focusNextEmptyInput(
  container: HTMLElement | null,
  current: EventTarget | null,
): boolean {
  if (container === null || !(current instanceof HTMLInputElement)) return false;
  const inputs = Array.from(
    container.querySelectorAll<HTMLInputElement>(
      'input:not(:disabled):not([type="hidden"]):not([type="radio"]):not([type="checkbox"]):not([type="button"]):not([type="submit"])',
    ),
  );
  const index = inputs.indexOf(current);
  if (index === -1) return false;
  const after = inputs.slice(index + 1);
  const next = after.find((input) => input.value.trim() === "") ?? after[0];
  if (next === undefined) return false;
  next.focus();
  return true;
}
