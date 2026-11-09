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
}: {
  flow: ReactNode;
  /** The Sign in screen, or null when the session is fine. */
  cover: ReactNode | null;
}): React.JSX.Element {
  const { t } = useT();
  const labelId = useId();
  const dialog = useRef<HTMLDivElement | null>(null);
  const open = cover !== null;
  useEffect(() => {
    if (!open) return;
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const first = dialog.current?.querySelector<HTMLElement>(
      "input, button:not([disabled]), [tabindex='0']",
    );
    (first ?? dialog.current)?.focus();
    return () => {
      returnTo?.focus();
    };
  }, [open]);
  return (
    <>
      <div className="dw-flow-host" inert={open} data-flow-blocked={open ? "" : undefined}>
        {flow}
      </div>
      {open && (
        <div
          ref={dialog}
          className="dw-flow-reauth"
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelId}
          tabIndex={-1}
        >
          <span id={labelId} className="dw-visually-hidden">
            {t("firstRun.sessionEnded")}
          </span>
          {cover}
        </div>
      )}
    </>
  );
}
