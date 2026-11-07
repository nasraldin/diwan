import { z } from "zod";

import { publish } from "./registry.js";

/** Entity identifier. */
export const Id = z.uuid();

/** Point in time, ISO 8601 with an offset (`2026-11-07T11:13:00+04:00` or `…Z`). */
export const Timestamp = z.iso.datetime({ offset: true });

/** Amount in US dollars. */
export const Usd = z.number().nonnegative();

/** Count of model tokens. */
export const TokenCount = z.int().nonnegative();

/** UI language. */
export const Locale = publish(z.enum(["en", "ar"]), "Locale");
export type Locale = z.infer<typeof Locale>;

/** Wall-clock time of day, 24-hour `HH:MM`. */
export const ClockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Expected HH:MM");

/** Time span written as a number and a unit: `30m`, `12h`, `7d`. */
export const Duration = z
  .string()
  .regex(/^[1-9]\d*[mhd]$/, "Expected a duration like 30m, 12h or 7d");

/** IANA time zone name, for example `Asia/Dubai`. */
export const TimeZone = z.string().refine(
  (value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  },
  { message: "Expected an IANA time zone" },
);

/** Hex git commit id (short or full). */
export const GitSha = z.string().regex(/^[0-9a-f]{7,64}$/, "Expected a git commit id");

/** Low / medium / high, used by approvals, settings and policy conditions. */
export const Risk = publish(z.enum(["low", "medium", "high"]), "Risk");
export type Risk = z.infer<typeof Risk>;

/** Any JSON value; used where the shape is checked elsewhere (setting values). */
export const JsonValue = publish(z.json(), "JsonValue");
export type JsonValue = z.infer<typeof JsonValue>;

/** Numeric comparison used by policy conditions, as written in config: `<50`, `>=3`, `10`. */
export const NumericComparison = z
  .string()
  .regex(/^(<|<=|>|>=|=)?\d+(\.\d+)?$/, "Expected a comparison like <50 or >=3");
