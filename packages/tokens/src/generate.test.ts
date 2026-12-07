import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { buildOutputs, OUTPUT_PATHS, SOURCE_PATH } from "./outputs.js";
import { parseTokenSource } from "./source.js";

const packageRoot = new URL("../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, packageRoot), "utf8");

describe("names = Figma code syntax", () => {
  const sourceJson = JSON.parse(read(SOURCE_PATH)) as unknown;
  const parsed = parseTokenSource(sourceJson);
  const css = read(OUTPUT_PATHS.css);
  const swift = read(OUTPUT_PATHS.swift);
  const ts = read(OUTPUT_PATHS.ts);

  const webTokens = [
    ...parsed.primitives.map((t) => ({
      label: `Primitives › ${t.name}`,
      cssVar: t.cssVar,
      name: t.name,
    })),
    ...parsed.accents.map((t) => ({ label: `Accent › ${t.name}`, cssVar: t.cssVar, name: t.name })),
    ...parsed.colors.map((t) => ({
      label: `Color › ${t.name}`,
      cssVar: t.cssVar,
      name: t.name,
      swiftMember: t.swiftMember,
      swiftDecl: `public static let ${t.swiftMember}`,
    })),
    ...parsed.dimensions.map((t) => ({
      label: `Dimension › ${t.name}`,
      cssVar: t.cssVar,
      name: t.name,
      swiftMember: t.swiftMember,
      swiftDecl: `public static let ${t.swiftMember}`,
    })),
    ...parsed.language.map((t) => ({
      label: `Language › ${t.name}`,
      cssVar: t.cssVar,
      name: t.name,
      swiftMember: t.swiftMember,
      swiftDecl: `public let ${t.swiftMember}: `,
    })),
    ...parsed.fontOptions.map((t) => ({
      label: `Font options › ${t.name}`,
      cssVar: t.cssVar,
      name: t.name,
    })),
  ];

  it("emits every token into CSS, TypeScript and Swift", () => {
    expect(webTokens.length).toBeGreaterThan(330);
    for (const token of webTokens) {
      expect(css, token.label).toContain(`${token.cssVar}: `);
      expect(ts, token.label).toContain(
        `${JSON.stringify(token.name)}: {"cssVar":${JSON.stringify(token.cssVar)}`,
      );
      if ("swiftDecl" in token && token.swiftDecl) {
        expect(swift, token.label).toContain(token.swiftDecl);
      }
    }
  });
});

describe("generated files", () => {
  const outputs = buildOutputs(JSON.parse(read(SOURCE_PATH)) as unknown);

  it.each(Object.values(OUTPUT_PATHS))(
    "%s matches a fresh generation from figma/variables.json",
    (path) => {
      expect(read(path)).toBe(outputs[path]);
    },
  );

  it("includes generated file header and command hint", () => {
    for (const content of Object.values(outputs)) {
      expect(content).toContain("packages/tokens/figma/variables.json");
      expect(content).toContain("pnpm --filter @diwan/tokens generate");
    }
  });

  it("gives Swift semantic Color, CGFloat and Readex Pro DesignLanguage members", () => {
    const swift = outputs[OUTPUT_PATHS.swift] ?? "";
    expect(swift).toContain(
      "public static let bgCanvas = Color(dwLight: 0xFBF9F6FF, dark: 0x131218FF)",
    );
    expect(swift).toContain(
      "public static let materialGlass = Color(dwLight: 0xFFFFFF94, dark: 0x1C1A2394)",
    );
    expect(swift).toContain("public static let radiusMd: CGFloat = 8");
    expect(swift).toContain("public let displayLineHeight: CGFloat");
    expect(swift).toContain('fontSans: "Readex Pro"');
  });
});
