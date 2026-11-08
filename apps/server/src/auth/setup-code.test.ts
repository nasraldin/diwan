import { describe, expect, it } from "vitest";

import { createTestClock } from "../../test/clock.js";
import { SETUP_CODE_TTL_MS, SetupCode, normaliseSetupCode } from "./setup-code.js";

const FORMAT = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;

function create(clock = createTestClock()) {
  const printed: { code: string; expiresAt: Date }[] = [];
  const setup = SetupCode.create({
    now: clock.now,
    onSetupCode: (code, expiresAt) => printed.push({ code, expiresAt }),
  });
  const [first] = printed;
  if (first === undefined) throw new Error("onSetupCode was not called");
  return { setup, printed, code: first.code, expiresAt: first.expiresAt, clock };
}

describe("SetupCode", () => {
  it("prints one Crockford XXXX-XXXX-XXXX code, once, valid for 60 minutes", () => {
    const { printed, code, expiresAt, clock } = create();
    expect(printed).toHaveLength(1);
    expect(code).toMatch(FORMAT);
    expect(expiresAt.getTime() - clock.now().getTime()).toBe(SETUP_CODE_TTL_MS);
    expect(SETUP_CODE_TTL_MS).toBe(60 * 60_000);
  });

  it("codes differ between servers", () => {
    const codes = new Set(Array.from({ length: 50 }, () => create().code));
    expect(codes.size).toBe(50);
  });

  it("matches without being used up, and is single use once consumed", () => {
    const { setup, code, clock } = create();
    expect(setup.active(clock.now())).toBe(true);
    expect(setup.matches(code, clock.now())).toBe(true);
    expect(setup.matches(code, clock.now())).toBe(true);
    expect(setup.matches("0000-0000-0000", clock.now())).toBe(false);
    expect(setup.consume("0000-0000-0000", clock.now())).toBe(false);
    expect(setup.consume(code, clock.now())).toBe(true);
    expect(setup.consume(code, clock.now())).toBe(false);
    expect(setup.matches(code, clock.now())).toBe(false);
    expect(setup.active(clock.now())).toBe(false);
  });

  it("is refused at 60 minutes", () => {
    const { setup, code, clock } = create();
    clock.advance(SETUP_CODE_TTL_MS - 1);
    expect(setup.matches(code, clock.now())).toBe(true);
    clock.advance(1);
    expect(setup.active(clock.now())).toBe(false);
    expect(setup.matches(code, clock.now())).toBe(false);
    expect(setup.consume(code, clock.now())).toBe(false);
  });

  it("accepts any case, spaces or no separators, and O, I, L for 0, 1, 1", () => {
    const { setup, code, clock } = create();
    const loose = code.toLowerCase().replace(/0/g, "o").replace(/1/g, "i").replace(/-/g, "  ");
    expect(setup.matches(loose, clock.now())).toBe(true);
    expect(setup.matches(code.replace(/-/g, ""), clock.now())).toBe(true);
  });

  it("does not keep the code in readable form", () => {
    const { setup, code } = create();
    expect(JSON.stringify(setup)).not.toContain(code);
    expect(JSON.stringify(setup)).not.toContain(code.replace(/-/g, ""));
  });
});

describe("normaliseSetupCode", () => {
  it.each([
    ["abcd-efgh-jkmn", "ABCD-EFGH-JKMN"],
    [" 0O1I L234 5678 ", "0011-1234-5678"],
    ["ABCDEFGHJKMN", "ABCD-EFGH-JKMN"],
  ])("reads %j as %s", (input, expected) => {
    expect(normaliseSetupCode(input)).toBe(expected);
  });

  it.each(["", "ABCD-EFGH-JKM", "ABCD-EFGH-JKMNP", "ABCD-EFGH-JKMU", "ABCD_EFGH_JKMN"])(
    "refuses %j",
    (input) => {
      expect(normaliseSetupCode(input)).toBeNull();
    },
  );
});
