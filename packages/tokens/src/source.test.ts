import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { parseTokenSource, TokenSourceError, type FigmaExport } from "./source.js";

const exported = JSON.parse(
  readFileSync(new URL("../figma/variables.json", import.meta.url), "utf8"),
) as FigmaExport;

interface MutableVariable {
  name: string;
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

/** A deep copy of the export with `edit` applied, for negative cases. */
function edited(edit: (source: MutableExport) => void): unknown {
  const copy = structuredClone(exported) as unknown as MutableExport;
  edit(copy);
  return copy;
}

function problemsOf(json: unknown): readonly string[] {
  try {
    parseTokenSource(json);
  } catch (error) {
    if (error instanceof TokenSourceError) return error.problems;
    throw error;
  }
  return [];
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

  it("holds the four Figma collections with every variable", () => {
    expect(tokens.fileKey).toBe("JxR18l6GTSHFpcfXbFd2I2");
    expect({
      primitives: tokens.primitives.length,
      colors: tokens.colors.length,
      dimensions: tokens.dimensions.length,
      language: tokens.language.length,
    }).toEqual({ primitives: 66, colors: 70, dimensions: 27, language: 51 });
  });

  it("uses the Figma code syntax for every name (WEB → CSS, iOS → Swift)", () => {
    const all = [...tokens.primitives, ...tokens.colors, ...tokens.dimensions, ...tokens.language];
    const byName = new Map(
      exported.collections.flatMap((c) => c.variables.map((v) => [`${c.name}/${v.name}`, v])),
    );
    for (const collection of exported.collections) {
      for (const v of collection.variables) {
        const token = all.find(
          (t) => t.name === v.name && byName.get(`${collection.name}/${v.name}`) === v,
        );
        expect(token?.css, v.name).toBe(v.codeSyntax.WEB);
        expect(`var(${token?.property ?? ""})`).toBe(v.codeSyntax.WEB);
        if ("ios" in (token ?? {}))
          expect((token as { ios: string }).ios, v.name).toBe(v.codeSyntax.iOS);
      }
    }
  });

  it("resolves every colour alias to its primitive", () => {
    const canvas = tokens.colors.find((c) => c.name === "bg/canvas");
    expect(canvas?.light).toEqual({ alias: "ink/50", hex: "#F6F7F9" });
    expect(canvas?.dark).toEqual({ alias: "ink/950", hex: "#0D0F12" });
    const glass = tokens.colors.find((c) => c.name === "material/glass");
    expect(glass?.light).toEqual({ alias: undefined, hex: "#FFFFFF94" });
  });

  it("keeps the status colours of docs/12 §2", () => {
    const status = Object.fromEntries(
      tokens.colors.filter((c) => c.name.startsWith("status/")).map((c) => [c.name, c.light.alias]),
    );
    expect(status).toEqual({
      "status/running": "lapis/500",
      "status/needs-you": "saffron/600",
      "status/review": "violet/500",
      "status/done": "emerald/600",
      "status/failed": "rose/500",
      "status/idle": "ink/500",
    });
  });
});

