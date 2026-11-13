import { useEffect, useRef } from "react";

/**
 * Keyboard paths of the first run (S12): ↵ / ⌘↵ for the Prominent action and digits for the
 * choices that show a key hint. Handled on the window so they work wherever focus is, except
 * where the key already means something (typing in a field, pressing a focused button).
 */

/** Whether the key event lands where the owner is typing (a text field or editable area). */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) {
    return !["radio", "checkbox", "button", "submit", "reset"].includes(target.type);
  }
  return false;
}

/** Whether the target handles ↵ itself (a button, link or summary): the window leaves it alone. */
export function handlesEnter(target: EventTarget | null): boolean {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) return false;
  return target.closest("button, a[href], summary, [role='button'], [role='menuitem']") !== null;
}

/** What a key press asks for: ⌘↵ (or Ctrl↵), a plain ↵, a digit 1–9, or nothing we handle. */
export type FlowKey = { kind: "submit" } | { kind: "enter" } | { kind: "digit"; digit: number };

/** Reads a key event as a first-run shortcut, or null. Pure apart from reading the event. */
export function flowKey(event: {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean;
  target: EventTarget | null;
}): FlowKey | null {
  if (event.isComposing === true || event.altKey) return null;
  if (event.key === "Enter") {
    if (event.metaKey || event.ctrlKey) return { kind: "submit" };
    if (event.shiftKey || isTypingTarget(event.target) || handlesEnter(event.target)) return null;
    return { kind: "enter" };
  }
  if (event.metaKey || event.ctrlKey || event.shiftKey) return null;
  if (/^[1-9]$/u.test(event.key) && !isTypingTarget(event.target)) {
    return { kind: "digit", digit: Number(event.key) };
  }
  return null;
}

/**
 * Whether a key press belongs to the first run: not while the session-ended cover is up
 * (`inert` hides the flow from focus and screen readers, but not from window listeners), and
 * never for a key pressed inside another layer such as that cover (UI-N1).
 */
export function flowOwnsKey(event: KeyboardEvent): boolean {
  if (typeof document === "undefined") return true;
  if (document.querySelector("[data-flow-blocked]") !== null) return false;
  const target = event.target;
  return !(target instanceof Element) || target.closest("dialog, [role='dialog']") === null;
}

/** Calls `handler` for each first-run shortcut pressed while the component is shown. */
export function useFlowKeys(handler: (key: FlowKey, event: KeyboardEvent) => void): void {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !flowOwnsKey(event)) return;
      const key = flowKey(event);
      if (key !== null) latest.current(key, event);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);
}
