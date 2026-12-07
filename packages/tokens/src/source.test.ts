import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { parseTokenSource, TokenSourceError, type FigmaExport } from "./source.js";

const exported = JSON.parse(
  readFileSync(new URL("../figma/variables.json", import.meta.url), "utf8"),
) as FigmaExport;

interface MutableVariable {
  name: string;
  type: "COLOR" | "FLOAT" | "STRING";
  codeSyntax: Record<string, string>;
  values: Record<string, unknown>;
}
interface MutableCollection {
  name: string;
  modes: string[];
  variables: MutableVariable[];
}
interface MutableExport {
  fileKey: string;
  collections: MutableCollection[];
}

function edited(edit: (source: MutableExport) => void): unknown {
  const copy = structuredClone(exported) as unknown as MutableExport;
  edit(copy);
  return copy;
}

function parseError(json: unknown): string {
  try {
    parseTokenSource(json);
    throw new Error("Expected parseTokenSource to fail");
  } catch (error) {
    if (error instanceof TokenSourceError) return error.message;
    throw error;
  }
}

function variable(source: MutableExport, collection: string, name: string): MutableVariable {
  const found = source.collections
    .find((c) => c.name === collection)
    ?.variables.find((v) => v.name === name);
  if (found === undefined) throw new Error(`${collection} › ${name} not in the export`);
  return found;
}

describe("figma/variables.json", () => {
  const tokens = parseTokenSource(exported);

  it("holds all seven Figma collections with every variable", () => {
    expect(tokens.fileKey).toBe("JxR18l6GTSHFpcfXbFd2I2");
    expect(tokens.primitives).toHaveLength(104);
    expect(tokens.accents).toHaveLength(9);
    expect(tokens.dimensions).toHaveLength(31);
    expect(tokens.fontOptions).toHaveLength(37);
    expect(tokens.brand).toHaveLength(4);
    expect(tokens.colors.length).toBeGreaterThan(100);
    expect(tokens.language.length).toBeGreaterThan(50);
  });

  it("uses the Figma WEB code syntax and generates valid Swift identifiers", () => {
    for (const token of [
      ...tokens.primitives,
      ...tokens.accents,
      ...tokens.colors,
      ...tokens.dimensions,
      ...tokens.language,
      ...tokens.fontOptions,
    ]) {
      expect(token.cssVar).toMatch(/^--ds-[a-z0-9-]+$/);
    }
    for (const token of [...tokens.colors, ...tokens.dimensions, ...tokens.language]) {
      expect(token.swiftMember).toMatch(/^[A-Za-z0-9_]+$/);
    }
  });

  it("resolves colour values across light, dark and translucent materials", () => {
    const canvas = tokens.colors.find((c) => c.name === "bg/canvas");
    expect(canvas?.values.light).toBe("#FBF9F6");
    expect(canvas?.values.dark).toBe("#131218");
    const glass = tokens.colors.find((c) => c.name === "material/glass");
    expect(glass?.values.light).toBe("#FFFFFF94");
  });

  it("uses Readex Pro and IBM Plex Mono for typography tokens", () => {
    const sans = tokens.language.find((l) => l.name === "font/sans");
    const mono = tokens.language.find((l) => l.name === "font/mono");
    expect(sans).toMatchObject({ type: "STRING", values: { en: "Readex Pro", ar: "Readex Pro" } });
    expect(mono).toMatchObject({
      type: "STRING",
      values: { en: "IBM Plex Mono", ar: "IBM Plex Mono" },
    });
  });
});

describe("parseTokenSource rejects", () => {
  it("a variable without valid WEB code syntax", () => {
    const missing = edited((s) => {
      delete variable(s, "Color", "bg/canvas").codeSyntax["WEB"];
    });
    expect(parseError(missing)).toContain("Color/bg/canvas");

    const bare = edited((s) => {
      variable(s, "Dimension", "space/4").codeSyntax["WEB"] = "--ds-space-4";
    });
    expect(parseError(bare)).toContain("Dimension/space/4");
  });

  it("duplicate CSS variables across tokens", () => {
    const json = edited((s) => {
      variable(s, "Color", "bg/surface").codeSyntax["WEB"] = "var(--ds-bg-canvas)";
    });
    expect(parseError(json)).toContain("Duplicate CSS variable --ds-bg-canvas");
  });

  it("invalid iOS code syntax prefixes", () => {
    const json = edited((s) => {
      variable(s, "Color", "chart/grid").codeSyntax["iOS"] = "Color.dwChartGrid";
    });
    expect(parseError(json)).toContain("Color/chart/grid: expected codeSyntax.iOS");
  });

  it("an unknown alias or malformed colour value", () => {
    const badAlias = edited((s) => {
      variable(s, "Color", "bg/canvas").values["Dark"] = { alias: "ink/975" };
    });
    expect(parseError(badAlias)).toContain('alias "ink/975" not found');

    const badHex = edited((s) => {
      variable(s, "Primitives", "ink/25").values["Value"] = "#fff";
    });
    expect(parseError(badHex)).toContain("Primitives/ink/25: expected hex colour");
  });

  it("a missing mode value", () => {
    const json = edited((s) => {
      delete variable(s, "Color", "text/primary").values["Dark"];
    });
    expect(parseError(json)).toContain('Color/text/primary: missing value for mode "Dark"');
  });

  it("unknown, missing, or duplicate collections and renamed modes", () => {
    const unknown = edited((s) => {
      s.collections.push({ name: "Motion", modes: ["Default"], variables: [] });
    });
    expect(parseError(unknown)).toContain('Unexpected collection "Motion"');

    const badMode = edited((s) => {
      const dim = s.collections.find((c) => c.name === "Dimension");
      if (dim) dim.modes = ["Compact"];
    });
    expect(parseError(badMode)).toContain("Dimension: expected modes [Default], got [Compact]");

    const missing = edited((s) => {
      s.collections = s.collections.filter((c) => c.name !== "Language");
    });
    expect(parseError(missing)).toContain('Missing collection "Language"');
  });

  it("non-object JSON inputs", () => {
    expect(() => parseTokenSource({})).toThrow(TokenSourceError);
    expect(() => parseTokenSource(null)).toThrow(TokenSourceError);
  });
});