describe("parseTokenSource rejects", () => {
  it("a variable without WEB code syntax", () => {
    const json = edited((s) => {
      delete variable(s, "Color", "bg/canvas").codeSyntax["WEB"];
    });
    expect(problemsOf(json)).toContain("Color › bg/canvas: no WEB code syntax");
  });

  it("WEB code syntax that is not var(--ds-…)", () => {
    const json = edited((s) => {
      variable(s, "Dimension", "space/4").codeSyntax["WEB"] = "--ds-space-4";
    });
    expect(problemsOf(json)).toContain(
      'Dimension › space/4: WEB code syntax "--ds-space-4" is not var(--ds-…)',
    );
  });

  it("two variables with the same CSS name (the old bg/running-subtle bug)", () => {
    const json = edited((s) => {
      variable(s, "Color", "bg/running-subtle").codeSyntax["WEB"] = "var(--ds-bg-accent-subtle)";
    });
    expect(problemsOf(json)).toContain(
      "Color › bg/running-subtle: --ds-bg-accent-subtle is also used by Color › bg/accent-subtle",
    );
  });

  it("a semantic token without iOS code syntax, or with the wrong prefix", () => {
    const missing = edited((s) => {
      delete variable(s, "Language", "font/sans").codeSyntax["iOS"];
    });
    expect(problemsOf(missing)).toContain("Language › font/sans: no iOS code syntax");
    const wrong = edited((s) => {
      variable(s, "Color", "chart/grid").codeSyntax["iOS"] = "Color.dwChartGrid";
    });
    expect(problemsOf(wrong)).toContain(
      'Color › chart/grid: iOS code syntax "Color.dwChartGrid" is not Color.dw.<lowerCamelCase>',
    );
  });

  it("a duplicate Swift name", () => {
    const json = edited((s) => {
      variable(s, "Color", "bg/running-subtle").codeSyntax["iOS"] = "Color.dw.bgAccentSubtle";
    });
    expect(problemsOf(json)).toContain(
      "Color › bg/running-subtle: Color.dw.bgAccentSubtle is also used by Color › bg/accent-subtle",
    );
  });

  it("an iOS name on a primitive", () => {
    const json = edited((s) => {
      variable(s, "Primitives", "white").codeSyntax["iOS"] = "Color.dw.white";
    });
    expect(problemsOf(json)).toContain(
      "Primitives › white: primitives have no iOS code syntax (Swift exposes semantic tokens)",
    );
  });

  it("an alias that is not a primitive", () => {
    const json = edited((s) => {
      variable(s, "Color", "bg/canvas").values["Dark"] = { alias: "ink/975" };
    });
    expect(problemsOf(json)).toContain(
      'Color › bg/canvas: Dark aliases "ink/975", which is not a primitive',
    );
  });

  it("a missing mode value and a malformed colour", () => {
    const json = edited((s) => {
      delete variable(s, "Color", "text/primary").values["Dark"];
      variable(s, "Primitives", "ink/25").values["Value"] = "#fff";
    });
    const problems = problemsOf(json);
    expect(problems).toContain("Color › text/primary: no value for mode Dark");
    expect(problems).toContain("Primitives › ink/25: value must be a #RRGGBB or #RRGGBBAA colour");
  });

  it("an unknown or missing collection, and renamed modes", () => {
    const json = edited((s) => {
      s.collections.push({ name: "Motion", modes: ["Default"], variables: [] });
      const dimension = s.collections.find((c) => c.name === "Dimension");
      if (dimension) dimension.modes = ["Compact"];
      s.collections = s.collections.filter((c) => c.name !== "Language");
    });
    const problems = problemsOf(json);
    expect(problems).toContain('unknown collection "Motion": teach the generator how to emit it');
    expect(problems).toContain("Dimension: modes are [Compact], expected [Default]");
    expect(problems).toContain('missing collection "Language"');
  });

  it("names and font families that could break out of generated comments or strings", () => {
    const json = edited((s) => {
      variable(s, "Color", "bg/canvas").name = "bg/canvas\n}\nextension String {";
      variable(s, "Language", "font/sans").values["English"] = 'Geist", serif; x: "';
    });
    const problems = problemsOf(json);
    expect(problems).toContain(
      'Color › bg/canvas\n}\nextension String {: name must be lower-case words, digits, "/" and "-"',
    );
    expect(problems).toContain(
      "Language › font/sans: both modes need a font family name (letters, digits, spaces)",
    );
  });

  it("a duplicate collection or variable name", () => {
    const json = edited((s) => {
      const dimension = s.collections.find((c) => c.name === "Dimension");
      if (dimension) s.collections.push(structuredClone(dimension));
      variable(s, "Color", "tile/teal").name = "bg/canvas";
    });
    const problems = problemsOf(json);
    expect(problems).toContain('duplicate collection "Dimension"');
    expect(problems).toContain("Color › bg/canvas: name is also used by Color › bg/canvas");
  });

  it("an iOS member that is a Swift keyword", () => {
    const json = edited((s) => {
      variable(s, "Dimension", "space/0").codeSyntax["iOS"] = "CGFloat.dw.default";
    });
    expect(problemsOf(json)).toContain(
      'Dimension › space/0: iOS code syntax "CGFloat.dw.default" is not CGFloat.dw.<lowerCamelCase>',
    );
  });

  it("a string Language variable that is not a font", () => {
    const json = edited((s) => {
      variable(s, "Language", "font/sans").name = "copy/greeting";
    });
    expect(problemsOf(json)).toContain(
      "Language › copy/greeting: string variables must be fonts (font/…)",
    );
  });

  it("JSON that is not an export at all", () => {
    expect(problemsOf({})).toEqual(["expected { fileKey: string, collections: [] }"]);
    expect(problemsOf(null)).toEqual(["expected { fileKey: string, collections: [] }"]);
  });
});
