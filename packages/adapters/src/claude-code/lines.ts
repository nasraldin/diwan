import { OUTPUT_LINE_MAX_CHARS, type OutputLine } from "../process.js";

/**
 * Longest stream-json line put back together from `cut` pieces (16 Mi characters). Claude Code
 * prints whole messages per line and a tool result can carry a file's contents, so a line can
 * be far longer than AgentProcess's 1 Mi line limit. Longer lines are dropped, so one huge
 * message can never hold more than this much memory.
 */
export const ASSEMBLED_LINE_MAX_CHARS = 16 * 1024 * 1024;

/** One stdout line: its text, and its JSON value when reassembly already parsed it. */
export interface AssembledLine {
  text: string;
  /** Present when the line was put back together from pieces (it was parsed to find its end). */
  value?: unknown;
}

/**
 * Puts stdout lines that AgentProcess handed out in `cut` pieces back together.
 *
 * A cut line's pieces are all marked `cut`, but its end is not: a line whose length is an exact
 * multiple of the limit has no shorter tail, and pieces cut under buffer pressure can be any
 * length. Every stream-json line is one JSON object, so the line is complete as soon as the
 * pieces so far parse (tried only when they end in `}`), or when the next whole line arrives.
 */
export class LineAssembler {
  private buffer: string | undefined;
  /** Inside a line that was too long: its pieces are skipped. */
  private dropping = false;
  /** Lines dropped for being longer than {@link ASSEMBLED_LINE_MAX_CHARS}. */
  dropped = 0;

  /** Takes one stdout piece; returns the lines it completes, in order. */
  push(piece: OutputLine): AssembledLine[] {
    if (piece.cut !== true) {
      const done = this.flush();
      this.dropping = false;
      done.push({ text: piece.line });
      return done;
    }
    if (this.dropping) {
      // A piece shorter than the limit is (usually) the tail of the dropped line.
      if (piece.line.length < OUTPUT_LINE_MAX_CHARS) this.dropping = false;
      return [];
    }
    const text = (this.buffer ?? "") + piece.line;
    if (text.length > ASSEMBLED_LINE_MAX_CHARS) {
      this.buffer = undefined;
      this.dropped += 1;
      this.dropping = piece.line.length >= OUTPUT_LINE_MAX_CHARS;
      return [];
    }
    if (text.trimEnd().endsWith("}")) {
      try {
        const value: unknown = JSON.parse(text);
        this.buffer = undefined;
        return [{ text, value }];
      } catch {
        // Not complete yet (a `}` inside a string): keep collecting.
      }
    }
    this.buffer = text;
    return [];
  }

  /** The line still being put together, when the stream ends or a whole line follows it. */
  flush(): AssembledLine[] {
    const text = this.buffer;
    this.buffer = undefined;
    return text === undefined ? [] : [{ text }];
  }
}

/**
 * Longest secret the run log is guaranteed to redact even inside a line too long to log in one
 * piece (64 Ki characters; API keys and tokens are a few hundred at most). See {@link LogJoiner}.
 */
export const LOG_OVERLAP_CHARS = 64 * 1024;

/**
 * Joins one stream's `cut` pieces back into whole lines for the run log. The runner redacts
 * every `RunContext.output` call on its own, so a secret split across two calls would survive
 * as two harmless-looking halves: a cut line is written in one call once it is complete (the
 * next whole line or the end of the stream), up to {@link ASSEMBLED_LINE_MAX_CHARS}. A longer
 * line is written in chunks that repeat the last {@link LOG_OVERLAP_CHARS} characters of the
 * previous chunk, so any secret up to that length is whole in at least one call.
 */
export class LogJoiner {
  private buffer: string | undefined;

  /** Takes one piece; returns the log writes it completes, in order. */
  push(piece: OutputLine): string[] {
    if (piece.cut !== true) {
      const done = this.flush();
      done.push(piece.line);
      return done;
    }
    this.buffer = (this.buffer ?? "") + piece.line;
    if (this.buffer.length <= ASSEMBLED_LINE_MAX_CHARS) return [];
    const chunk = this.buffer;
    this.buffer = chunk.slice(-LOG_OVERLAP_CHARS);
    return [chunk];
  }

  /** The cut line still being joined (at a whole line or the end of the stream). */
  flush(): string[] {
    const text = this.buffer;
    this.buffer = undefined;
    return text === undefined ? [] : [text];
  }
}
