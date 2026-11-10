import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

describe("Electron fuses (docs/03 §2.7b)", () => {
  it("turn grantFileProtocolExtraPrivileges off: the page comes from https://app.<rpId>/, not file://", async () => {
    const config = await readFile(
      new URL("../../electron-builder.config.mjs", import.meta.url),
      "utf8",
    );
    const fuses = /electronFuses:\s*\{([^}]*)\}/.exec(config)?.[1] ?? "";
    expect(fuses).toMatch(/grantFileProtocolExtraPrivileges:\s*false/);
    expect(fuses).toMatch(/runAsNode:\s*false/);
    expect(fuses).toMatch(/onlyLoadAppFromAsar:\s*true/);
  });

  it("keeps DOM types out of the shared tsconfig (docs/15 DIW-113)", async () => {
    const base = await readFile(new URL("../../../../tsconfig.base.json", import.meta.url), "utf8");
    expect(base).not.toMatch(/"dom/i);
    const renderer = await readFile(new URL("../renderer/tsconfig.json", import.meta.url), "utf8");
    expect(renderer).toMatch(/"dom"/);
    const main = await readFile(new URL("../../tsconfig.json", import.meta.url), "utf8");
    expect(main).not.toMatch(/"dom/i);
  });
});
