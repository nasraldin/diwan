import "@xterm/xterm/css/xterm.css";

import type { RunEvent } from "@diwan/contracts";
import { Terminal } from "@diwan/ui";
import { Terminal as XTerm } from "@xterm/xterm";
import { useEffect, useRef } from "react";

import { NO_WRAP, transcript } from "./transcript.js";

/** A token's value in this theme, for xterm's canvas (it cannot read CSS variables itself). */
function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export interface TerminalViewProps {
  events: readonly RunEvent[];
  live: boolean;
  status: string;
  /** Show only the last lines (the failed state's log tail). */
  tail?: number;
}

/** *Terminal* with xterm.js inside: read-only, left to right in Arabic too. */
export function TerminalView({ events, live, status, tail }: TerminalViewProps): React.JSX.Element {
  const host = useRef<HTMLDivElement>(null);
  const term = useRef<XTerm | null>(null);
  const written = useRef(0);
  useEffect(() => {
    if (host.current === null) return;
    const xterm = new XTerm({
      disableStdin: true,
      convertEol: true,
      cursorBlink: false,
      cursorStyle: "bar",
      cursorInactiveStyle: "none",
      fontFamily: '"Geist Mono", ui-monospace, monospace',
      fontSize: 12,
      lineHeight: 1.5,
      rows: 10,
      theme: {
        background: token("--dw-ink-950"),
        foreground: token("--dw-ink-300"),
        cyan: token("--dw-lapis-300"),
        green: token("--dw-emerald-300"),
        red: token("--dw-rose-300"),
        cursor: token("--dw-ink-950"),
      },
    });
    xterm.open(host.current);
    xterm.write(NO_WRAP);
    term.current = xterm;
    written.current = 0;
    return () => {
      xterm.dispose();
      term.current = null;
    };
  }, []);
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
  }, [events, tail]);
  return (
    <Terminal state={live ? "Live" : "Read-only"} status={status}>
      <div ref={host} className="dw-xterm" />
    </Terminal>
  );
}
