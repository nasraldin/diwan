import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { emitCss } from "./emit-css.js";
import { parseTokenSource } from "./source.js";

const tokens = parseTokenSource(
  JSON.parse(readFileSync(new URL("../figma/variables.json", import.meta.url), "utf8")) as unknown,
);
const css = emitCss(tokens);

/** The declarations of the first rule whose selector list is exactly `selector`. */
function block(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no rule for ${selector}`);
  const body = css
    .slice(start + selector.length + 2, css.indexOf("}", start))
    .replace(/\/\*[\s\S]*?\*\//g, "");
  return new Map(
    body
      .split(";")
      .map((d) => d.trim())
      .filter((d) => d.includes(":"))
      .map((d) => {
        const [property = "", ...value] = d.split(":");
        return [property.trim(), value.join(":").trim()] as const;
      }),
  );
}

function fontToken(name: string): { en: string; ar: string } {
  const token = tokens.language.find((t) => t.name === name);
  if (token?.kind !== "string") throw new Error(`${name} is not a font in the export`);
  return token;
}

describe("tokens.css", () => {
  it("declares every primitive and dimension once, on :root", () => {
    const root = block(":root");
    for (const p of tokens.primitives) expect(root.get(p.property), p.name).toBe(p.value);
    expect(root.get("--dw-space-16")).toBe("16px");
    expect(root.get("--dw-radius-full")).toBe("999px");
    expect(root.get("--dw-layout-sidebar-expanded")).toBe("272px");
  });

  it("has a light value for every colour, by default and for data-theme=light", () => {
    const light = block(':root,\n[data-theme="light"]');
    expect(light.get("color-scheme")).toBe("light");
    expect(light.size).toBe(tokens.colors.length + 1);
    expect(light.get("--dw-bg-canvas")).toBe("var(--dw-ink-50)");
    expect(light.get("--dw-material-glass")).toBe("#FFFFFF94");
  });

  it("has a dark value for every colour, chosen or from the OS", () => {
    const chosen = block('[data-theme="dark"]');
    const system = block('  :root:not([data-theme="light"])');
    expect(chosen.get("color-scheme")).toBe("dark");
    expect(chosen.size).toBe(tokens.colors.length + 1);
    expect(system).toEqual(chosen);
    expect(chosen.get("--dw-bg-canvas")).toBe("var(--dw-ink-950)");
    expect(css).toContain(
      '@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {',
    );
  });

  it("orders the theme rules so a chosen theme beats the OS and nests correctly", () => {
    // Light (0,1,0), then OS dark on the root only (0,2,0), then chosen dark (0,1,0) last.
    const light = css.indexOf(':root,\n[data-theme="light"] {');
    const system = css.indexOf("@media (prefers-color-scheme: dark)");
    const chosen = css.indexOf('[data-theme="dark"] {');
    expect(light).toBeGreaterThan(-1);
    expect(light).toBeLessThan(system);
    expect(system).toBeLessThan(chosen);
    // RTL comes after LTR, so <html dir="rtl"> (which also matches :root) gets Arabic.
    expect(css.indexOf(':root,\n[dir="ltr"] {')).toBeLessThan(css.indexOf('[dir="rtl"] {'));
  });

  it("switches the Language values for right to left", () => {
    const ltr = block(':root,\n[dir="ltr"]');
    const rtl = block('[dir="rtl"]');
    expect(ltr.size).toBe(tokens.language.length);
    expect(rtl.size).toBe(tokens.language.length);
    expect(ltr.get("--dw-font-sans")).toBe('"Geist", "Readex Pro", sans-serif');
    expect(rtl.get("--dw-font-sans")).toBe('"Readex Pro", sans-serif');
    expect(ltr.get("--dw-display-lh")).toBe("40px");
    expect(rtl.get("--dw-display-lh")).toBe("52px");
    expect(ltr.get("--dw-display-ls")).toBe("-0.8px");
    expect(rtl.get("--dw-display-ls")).toBe("0px");
  });

  it("falls back to Readex Pro after Geist in English, so Arabic text in English UI uses it", () => {
    const font = fontToken("font/sans");
    expect(block(':root,\n[dir="ltr"]').get("--dw-font-sans")).toBe(
      `"${font.en}", "${font.ar}", sans-serif`,
    );
    // Arabic needs no Latin fallback before the generic family.
    expect(block('[dir="rtl"]').get("--dw-font-sans")).toBe(`"${font.ar}", sans-serif`);
  });

  it("uses only names from the Figma code syntax", () => {
    const declared = new Set([...css.matchAll(/^\s*(--dw-[a-z0-9-]+):/gm)].map((m) => m[1]));
    const fromFigma = new Set(
      [...tokens.primitives, ...tokens.colors, ...tokens.dimensions, ...tokens.language].map(
        (t) => t.property,
      ),
    );
    expect(declared).toEqual(fromFigma);
    for (const [, ref] of css.matchAll(/var\((--dw-[a-z0-9-]+)\)/g))
      expect(fromFigma.has(ref ?? "")).toBe(true);
  });
});
