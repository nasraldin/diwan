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
    if (this.fd === null) return false;
    try {
      const bytes = typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk;
      const fd =
        this.size > 0 && this.size + bytes.length > this.maxBytes ? this.rotate() : this.fd;
      writeSync(fd, bytes);
      this.size += bytes.length;
      return true;
    } catch {
      return false;
    }
  }

  close(): void {
    if (this.fd === null) return;
    closeSync(this.fd);
    this.fd = null;
  }

  /** Moves the files along and opens a new one; returns its descriptor. */
  private rotate(): number {
    if (this.fd !== null) closeSync(this.fd);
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
}
