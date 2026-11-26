import { describe, expect, it } from "vitest";

import {
  SUPPORTED_CODEX_VERSION,
  UnsupportedCodexVersionError,
  assertSupportedCodexVersion,
  parseCodexVersion,
} from "./version.js";

describe("Codex CLI version pin", () => {
  it("reads `codex --version` (real output of 0.167.0)", () => {
    expect(parseCodexVersion("codex-cli 0.167.0\n")).toBe("0.167.0");
    expect(parseCodexVersion("codex-cli 0.168.0-alpha.2\n")).toBe("0.168.0-alpha.2");
    expect(parseCodexVersion("something else\n")).toBeNull();
  });

  it("accepts only the pinned version, with a typed error that says how to fix it", () => {
    expect(() => {
      assertSupportedCodexVersion(`codex-cli ${SUPPORTED_CODEX_VERSION}\n`);
    }).not.toThrow();
    const error = (() => {
      try {
        assertSupportedCodexVersion("codex-cli 0.160.0\n");
      } catch (caught) {
        return caught;
      }
      return undefined;
    })();
    expect(error).toBeInstanceOf(UnsupportedCodexVersionError);
    expect(error).toMatchObject({ found: "0.160.0", supported: SUPPORTED_CODEX_VERSION });
    expect((error as Error).message).toBe(
      `This machine has Codex CLI 0.160.0, and Moca Studio supports ${SUPPORTED_CODEX_VERSION}. Install it with \`npm install -g @openai/codex@${SUPPORTED_CODEX_VERSION}\`, then retry the run.`,
    );
    expect(() => {
      assertSupportedCodexVersion("");
    }).toThrow(/couldn't read the Codex CLI version/);
  });
});
