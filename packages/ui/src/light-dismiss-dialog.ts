import { type RefObject, useEffect, useRef } from "react";

/** Synchronizes a controlled modal with native Escape and backdrop dismissal requests. */
export function useLightDismissDialog(open: boolean): RefObject<HTMLDialogElement | null> {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || open === dialog.open) return;
    if (open) {
      dialog.closedBy = "any";
      dialog.showModal();
    } else {
      dialog.close();
    }
  }, [open]);
  return ref;
}
