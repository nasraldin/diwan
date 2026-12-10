import { randomUUID } from "node:crypto";
import { open, readFile, rename } from "node:fs/promises";
import { join } from "node:path";

import { Locale } from "@diwan/contracts";

import {
  Connection,
  DEFAULT_UI_PREFERENCES,
  FirstRunProgress,
  FlowLayout,
  Preferences,
  type UiPreferencesPatch,
  UiPreferences as UiPreferencesSchema,
} from "./preferences-schema.js";

export {
  Connection,
  DEFAULT_UI_PREFERENCES,
  FirstRunProgress,
  FlowLayout,
  Preferences,
  UiPreferences,
  UiPreferencesPatch,
} from "./preferences-schema.js";

/** The first language: the Mac's own when it prefers Arabic, otherwise English. */
export function defaultLocale(systemLanguages: readonly string[]): Locale {
  const first = systemLanguages[0]?.toLowerCase() ?? "";
  return first === "ar" || first.startsWith("ar-") ? "ar" : "en";
}

export class PreferencesStore {
  readonly file: string;
  private current: Preferences | null = null;
  private readonly systemLanguages: readonly string[];
  private writing: Promise<void> = Promise.resolve();

  constructor(dataDir: string, systemLanguages: readonly string[]) {
    this.file = join(dataDir, "preferences.json");
    this.systemLanguages = systemLanguages;
  }

  /** The saved preferences; defaults when there is no file. A damaged file is replaced by defaults. */
  async get(): Promise<Preferences> {
    if (this.current !== null) return this.current;
    const text = await readFile(this.file, "utf8").catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    });
    let parsed: Preferences | null = null;
    if (text !== null) {
      try {
        const result = Preferences.safeParse(JSON.parse(text));
        parsed = result.success ? result.data : null;
      } catch {
        parsed = null;
      }
    }
    this.current = parsed ?? {
      version: 1,
      locale: defaultLocale(this.systemLanguages),
      connection: null,
      layout: "conversation",
      firstRun: null,
    };
    return this.current;
  }

  /** Saves the UI language (atomically: a crash never leaves half a file). */
  async setLocale(locale: Locale): Promise<Preferences> {
    return this.update({ locale: Locale.parse(locale) });
  }

  /** Saves where Diwan runs (A2). */
  async setConnection(connection: Connection | null): Promise<Preferences> {
    return this.update({ connection: connection === null ? null : Connection.parse(connection) });
  }

  /** Saves the first-run layout the owner picked in the toolbar. */
  async setLayout(layout: FlowLayout): Promise<Preferences> {
    return this.update({ layout: FlowLayout.parse(layout) });
  }

  /** Records how far first run got (null: done). */
  async setFirstRunProgress(progress: FirstRunProgress | null): Promise<Preferences> {
    return this.update({ firstRun: progress === null ? null : FirstRunProgress.parse(progress) });
  }

  /** Saves per-device UI appearance and toolbar preferences. */
  async setUiPreferences(patch: UiPreferencesPatch): Promise<Preferences> {
    const current = await this.get();
    const cleanPatch = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    ) as UiPreferencesPatch;
    const merged = UiPreferencesSchema.parse({
      ...DEFAULT_UI_PREFERENCES,
      ...current.ui,
      ...cleanPatch,
    });
    return this.update({ ui: merged });
  }

  private async update(change: Partial<Preferences>): Promise<Preferences> {
    const next: Preferences = { ...(await this.get()), ...change };
    this.current = next;
    const write = async () => {
      const temporary = `${this.file}.${randomUUID()}.tmp`;
      // fsync before the rename: a crash leaves the old file or the new one, never a torn one.
      const handle = await open(temporary, "w", 0o600);
      try {
        await handle.writeFile(`${JSON.stringify(next, null, 2)}\n`);
        await handle.sync();
      } finally {
        await handle.close();
      }
      await rename(temporary, this.file);
    };
    this.writing = this.writing.then(write, write);
    await this.writing;
    return next;
  }
}
