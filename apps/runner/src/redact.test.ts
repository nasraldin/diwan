import { describe, expect, it } from "vitest";

import { REDACTED, Redactor } from "./redact.js";

describe("Redactor", () => {
  const key = "sk-ant-api03-very-secret-value";

  it("removes secret values from text and from every string in a payload", () => {
    const redactor = new Redactor([key]);
    expect(redactor.text(`using ${key} now`)).toBe(`using ${REDACTED} now`);
    expect(
      redactor.value({
        type: "command",
        payload: { command: `curl -H "x-api-key: ${key}"`, exitCode: 0 },
      }),
    ).toEqual({
      type: "command",
      payload: { command: `curl -H "x-api-key: ${REDACTED}"`, exitCode: 0 },
    });
  });

  it("replaces a longer secret before one it contains, and ignores short values", () => {
    const redactor = new Redactor(["abcdefgh", "abcdefgh-ijkl", "abc"]);
    expect(redactor.text("abcdefgh-ijkl abcdefgh abc")).toBe(`${REDACTED} ${REDACTED} abc`);
  });
});
