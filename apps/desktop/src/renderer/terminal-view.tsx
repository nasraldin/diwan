import "@xterm/xterm/css/xterm.css";

import type { RunEvent } from "@diwan/contracts";
import { Terminal } from "@diwan/ui";
import { Terminal as XTerm } from "@xterm/xterm";
import { useEffect, useRef, useState } from "react";

import { onThemeChange, terminalTheme } from "./terminal-theme.js";
import { NO_WRAP, transcript } from "./transcript.js";

/** A custom property's value in the theme in force, for xterm.js (it cannot read CSS variables itself). */
function property(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name);
}

function terminalFontFamily(): string {
  const value = property("--ds-font-default-terminal").trim();
  return value === ""
    ? '"IBM Plex Mono", ui-monospace, monospace'
    : `${value}, ui-monospace, monospace`;
}

/**
 * The terminal font chosen in Settings, once its bundled faces have loaded (null before).
 * xterm.js measures its cell size when the font is set and never again, so it must not get a font still loading.
 */
function useTerminalFont(): string | null {
  const [loaded, setLoaded] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    const load = () => {
      const family = terminalFontFamily();
      void document.fonts
        .load(`16px ${family}`)
        .catch(() => [])
        .then(() => {
          if (current) setLoaded(family);
        });
    };
    load();
    const stop = onThemeChange(load);
    return () => {
      current = false;
      stop();
    };
  }, []);
  return loaded;
}

export interface TerminalViewProps {
  events: readonly RunEvent[];
  live: boolean;
  status: string;
  /** Show only the last lines (the failed state's log tail). */
  tail?: number;
  /** Terminal font size (from device UI preferences). */
  fontSize?: number;
}

/** *Terminal* with xterm.js inside: read-only, in the app theme, left to right in Arabic too. */
export function TerminalView({
  events,
  live,
  status,
  tail,
  fontSize = 13,
}: Readonly<TerminalViewProps>): React.JSX.Element {
  const host = useRef<HTMLDivElement>(null);
  const term = useRef<XTerm | null>(null);
  const written = useRef(0);
  const fontFamily = useTerminalFont();
  const ready = fontFamily !== null;
  useEffect(() => {
    if (host.current === null || fontFamily === null) return;
    const xterm = new XTerm({
      disableStdin: true,
      convertEol: true,
      cursorBlink: false,
      cursorStyle: "bar",
      cursorInactiveStyle: "none",
      fontFamily,
      fontSize,
      lineHeight: 1.5,
      rows: 10,
      theme: terminalTheme(property),
    });
    xterm.open(host.current);
    xterm.write(NO_WRAP);
    term.current = xterm;
    written.current = 0;
    // The theme or the accent changed: recolour in place, the content stays.
    const stop = onThemeChange(() => {
      xterm.options.theme = terminalTheme(property);
    });
    return () => {
      stop();
      xterm.dispose();
      term.current = null;
    };
  }, [ready]);
  useEffect(() => {
    if (term.current !== null && fontFamily !== null) term.current.options.fontFamily = fontFamily;
  }, [fontFamily]);
  useEffect(() => {
    if (term.current !== null) term.current.options.fontSize = fontSize;
  }, [fontSize]);
  useEffect(() => {
    const xterm = term.current;
    if (xterm === null) return;
    const lines = transcript(events, xterm.cols);
    const shown = tail === undefined ? lines : lines.slice(-tail);
    if (tail !== undefined || shown.length < written.current) {
      xterm.reset();
      // A reset turns auto-wrap back on.
      xterm.write(NO_WRAP);
      written.current = 0;
    }
    for (const line of shown.slice(written.current)) xterm.writeln(line);
    written.current = shown.length;
  }, [events, tail, ready]);
  return (
    <Terminal state={live ? "Live" : "Read-only"} status={status}>
      <div ref={host} className="dw-xterm" />
    </Terminal>
  );
}
