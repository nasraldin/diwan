import { generatedHeader } from "./emit-css.js";
import type { TokenSet } from "./source.js";

const str = (s: string): string => JSON.stringify(s);

/**
 * src/generated/tokens.ts: the same tokens as constants, keyed by Figma variable name, with
 * resolved values. For code that can't read CSS variables, such as chart libraries that draw
 * on a canvas. Each entry also carries its code syntax (`css`, `ios`).
 */
export function emitTs(tokens: TokenSet): string {
  const lines: string[] = [
    ...generatedHeader(tokens.fileKey).map((l) => `// ${l}`),
    "",
    "/** Primitive colours (Figma collection Primitives). Prefer the semantic `colors`. */",
    "export const primitives = {",
    ...tokens.primitives.map(
      (p) => `  ${str(p.name)}: { css: ${str(p.css)}, value: ${str(p.value)} },`,
    ),
    "} as const;",
    "",
    "/** Semantic colours (Figma collection Color), resolved for each theme. */",
    "export const colors = {",
    ...tokens.colors.map(
      (c) =>
        `  ${str(c.name)}: { css: ${str(c.css)}, ios: ${str(c.ios)}, light: ${str(c.light.hex)}, dark: ${str(c.dark.hex)} },`,
    ),
    "} as const;",
    "",
    "/** Spacing, radius and layout in px (Figma collection Dimension). */",
    "export const dimensions = {",
    ...tokens.dimensions.map(
      (d) =>
        `  ${str(d.name)}: { css: ${str(d.css)}, ios: ${str(d.ios)}, value: ${String(d.value)} },`,
    ),
    "} as const;",
    "",
    "/** Per-language font family, line heights and letter-spacing in px (Figma collection Language). */",
    "export const language = {",
    ...tokens.language.map((t) => {
      const v = (x: string | number) => (typeof x === "string" ? str(x) : String(x));
      return `  ${str(t.name)}: { css: ${str(t.css)}, ios: ${str(t.ios)}, en: ${v(t.en)}, ar: ${v(t.ar)} },`;
    }),
    "} as const;",
  ];
  return `${lines.join("\n")}\n`;
}
