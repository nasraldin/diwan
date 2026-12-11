import type { OutputStream } from "../adapter.js";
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
 * Joins one stream's `cut` pieces back into whole lines for the run log. The runner redacts
 * each `RunContext.output` call on its own, so every write must hold a complete line: a secret
 * cut across two writes would leave fragments no redaction recognises (redact the whole text
 * first, then bound it, never the other way round). A cut line is written in one call once it
 * is complete (at the next whole line or the end of the stream), up to
 * {@link ASSEMBLED_LINE_MAX_CHARS}. Nothing of a longer line is written: it can't be redacted
 * whole within the bound, so the log gets only {@link omittedLine} in its place.
 */
export class LogJoiner {
  private buffer: string | undefined;
  /** Characters of a line being left out for its length, or undefined. */
  private omitting: number | undefined;

  /** Takes one piece; returns the log writes it completes, in order. */
  push(piece: OutputLine): readonly [first?: string, second?: string] {
    if (piece.cut !== true) {
      const [unfinished] = this.flush();
      return unfinished === undefined ? [piece.line] : [unfinished, piece.line];
    }
    if (this.omitting !== undefined) {
      this.omitting += piece.line.length;
      return [];
    }
    const text = (this.buffer ?? "") + piece.line;
    if (text.length > ASSEMBLED_LINE_MAX_CHARS) {
      this.buffer = undefined;
      this.omitting = text.length;
      return [];
    }
    this.buffer = text;
    return [];
  }

  /** The cut line still being joined (at a whole line or the end of the stream). */
  flush(): readonly [line?: string] {
    if (this.omitting !== undefined) {
      const length = this.omitting;
      this.omitting = undefined;
      return [omittedLine(length)];
    }
    const text = this.buffer;
    this.buffer = undefined;
    return text === undefined ? [] : [text];
  }
}

/** Records complete lines in order before handing each piece to the protocol parser. */
export async function* recordOutput(
  output: AsyncIterable<OutputLine>,
  write: (stream: OutputStream, line: string) => Promise<void>,
): AsyncGenerator<OutputLine> {
  const log = { stdout: new LogJoiner(), stderr: new LogJoiner() };
  for await (const piece of output) {
    const [first, second] = log[piece.stream].push(piece);
    if (first !== undefined) await write(piece.stream, first);
    if (second !== undefined) await write(piece.stream, second);
    yield piece;
  }
  const [stdout] = log.stdout.flush();
  if (stdout !== undefined) await write("stdout", stdout);
  const [stderr] = log.stderr.flush();
  if (stderr !== undefined) await write("stderr", stderr);
}

/** What the run log gets instead of a line longer than {@link ASSEMBLED_LINE_MAX_CHARS}. */
export function omittedLine(length: number): string {
  return `[Diwan left out a line of ${String(length)} characters: longer than the run log's limit of ${String(ASSEMBLED_LINE_MAX_CHARS)} characters per line]`;
}
