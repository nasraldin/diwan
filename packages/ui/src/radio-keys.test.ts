import { describe, expect, it } from "vitest";

import { nextRadioOption } from "./radio-keys.js";

describe("radio group keys (Layout Switch, Language Switch)", () => {
  const options = ["en", "ar"] as const;

  it("moves forward with the reading direction's arrow and ↓, wrapping round", () => {
    expect(nextRadioOption(options, "en", "ArrowRight", false)).toBe("ar");
    expect(nextRadioOption(options, "en", "ArrowLeft", true)).toBe("ar");
    expect(nextRadioOption(options, "ar", "ArrowDown", false)).toBe("en");
    expect(nextRadioOption(options, "ar", "ArrowUp", true)).toBe("en");
  });

  it("goes to the ends with Home and End, and ignores other keys", () => {
    expect(nextRadioOption(options, "ar", "Home", false)).toBe("en");
    expect(nextRadioOption(options, "en", "End", false)).toBe("ar");
    expect(nextRadioOption(options, "en", "Enter", false)).toBeNull();
  });
});
