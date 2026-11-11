/**
 * Recovery codes put on the clipboard (B1c *Copy*) do not stay there: after `ms` the clipboard
 * is cleared, but only if it still holds exactly what was copied, so anything the owner copied
 * since is left alone (docs/14 §3). Electron's clipboard (async in Electron 45) in the app; a
 * fake in tests.
 */
export interface ClipboardLike {
  writeText(text: string): Promise<void> | void;
  readText(): Promise<string> | string;
  clear(): Promise<void> | void;
}

/** Two minutes: time to paste into a password manager. */
export const CLIPBOARD_CLEAR_MS = 120_000;

export async function copyWithExpiry(
  clipboard: ClipboardLike,
  text: string,
  options: {
    ms?: number;
    schedule?: (run: () => void, ms: number) => unknown;
    onError?: (error: unknown) => void;
  } = {},
): Promise<void> {
  await clipboard.writeText(text);
  const clearIfUnchanged = async () => {
    if ((await clipboard.readText()) === text) await clipboard.clear();
  };
  (options.schedule ?? setTimeout)(() => {
    clearIfUnchanged().catch(options.onError ?? (() => undefined));
  }, options.ms ?? CLIPBOARD_CLEAR_MS);
}
