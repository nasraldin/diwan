import { z } from "zod";

import { ValidationMessage as M } from "./messages.js";
import { publish } from "./registry.js";

// Nullable entity fields are written `.nullable().default(null)`: on output they are always
// present (`null` when unset); on input they may also be left out, which becomes `null`.
// Clients that drop nil keys (Swift's encoder does) therefore round-trip cleanly.

/** Entity identifier. */
export const Id = z.uuid();

/**
 * Point in time, ISO 8601 with an offset, optionally with fractional seconds
 * (`2026-11-07T11:13:00+04:00`, `2026-11-07T07:13:00.000Z`). The Swift client decodes both.
 */
export const Timestamp = z.iso.datetime({ offset: true });

/** Amount in US dollars. */
export const Usd = z.number().nonnegative();

/** Count of model tokens. */
export const TokenCount = z.int().nonnegative();

/** An `http` or `https` URL. Other schemes (`javascript:`, `file:`) are refused: clients render these as links. */
export const HttpUrl = z.url({ protocol: /^https?$/, error: M.httpUrl });

/** UI language. */
export const Locale = publish(z.enum(["en", "ar"]), "Locale");
export type Locale = z.infer<typeof Locale>;

/** Wall-clock time of day, 24-hour `HH:MM`. */
export const ClockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, M.clockTime);

/** Time span written as a number and a unit: `30m`, `12h`, `7d`. */
export const Duration = z.string().regex(/^[1-9]\d*[mhd]$/, M.duration);

// IANA form: `UTC`, or capitalised Area/Location segments (`Asia/Dubai`, `Etc/GMT+4`,
// `America/Argentina/Buenos_Aires`). Refuses offsets, lower-case spellings and bare `GMT+4`.
const IANA_FORM = /^(UTC|[A-Z][A-Za-z]+(\/[A-Z0-9][A-Za-z0-9_+-]*)+)$/;
const checkedTimeZones = new Map<string, boolean>();

const isTimeZone = (value: string): boolean => {
  if (!IANA_FORM.test(value)) return false;
  let known = checkedTimeZones.get(value);
  if (known === undefined) {
    try {
      const resolved = new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions()
        .timeZone;
      // Intl ignores case (`ASIA/DUBAI` → `Asia/Dubai`), Swift does not. A real alias resolves
      // to a different name (`Asia/Kolkata` → `Asia/Calcutta`) and is fine.
      known = resolved === value || resolved.toLowerCase() !== value.toLowerCase();
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      known = false;
    }
    checkedTimeZones.set(value, known);
  }
  return known;
};

/**
 * IANA time zone name, for example `Asia/Dubai`. Offsets (`+04:00`) and lower-case spellings
 * are refused, because Swift's `TimeZone(identifier:)` and other clients would not read them.
 */
export const TimeZone = z.string().refine(isTimeZone, M.timeZone);

/**
 * Unpadded base64url text (WebAuthn ids, keys and challenges). A plain pattern rather than
 * z.base64url(): its `contentEncoding: base64url` breaks the Swift generator.
 */
export const Base64Url = z.string().regex(/^[A-Za-z0-9_-]+$/, M.base64url);

/** Hex git commit id (short or full). */
export const GitSha = z.string().regex(/^[0-9a-f]{7,64}$/, M.gitSha);

/** Low / medium / high, used by approvals, settings and policy conditions. */
export const Risk = publish(z.enum(["low", "medium", "high"]), "Risk");
export type Risk = z.infer<typeof Risk>;

/** Any JSON value; used where the shape is checked elsewhere (setting values). */
export const JsonValue = publish(z.json(), "JsonValue");
export type JsonValue = z.infer<typeof JsonValue>;

/** Numeric comparison used by policy conditions, as written in config: `<50`, `>=3`, `10`. */
export const NumericComparison = z
  .string()
  .regex(/^(<|<=|>|>=|=)?\d+(\.\d+)?$/, M.numericComparison);

/**
 * Days (ISO weekday, 1 = Monday) and wall-clock hours. Used for the owner's working hours and
 * for policy time windows. `end` before `start` means the window crosses midnight.
 */
export const WeeklyWindow = publish(
  z.object({
    days: z.array(z.int().min(1).max(7)).min(1).max(7),
    start: ClockTime,
    end: ClockTime,
  }),
  "WeeklyWindow",
);
export type WeeklyWindow = z.infer<typeof WeeklyWindow>;

/** Token counts of one model call or a sum of them. */
export const TokenUsage = publish(
  z.object({
    inputTokens: TokenCount,
    outputTokens: TokenCount,
    cacheTokens: TokenCount,
  }),
  "TokenUsage",
);
export type TokenUsage = z.infer<typeof TokenUsage>;

/**
 * Token counts and cost. `exact` is false when the cost is an estimate (a subscription's
 * cost-equivalent). `costUsd` is null when nobody knows a price for these tokens (Codex reports
 * no model), so an unknown cost is never shown as $0.00.
 */
export const RunUsage = publish(
  TokenUsage.extend({
    costUsd: Usd.nullable().describe(
      "Null when the tokens have no known price; for a run, when any of its usage has none",
    ),
    exact: z.boolean(),
  }),
  "RunUsage",
);
export type RunUsage = z.infer<typeof RunUsage>;

/**
 * A repository-relative path in one canonical form: `\\` becomes `/`, empty and `.` segments go,
 * `..` is resolved. `null` when the path is absolute, a drive or UNC path, escapes the
 * repository root, or names no file, so a path rule can't be dodged by spelling. `RepoPath` also
 * refuses control characters (newline, NUL, tab…).
 */
export function normaliseRepoPath(path: string): string | null {
  const slashed = path.replaceAll("\\", "/");
  if (slashed.startsWith("/") || /^[A-Za-z]:/.test(slashed) || slashed.includes("\0")) return null;
  const segments: string[] = [];
  for (const segment of slashed.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (segments.length === 0) return null;
      segments.pop();
    } else segments.push(segment);
  }
  return segments.length === 0 ? null : segments.join("/");
}

/** Whether `text` holds a C0 control character (newline, NUL, tab…) or DEL. */
const hasControlCharacter = (text: string): boolean => {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
};

/**
 * A path inside a repository; see {@link normaliseRepoPath}. Kept as given. Control characters
 * are refused: a newline or NUL in a path is never a real file a rule should be judged on.
 */
export const RepoPath = z
  .string()
  .min(1)
  .refine((path) => !hasControlCharacter(path) && normaliseRepoPath(path) !== null, M.repoPath);
