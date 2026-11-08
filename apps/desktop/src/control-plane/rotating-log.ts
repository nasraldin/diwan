import { closeSync, existsSync, fstatSync, openSync, renameSync, rmSync, writeSync } from "node:fs";

export interface RotatingLogOptions {
  /** Rotate once the file reaches this size. 10 MB by default. */
  maxBytes?: number;
  /** Rotated files kept (`name.1` newest … `name.N` oldest). 3 by default. */
  keep?: number;
}

/**
 * A size-bounded log file: `name`, then `name.1` … `name.<keep>`; the oldest is dropped, so
 * the logs never take more than `maxBytes × (keep + 1)`. Writes are synchronous, so nothing is
 * lost when the process exits. Usable as a pino destination (`write(string)`).
 */
export class RotatingLog {
  readonly path: string;
  private readonly maxBytes: number;
  private readonly keep: number;
  private fd: number | null;
  private closed = false;
  private size: number;

  constructor(path: string, options: RotatingLogOptions = {}) {
    this.path = path;
    this.maxBytes = options.maxBytes ?? 10 * 1024 * 1024;
    this.keep = options.keep ?? 3;
    this.fd = openSync(path, "a", 0o600);
    this.size = fstatSync(this.fd).size;
  }

  /**
   * Appends `chunk`. Never throws: on a full or failing disk the line is dropped (false), because
   * a log write must not take down the supervisor that called it.
   */
  write(chunk: string | Buffer): boolean {
    if (this.closed) return false;
    try {
      const bytes = typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk;
      // After a failed rotation there is no descriptor: open the file again (the disk may be back).
      const current = this.fd ?? this.reopen();
      const fd =
        this.size > 0 && this.size + bytes.length > this.maxBytes ? this.rotate() : current;
      writeSync(fd, bytes);
      this.size += bytes.length;
      return true;
    } catch {
      return false;
    }
  }

  /** Closes the file for good. Idempotent, and never throws. */
  close(): void {
    this.closed = true;
    this.forget();
  }

  /** Closes the descriptor and forgets it first: its number can then go to another file. */
  private forget(): void {
    const fd = this.fd;
    // Forget the descriptor first: once closed, its number can be reused by another file.
    this.fd = null;
    if (fd === null) return;
    try {
      closeSync(fd);
    } catch {
      // Already gone; nothing to release.
    }
  }

  /** Moves the files along and opens a new one; returns its descriptor. */
  private rotate(): number {
    // Closed and forgotten before anything can fail: a failed rotation leaves no stale
    // descriptor (whose number another file may get) for a later write or close() to hit.
    this.forget();
    rmSync(`${this.path}.${String(this.keep)}`, { force: true });
    for (let index = this.keep - 1; index >= 1; index -= 1) {
      const from = `${this.path}.${String(index)}`;
      if (existsSync(from)) renameSync(from, `${this.path}.${String(index + 1)}`);
    }
    if (this.keep >= 1) renameSync(this.path, `${this.path}.1`);
    else rmSync(this.path, { force: true });
    const fd = openSync(this.path, "a", 0o600);
    this.fd = fd;
    this.size = 0;
    return fd;
  }

  private reopen(): number {
    const fd = openSync(this.path, "a", 0o600);
    this.fd = fd;
    this.size = fstatSync(fd).size;
    return fd;
  }
}
