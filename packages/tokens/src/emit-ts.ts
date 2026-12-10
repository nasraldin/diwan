import { generatedHeader } from "./emit-css.js";
import type { TokenSet } from "./source.js";

function emitRecord(name: string, entries: readonly (readonly [string, unknown])[]): string[] {
  const lines = [`export const ${name} = {`];
  for (const [key, value] of entries) {
    lines.push(`  ${JSON.stringify(key)}: ${JSON.stringify(value)},`);
  }
  lines.push("} as const;");
  return lines;
}

export function emitTs(tokens: TokenSet): string {
  const lines: string[] = [...generatedHeader(tokens.fileKey), ""];

  lines.push(
    ...emitRecord(
      "primitives",
      tokens.primitives.map((p) => [p.name, { cssVar: p.cssVar, value: p.value }]),
    ),
    "",
    ...emitRecord(
      "accents",
      tokens.accents.map((a) => [
        a.name,
        {
          cssVar: a.cssVar,
          iris: a.values.iris,
          teal: a.values.teal,
          leaf: a.values.leaf,
          sunflower: a.values.sunflower,
          rose: a.values.rose,
          plum: a.values.plum,
        },
      ]),
    ),
    "",
    ...emitRecord(
      "colors",
      tokens.colors.map((c) => [
        c.name,
        {
          cssVar: c.cssVar,
          light: c.values.light,
          dark: c.values.dark,
          redGreenLight: c.values.redGreenLight,
          redGreenDark: c.values.redGreenDark,
          blueYellowLight: c.values.blueYellowLight,
          blueYellowDark: c.values.blueYellowDark,
          highContrastLight: c.values.highContrastLight,
          highContrastDark: c.values.highContrastDark,
          accentRefs: c.values.accentRefs,
        },
      ]),
    ),
    "",
    ...emitRecord(
      "dimensions",
      tokens.dimensions.map((d) => [d.name, { cssVar: d.cssVar, value: d.value }]),
    ),
    "",
    ...emitRecord(
      "language",
      tokens.language.map((l) => [l.name, { cssVar: l.cssVar, en: l.values.en, ar: l.values.ar }]),
    ),
    "",
    ...emitRecord(
      "fontOptions",
      tokens.fontOptions.map((f) => [f.name, { cssVar: f.cssVar, value: f.value }]),
    ),
    "",
    ...emitRecord(
      "brand",
      tokens.brand.map((b) => [b.name, b.value]),
    ),
    "",
  );

  return lines.join("\n");
}
