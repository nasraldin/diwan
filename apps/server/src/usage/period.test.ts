import { describe, expect, it } from "vitest";

import { dayBounds } from "./period.js";

const iso = (bounds: { from: Date; to: Date }) => ({
  from: bounds.from.toISOString(),
  to: bounds.to.toISOString(),
});

describe("dayBounds: the owner's calendar day (DIW-114)", () => {
  it("is the day where the owner is, not on the server's clock", () => {
    // 10:00 UTC is 14:00 in Dubai (UTC+4): the day began at 20:00 UTC the evening before.
    expect(iso(dayBounds(new Date("2026-11-10T10:00:00Z"), "Asia/Dubai"))).toEqual({
      from: "2026-11-09T20:00:00.000Z",
      to: "2026-11-10T20:00:00.000Z",
    });
    // 21:00 UTC is already 01:00 the next day in Dubai.
    expect(iso(dayBounds(new Date("2026-11-10T21:00:00Z"), "Asia/Dubai"))).toEqual({
      from: "2026-11-10T20:00:00.000Z",
      to: "2026-11-11T20:00:00.000Z",
    });
    expect(iso(dayBounds(new Date("2026-11-10T23:59:59Z"), "UTC"))).toEqual({
      from: "2026-11-10T00:00:00.000Z",
      to: "2026-11-11T00:00:00.000Z",
    });
  });

  it("includes its first instant and ends where the next day starts", () => {
    const start = new Date("2026-11-09T20:00:00Z");
    expect(dayBounds(start, "Asia/Dubai").from).toEqual(start);
    const lastMs = new Date(start.getTime() - 1);
    expect(dayBounds(lastMs, "Asia/Dubai").to).toEqual(start);
  });

  it("has 23 hours when the clocks go forward and 25 when they go back", () => {
    const spring = dayBounds(new Date("2026-03-08T15:00:00Z"), "America/New_York");
    expect(iso(spring)).toEqual({
      from: "2026-03-08T05:00:00.000Z",
      to: "2026-03-09T04:00:00.000Z",
    });
    const autumn = dayBounds(new Date("2026-11-01T15:00:00Z"), "America/New_York");
    expect(iso(autumn)).toEqual({
      from: "2026-11-01T04:00:00.000Z",
      to: "2026-11-02T05:00:00.000Z",
    });
  });

  it("starts at the first hour that exists when midnight is skipped", () => {
    // Chile moves 00:00 to 01:00 on the first Sunday of September: 6 September 2026 starts
    // at 01:00 local (UTC−3), which is 04:00 UTC.
    const day = dayBounds(new Date("2026-09-06T15:00:00Z"), "America/Santiago");
    expect(day.from.toISOString()).toBe("2026-09-06T04:00:00.000Z");
    expect(day.to.toISOString()).toBe("2026-09-07T03:00:00.000Z");
  });

  it("works across the date line and at half-hour offsets", () => {
    expect(iso(dayBounds(new Date("2026-11-10T12:00:00Z"), "Pacific/Kiritimati"))).toEqual({
      from: "2026-11-10T10:00:00.000Z",
      to: "2026-11-11T10:00:00.000Z",
    });
    expect(iso(dayBounds(new Date("2026-11-10T12:00:00Z"), "Asia/Kolkata"))).toEqual({
      from: "2026-11-09T18:30:00.000Z",
      to: "2026-11-10T18:30:00.000Z",
    });
  });
});
