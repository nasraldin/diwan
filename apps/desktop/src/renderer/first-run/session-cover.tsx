import { type ReactNode, useEffect, useId, useRef } from "react";

import { useT } from "../i18n.js";

/**
 * The session ended during first run (idle lock, expiry): Sign in covers the flow, which keeps
 * its step (U4). The flow underneath is `inert` (no focus, hidden from screen readers) and its
 * window key handlers stand down (`data-flow-blocked`, see keys.ts `flowOwnsKey`); the cover is
 * a modal dialog that takes focus and gives it back when it closes (UI-N1).
 */
export function SessionCover({
  flow,
  cover,
}: Readonly<{
  flow: ReactNode;
  /** The Sign in screen, or null when the session is fine. */
  cover: ReactNode | null;
}>): React.JSX.Element {
  const { t } = useT();
  const labelId = useId();
  const dialog = useRef<HTMLDialogElement | null>(null);
  const open = cover !== null;
  // Where focus was in the flow: read before the cover makes the flow inert (by then focus has
  // already left for <body>), so it can go back there.
  const lastInFlow = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const remember = (event: FocusEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("dialog, [role='dialog']") === null) {
        lastInFlow.current = target;
      }
    };
    document.addEventListener("focusin", remember);
    return () => {
      document.removeEventListener("focusin", remember);
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    const returnTo = lastInFlow.current;
    const first = dialog.current?.querySelector<HTMLElement>(
      "input, button:not([disabled]), [tabindex='0']",
    );
    (first ?? dialog.current)?.focus();
    return () => {
      // After the cover is gone the flow is no longer inert, so the element can take focus.
      queueMicrotask(() => {
        if (returnTo?.isConnected === true) returnTo.focus();
      });
    };
  }, [open]);
  return (
    <>
      <div className="dw-flow-host" inert={open} data-flow-blocked={open ? "" : undefined}>
        {flow}
      </div>
      {open && (
        <dialog
          ref={dialog}
          className="dw-flow-reauth"
          open
          aria-modal="true"
          aria-labelledby={labelId}
          tabIndex={-1}
        >
          <span id={labelId} className="dw-visually-hidden">
            {t("firstRun.sessionEnded")}
          </span>
          {cover}
        </dialog>
      )}
    </>
  );
}
