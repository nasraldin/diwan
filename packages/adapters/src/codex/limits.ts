/**
 * What a Codex failure message means for Moca Studio. Codex CLI 0.167.0 has no machine-readable error
 * code in `codex exec --json` (only `{ message }`), so this reads the messages it prints, as
 * written in `codex-rs/protocol/src/error.rs` and `codex-rs/login/src/auth/manager.rs` at
 * `rust-v0.167.0`.
 */
export type CodexFailure =
  /** The account is out of usage for now: cool it down and fall back (docs/06 §6). */
  | { kind: "rate_limited"; resetAt: Date | null }
  /** Codex can't use the account (not signed in, sign-in expired, plan without Codex). */
  | { kind: "auth" }
  | { kind: "other" };

/** Ordinary usage limits: “You’ve hit your usage limit. … try again at 4:50 AM.” */
const USAGE_LIMIT = /you[’']ve hit your usage limit/i;

/** Limits that come back by themselves or with the owner's action elsewhere. */
const OTHER_LIMITS: readonly RegExp[] = [
  /your workspace is out of credits/i,
  /you hit your spend cap/i,
  /^quota exceeded\b/i,
  /\brate limit exceeded\b/i,
  // `unexpected status 429 Too Many Requests: …` and `exceeded retry limit, last status: 429 …`.
  /\bstatus:? 429\b/i,
];

const AUTH: readonly RegExp[] = [
  /\bstatus:? 401\b/i,
  /\bnot logged in\b/i,
  /your access token could not be refreshed/i,
  /to use codex with your chatgpt plan, upgrade/i,
];

/**
 * Codex prints the reset in its own local time: `4:50 AM` when it is today, or
 * `Nov 10th, 2026 4:50 AM` otherwise (`format_retry_timestamp`).
 */
const RESET_SAME_DAY = /try again at (\d{1,2}):(\d{2}) ([AP]M)\b/i;
const RESET_OTHER_DAY =
  /try again at ([A-Z][a-z]{2}) (\d{1,2})(?:st|nd|rd|th), (\d{4}) (\d{1,2}):(\d{2}) ([AP]M)\b/i;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function hours24(hour: number, meridiem: string): number {
  const base = hour % 12;
  return meridiem.toUpperCase() === "PM" ? base + 12 : base;
}

/**
 * The reset time in a usage-limit message, read in this process's local time zone (the agent
 * gets the runner's `TZ`, so both agree). Null when the message gives no time (“try again
 * later”) or the time is not a real one.
 */
export function parseResetAt(message: string, now: Date): Date | null {
  const other = RESET_OTHER_DAY.exec(message);
  if (other !== null) {
    const [, month = "", day = "", year = "", hour = "", minute = "", meridiem = ""] = other;
    const monthIndex = MONTHS.indexOf(month.toLowerCase());
    if (monthIndex === -1) return null;
    const at = new Date(
      Number(year),
      monthIndex,
      Number(day),
      hours24(Number(hour), meridiem),
      Number(minute),
    );
    // Rejects dates JavaScript rolled over (Feb 30th → Mar 2nd).
    return at.getDate() === Number(day) && Number(hour) <= 12 && Number(minute) < 60 ? at : null;
  }
  const sameDay = RESET_SAME_DAY.exec(message);
  if (sameDay !== null) {
    const [, hour = "", minute = "", meridiem = ""] = sameDay;
    if (Number(hour) > 12 || Number(minute) >= 60) return null;
    return new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      hours24(Number(hour), meridiem),
      Number(minute),
    );
  }
  return null;
}

/** Classifies the message Codex ended a turn with. */
export function classifyFailure(message: string, now: Date): CodexFailure {
  if (USAGE_LIMIT.test(message))
    return { kind: "rate_limited", resetAt: parseResetAt(message, now) };
  if (OTHER_LIMITS.some((pattern) => pattern.test(message))) {
    return { kind: "rate_limited", resetAt: null };
  }
  if (AUTH.some((pattern) => pattern.test(message))) return { kind: "auth" };
  return { kind: "other" };
}
