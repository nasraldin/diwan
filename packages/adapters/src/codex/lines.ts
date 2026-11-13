import type { OutputLine } from "../process.js";

/**
 * Longest JSONL line the adapter puts back together from `cut` pieces (8 Mi characters, eight
 * pieces). Longer events (a command that printed megabytes) are skipped: their text is still in
 * the run log, and nothing the adapter needs from Codex (turn ends, usage, the final message,
 * limits) comes in a line that long.
 */
export const JSONL_LINE_MAX_CHARS = 8 * 1024 * 1024;

const QUOTE = 0x22;
const BACKSLASH = 0x5c;
const OPEN_BRACE = 0x7b;
const CLOSE_BRACE = 0x7d;
const OPEN_BRACKET = 0x5b;
const CLOSE_BRACKET = 0x5d;

/** One stdout line, whole again, or a note that a line was too long to keep. */
export type JsonlLine = { kind: "line"; text: string } | { kind: "skipped"; chars: number };

/**
 * Puts stdout lines that `AgentProcess` cut into pieces back together, with bounded memory.
 *
 * Every piece of a cut line, the last one included, is marked `cut`, and a piece's length does
 * not say whether it is the last (a full read-ahead buffer cuts early). Codex prints exactly one
 * JSON object per line, so the line ends where the object closes: a small scanner follows
 * strings, escapes and nesting across pieces and finds that point without holding the text.
 */
export class JsonlAssembler {
  private parts: string[] = [];
  private chars = 0;
  private open = false;
  private depth = 0;
  private inString = false;
  private escaped = false;

  /** Feeds one output line or piece; returns the lines it completes, in order. */
  push(piece: OutputLine): JsonlLine[] {
    if (piece.cut !== true) {
      // A whole line. A cut line whose newline fell exactly on a piece boundary has no last
      // piece, so anything still open ended there.
      const done = this.open ? [this.finish()] : [];
      done.push({ kind: "line", text: piece.line });
      return done;
    }
    if (piece.line === "") return [];
    if (!this.open) this.begin();
    const end = this.scan(piece.line);
    // Codex prints nothing after the closing brace; anything there would not be JSON anyway.
    this.keep(end === -1 ? piece.line : piece.line.slice(0, end + 1));
    return end === -1 ? [] : [this.finish()];
  }

  /** A cut line still open when the stream ended. */
  flush(): JsonlLine[] {
    return this.open ? [this.finish()] : [];
  }

  private begin(): void {
    this.open = true;
    this.parts = [];
    this.chars = 0;
    this.depth = 0;
    this.inString = false;
    this.escaped = false;
  }

  private keep(text: string): void {
    this.chars += text.length;
    if (this.chars <= JSONL_LINE_MAX_CHARS) this.parts.push(text);
    else this.parts = [];
  }

  private finish(): JsonlLine {
    this.open = false;
    const result: JsonlLine =
      this.chars <= JSONL_LINE_MAX_CHARS
        ? { kind: "line", text: this.parts.join("") }
        : { kind: "skipped", chars: this.chars };
    this.parts = [];
    this.chars = 0;
    return result;
  }

  /** Index of the character that closes the top-level object, or -1 when it is not in `text`. */
  private scan(text: string): number {
    for (let index = 0; index < text.length; index += 1) {
      const char = text.codePointAt(index) ?? 0;
      if (this.inString) {
        if (this.escaped) this.escaped = false;
        else if (char === BACKSLASH) this.escaped = true;
        else if (char === QUOTE) this.inString = false;
      } else if (char === QUOTE) {
        this.inString = true;
      } else if (char === OPEN_BRACE || char === OPEN_BRACKET) {
        this.depth += 1;
      } else if (char === CLOSE_BRACE || char === CLOSE_BRACKET) {
        this.depth -= 1;
        if (this.depth <= 0) return index;
      }
    }
    return -1;
  }
}
