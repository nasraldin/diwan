import { randomUUID } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import type { StreamCursor } from "./event-stream.js";

const CursorFile = z.object({
  version: z.literal(1),
  serverUrl: z.string().min(1),
  seq: z.int().nonnegative(),
});

/**
 * The event stream's last seen seq, in `<data folder>/event-cursor.json`, for one server: a
 * start reads only what it missed. Another server's cursor, or a damaged file, reads as none.
 */
export class FileStreamCursor implements StreamCursor {
  readonly file: string;
  private writing: Promise<void> = Promise.resolve();

  constructor(dataDir: string) {
    this.file = join(dataDir, "event-cursor.json");
  }

  async load(serverUrl: string): Promise<number | null> {
    const text = await readFile(this.file, "utf8").catch(() => null);
    if (text === null) return null;
    try {
      const saved = CursorFile.safeParse(JSON.parse(text));
      return saved.success && saved.data.serverUrl === serverUrl ? saved.data.seq : null;
    } catch {
      return null;
    }
  }

  /** Written atomically, one write at a time. */
  save(serverUrl: string, seq: number): Promise<void> {
    const write = async () => {
      const payload = CursorFile.parse({ version: 1, serverUrl, seq });
      const temporary = `${this.file}.${randomUUID()}.tmp`;
      await writeFile(temporary, `${JSON.stringify(payload)}\n`, {
        mode: 0o600,
      });
      await rename(temporary, this.file);
    };
    this.writing = this.writing.then(write, write);
    return this.writing.catch(() => undefined);
  }
}
