import { createHash, randomUUID } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import type { StreamCursor } from "@diwan/api-client/desktop";

const CursorSequence = z.int().nonnegative();
const CursorFile = z.discriminatedUnion("version", [
  z.object({ version: z.literal(1), serverUrl: z.string().min(1), seq: CursorSequence }),
  z.object({ version: z.literal(2), serverId: z.hash("sha256"), seq: CursorSequence }),
]);

function fingerprint(serverUrl: string): string {
  return createHash("sha256").update(serverUrl, "utf8").digest("hex");
}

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
      if (!saved.success) return null;
      const matches =
        saved.data.version === 1
          ? saved.data.serverUrl === serverUrl
          : saved.data.serverId === fingerprint(serverUrl);
      return matches ? saved.data.seq : null;
    } catch {
      return null;
    }
  }

  /** Written atomically, one write at a time. */
  save(serverUrl: string, seq: number): Promise<void> {
    const write = async () => {
      const payload = {
        version: 2,
        serverId: fingerprint(serverUrl),
        seq: CursorSequence.parse(seq),
      };
      const temporary = `${this.file}.${randomUUID()}.tmp`;
      await writeFile(temporary, `${JSON.stringify(payload)}\n`, {
        mode: 0o600,
        flag: "wx",
      });
      await rename(temporary, this.file);
    };
    this.writing = this.writing.then(write, write);
    return this.writing.catch(() => undefined);
  }
}
