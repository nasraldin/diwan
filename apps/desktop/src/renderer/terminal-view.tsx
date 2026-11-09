import "@xterm/xterm/css/xterm.css";

import type { RunEvent } from "@diwan/contracts";
import { Terminal } from "@diwan/ui";
import { Terminal as XTerm } from "@xterm/xterm";
import { useEffect, useRef } from "react";

/** ANSI styles for the transcript; colours come from the terminal theme below. */
const CYAN = "\x1b[36m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const DIM = "\x1b[2m";
const RESET = "\x1b[0m";

/**
 * The terminal transcript of a run, from its run events: each command with its result, each tool
 * call, and errors. Raw agent output stays on the machine in the run log (docs/03 §2.4); the
 * control plane only has the events.
 */
export function transcript(events: readonly RunEvent[]): string[] {
  const lines: string[] = [];
  for (const event of events) {
    switch (event.type) {
      case "command":
        lines.push(`${CYAN}$ ${event.payload.command}${RESET}`);
        if (event.payload.exitCode !== null) {
          lines.push(
            event.payload.exitCode === 0
              ? `${GREEN}  ✓ exit 0${RESET}`
              : `${RED}  ✗ exit ${String(event.payload.exitCode)}${RESET}`,
          );
        }
        break;
      case "tool_call":
        lines.push(`${DIM}› ${event.payload.tool}: ${event.payload.summary}${RESET}`);
        break;
      case "error":
        lines.push(`${RED}${event.payload.message}${RESET}`);
        break;
      case "started":
      case "activity":
      case "file_changed":
      case "question":
      case "usage":
      case "rate_limited":
      case "checkpoint":
      case "paused":
      case "finished":
        break;
    }
  }
  return lines;
}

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
    const lines = transcript(events);
    const shown = tail === undefined ? lines : lines.slice(-tail);
    if (tail !== undefined || shown.length < written.current) {
      xterm.reset();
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
