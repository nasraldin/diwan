/**
 * Periods the Usage view counts in (S08), on the owner's calendar: a day starts at local
 * midnight in `Owner.timezone`, or at the first instant that exists when midnight is skipped.
 * Pure: time is an input. Uses Intl, the same time-zone data `TimeZone` is validated with.
 */

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let format = formatters.get(timeZone);
  if (format === undefined) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hourCycle: "h23",
    });
    formatters.set(timeZone, format);
  }
  return format;
}

/** The local calendar date at `instant` as a comparable number (yyyymmdd). */
function localDate(instant: number, timeZone: string): number {
  let year = 0;
  let month = 0;
  let day = 0;
  for (const part of formatter(timeZone).formatToParts(instant)) {
    if (part.type === "year") year = Number(part.value);
    else if (part.type === "month") month = Number(part.value);
    else if (part.type === "day") day = Number(part.value);
  }
  return year * 10_000 + month * 100 + day;
}

const HOUR = 3_600_000;
const SECOND = 1_000;

/**
 * The first instant whose local date is `date` (UTC midnight of that date stands for it).
 * Local midnight is within 15 hours of UTC midnight (offsets run from −12 to +14), and the time
 * zone changes only on whole seconds, so a bisection over seconds finds it.
 */
function startOf(utcMidnight: number, timeZone: string): number {
  const utc = new Date(utcMidnight);
  const target = utc.getUTCFullYear() * 10_000 + (utc.getUTCMonth() + 1) * 100 + utc.getUTCDate();
  let before = utcMidnight - 15 * HOUR; // still the day before, everywhere
  let after = utcMidnight + 13 * HOUR; // already this day, everywhere
  while (after - before > SECOND) {
    const middle = before + Math.floor((after - before) / 2 / SECOND) * SECOND;
    if (localDate(middle, timeZone) >= target) after = middle;
    else before = middle;
  }
  return after;
}

/** The owner's day that contains `now`: [from, to). `to` is where the next day starts. */
export function dayBounds(now: Date, timeZone: string): { from: Date; to: Date } {
  const date = localDate(now.getTime(), timeZone);
  const year = Math.floor(date / 10_000);
  const month = Math.floor(date / 100) % 100;
  const day = date % 100;
  return {
    from: new Date(startOf(Date.UTC(year, month - 1, day), timeZone)),
    to: new Date(startOf(Date.UTC(year, month - 1, day + 1), timeZone)),
  };
}
