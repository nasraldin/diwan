import type { RunEvent } from "@diwan/contracts";

/** ANSI styles for the transcript; colours come from the terminal theme in terminal-view.tsx. */
const CYAN = "\x1b[36m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const DIM = "\x1b[2m";
const RESET = "\x1b[0m";

/**
 * The terminal transcript of a run, from its run events: each command with its result, each tool
 * call, and errors. Raw agent output stays on the machine in the run log (docs/03 §2.4); the
 * control plane only has the events. Every string from an event passes through {@link inertText}, so
 * the only escape sequences written are the fixed styles above.
 */
export function transcript(events: readonly RunEvent[]): string[] {
  const lines: string[] = [];
  for (const event of events) {
    switch (event.type) {
      case "command":
        lines.push(`${CYAN}$ ${inertText(event.payload.command)}${RESET}`);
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
          `${DIM}› ${inertText(event.payload.tool)}: ${inertText(event.payload.summary)}${RESET}`,
        );
        break;
      case "error":
        lines.push(`${RED}${inertText(event.payload.message)}${RESET}`);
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

/**
 * Code points xterm.js would act on instead of printing, or that hide or reorder text: C0 controls,
 * DEL, C1 controls (xterm.js reads U+009B as CSI and U+009D as OSC), the Unicode line and paragraph
 * separators, and bidi controls (xterm.js has no bidi, so they are invisible there and only good for
 * spoofing; the terminal is always left to right).
 */
const UNSAFE =
  // eslint-disable-next-line no-control-regex -- matching control characters is the point.
  /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;

/**
 * Text from the agent or its tools, made inert for the terminal: it cannot move the cursor, erase
 * or overwrite lines, start a new line, change styles, set the title, make links or reach the
 * clipboard. What it replaces stays visible, so the owner can see an attempt was made: a C0 control
 * becomes its Control Picture (`␛`, `␍`, `␊`, `␇`, `␈`, `␀`), DEL becomes `␡`, a tab a space, and
 * anything else from {@link UNSAFE} `U+FFFD` (`�`).
 */
export function inertText(text: string): string {
  return text.replace(UNSAFE, (char) => {
    const code = char.charCodeAt(0);
    if (code === 0x09) return " ";
    if (code < 0x20) return String.fromCharCode(0x2400 + code);
    if (code === 0x7f) return "\u2421";
    return "\ufffd";
  });
}
