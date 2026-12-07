import { release, type } from "node:os";

/**
 * What *Copy version info* puts on the clipboard: one fact per line, like other professional
 * Electron apps. Only facts this process knows — no invented product lines.
 */
export interface AboutInfo {
  version: string;
  /** Git commit when known; omitted from the text when null. */
  commit: string | null;
  /** When this build was made; omitted from the text when null. */
  builtAt: Date | null;
  electron: string;
  chromium: string;
  node: string;
  v8: string;
  /** e.g. `Darwin arm64 27.2.0`. */
  os: string;
}

export interface AboutInfoInput {
  version: string;
  commit?: string | null;
  builtAt?: Date | null;
  versions: {
    electron: string;
    chrome: string;
    node: string;
    v8: string;
  };
  platform: NodeJS.Platform;
  arch: string;
  osType?: string;
  osRelease?: string;
}

/** Collects the facts for the About box and the clipboard. */
export function aboutInfo(input: AboutInfoInput): AboutInfo {
  const osType = input.osType ?? type();
  const osRelease = input.osRelease ?? release();
  return {
    version: input.version,
    commit: input.commit ?? null,
    builtAt: input.builtAt ?? null,
    electron: input.versions.electron,
    chromium: input.versions.chrome,
    node: input.versions.node,
    v8: input.versions.v8,
    os: `${osType} ${input.arch} ${osRelease}`,
  };
}

/** The multi-line block *Copy version info* writes. */
export function versionInfoText(info: AboutInfo): string {
  const lines = [`Version: ${info.version}`];
  if (info.commit !== null && info.commit.length > 0) {
    lines.push(`Commit: ${info.commit}`);
  }
  if (info.builtAt !== null) {
    lines.push(`Date: ${info.builtAt.toISOString()}`);
  }
  lines.push(
    `Electron: ${info.electron}`,
    `Chromium: ${info.chromium}`,
    `Node.js: ${info.node}`,
    `V8: ${info.v8}`,
    `OS: ${info.os}`,
  );
  return `${lines.join("\n")}\n`;
}

/**
 * The date line under the version in the About box: "Dec 4, 2026, 10:42 AM (3 days ago)".
 * Uses the page's language for both the absolute and the relative part.
 */
export function formatBuildDate(builtAt: Date, now: Date, locale: string): string {
  const absolute = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(builtAt);
  const relative = relativeToNow(builtAt, now, locale);
  return relative === null ? absolute : `${absolute} (${relative})`;
}

function relativeToNow(then: Date, now: Date, locale: string): string | null {
  const seconds = Math.round((then.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(seconds);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (abs < 60) return rtf.format(seconds, "second");
  const minutes = Math.round(seconds / 60);
  if (Math.abs(minutes) < 60) return rtf.format(minutes, "minute");
  const hours = Math.round(seconds / 3600);
  if (Math.abs(hours) < 24) return rtf.format(hours, "hour");
  const days = Math.round(seconds / 86_400);
  if (Math.abs(days) < 30) return rtf.format(days, "day");
  const months = Math.round(seconds / 2_592_000);
  if (Math.abs(months) < 12) return rtf.format(months, "month");
  return rtf.format(Math.round(seconds / 31_536_000), "year");
}
