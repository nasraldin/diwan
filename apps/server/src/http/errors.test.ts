import { describe, expect, it } from "vitest";

import { isDatabaseUnavailable } from "./errors.js";

const withCode = (code: string, message = "boom") => Object.assign(new Error(message), { code });

describe("isDatabaseUnavailable", () => {
  it.each([
    withCode("ECONNREFUSED"),
    withCode("57P01", "terminating connection due to administrator command"),
    withCode("08006"),
    new Error("timeout exceeded when trying to connect"),
    new Error("Failed query: SELECT 1", { cause: withCode("ECONNREFUSED") }),
  ])("is true for %s", (error) => {
    expect(isDatabaseUnavailable(error)).toBe(true);
  });

  it.each([withCode("23505", "duplicate key"), new Error("bug"), "text"])(
    "is false for %s",
    (error) => {
      expect(isDatabaseUnavailable(error)).toBe(false);
    },
  );
});
