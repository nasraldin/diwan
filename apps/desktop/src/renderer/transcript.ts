import type { RunEvent } from "@diwan/contracts";

import { fitRow, inertText } from "./agent-text.js";

/** ANSI styles for the transcript; colours come from the terminal theme in terminal-view.tsx. */
const CYAN = "\x1b[36m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const DIM = "\x1b[2m";
const RESET = "\x1b[0m";
/** Auto-wrap off (DECAWM): a line longer than its row is cut at the edge, never carried onto the next. */
export const NO_WRAP = "\x1b[?7l";

/**
 * The terminal transcript of a run, from its run events: each command with its result, each tool
 * call, and errors. Raw agent output stays on the machine in the run log (docs/03 §2.4); the
 * control plane only has the events. Every string from an event passes through {@link inertText}, so
 * the only escape sequences written are the fixed styles above, and each line is cut to fit one row
 * of `columns` cells ({@link fitRow}).
 */
export function transcript(events: readonly RunEvent[], columns: number): string[] {
  const row = (style: string, text: string) => `${style}${fitRow(text, columns)}${RESET}`;
  const lines: string[] = [];
  for (const event of events) {
    switch (event.type) {
      case "command":
        lines.push(row(CYAN, `$ ${inertText(event.payload.command)}`));
        if (event.payload.exitCode !== null) {
          lines.push(
            event.payload.exitCode === 0
              ? `${GREEN}  ✓ exit 0${RESET}`
              : `${RED}  ✗ exit ${String(event.payload.exitCode)}${RESET}`,
          );
        }
        break;
      case "tool_call":
        lines.push(
          row(DIM, `› ${inertText(event.payload.tool)}: ${inertText(event.payload.summary)}`),
        );
        break;
      case "error":
        lines.push(row(RED, inertText(event.payload.message)));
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
