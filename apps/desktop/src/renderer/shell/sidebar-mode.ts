import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "studio.sidebar";
/** docs/12 §5.1 `layout/auto-collapse`: narrower than this, the sidebar collapses on its own. */
const NARROW = "(max-width: 1199px)";

function readChoice(): "Expanded" | "Collapsed" {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "collapsed" ? "Collapsed" : "Expanded";
  } catch {
    return "Expanded";
  }
}

/**
 * The mode the sidebar is drawn in. A narrow window ignores the remembered choice: the sidebar
 * is the collapsed rail, or the expanded overlay while that is open.
 */
export function drawnMode(input: {
  choice: "Expanded" | "Collapsed";
  narrow: boolean;
  overlay: boolean;
}): "Expanded" | "Collapsed" {
  if (!input.narrow) return input.choice;
  return input.overlay ? "Expanded" : "Collapsed";
}

/**
 * The sidebar's mode (docs/12 §5.1): the person's choice, remembered for the window; below
 * 1200 px it collapses on its own and the toggle opens it as an overlay instead.
 */
export function useSidebarMode(): {
  mode: "Expanded" | "Collapsed";
  overlay: boolean;
  toggle: () => void;
  closeOverlay: () => void;
} {
  const [choice, setChoice] = useState(readChoice);
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW).matches);
  const [overlay, setOverlay] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(NARROW);
    const onChange = () => {
      setNarrow(query.matches);
      setOverlay(false);
    };
    query.addEventListener("change", onChange);
    return () => {
      query.removeEventListener("change", onChange);
    };
  }, []);
  const toggle = useCallback(() => {
    if (window.matchMedia(NARROW).matches) {
      setOverlay((open) => !open);
      return;
    }
    setChoice((current) => {
      const next = current === "Expanded" ? "Collapsed" : "Expanded";
      try {
        window.localStorage.setItem(STORAGE_KEY, next.toLowerCase());
      } catch {
        // Storage can be unavailable; the choice still holds for this session.
      }
      return next;
    });
  }, []);
  // ⌘\ toggles the sidebar, in Arabic too.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey && event.key === "\\") {
        event.preventDefault();
        toggle();
      }
      if (event.key === "Escape") setOverlay(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [toggle]);
  const mode = drawnMode({ choice, narrow, overlay });
  return {
    mode,
    overlay: narrow && overlay,
    toggle,
    closeOverlay: () => {
      setOverlay(false);
    },
  };
}
