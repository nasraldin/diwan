import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { emitCss } from "./emit-css.js";
import { parseTokenSource } from "./source.js";

const tokens = parseTokenSource(
  JSON.parse(readFileSync(new URL("../figma/variables.json", import.meta.url), "utf8")) as unknown,
);
const css = emitCss(tokens);

/** The declarations of the first top-level rule whose selector list is exactly `selector`. */
function block(selector: string, source = css): Map<string, string> {
  const needle = `${selector} {`;
  const start = source.startsWith(needle) ? 0 : source.indexOf(`\n${needle}`);
  if (start < 0) throw new Error(`no rule for ${selector}`);
  const openBrace = source.indexOf("{", start);
  const body = source
    .slice(openBrace + 1, source.indexOf("}", openBrace))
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

describe("tokens.css", () => {
  it("declares primitives, accents, dimensions, fonts, language and light colors on :root", () => {
    const root = block(":root");
    expect(root.get("color-scheme")).toBe("light");
    for (const p of tokens.primitives) expect(root.get(p.cssVar), p.name).toBe(p.value);
    expect(root.get("--ds-space-16")).toBe("16px");
    expect(root.get("--ds-radius-full")).toBe("999px");
    expect(root.get("--ds-layout-sidebar-expanded")).toBe("272px");
    expect(root.get("--ds-bg-canvas")).toBe("var(--ds-ink-50)");
    expect(root.get("--ds-material-glass")).toBe("#FFFFFF94");
    expect(root.get("--ds-font-sans")).toBe(
      'var(--ds-font-default-ui-en), "Readex Pro", ui-sans-serif, system-ui, -apple-system, sans-serif',
    );
    expect(root.get("--ds-font-mono")).toBe(
      'var(--ds-font-default-code), "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    );
  });

  it("declares unscoped accent palettes for all six Figma accent modes so preview swatches work", () => {
    for (const mode of ["iris", "teal", "leaf", "sunflower", "rose", "plum"] as const) {
      const accent = block(`[data-accent="${mode}"]`);
      expect(accent.size).toBe(tokens.accents.length);
    }
  });

  it("has light and dark color blocks usable on both :root and scoped preview elements", () => {
    const light = block('[data-theme="light"]');
    expect(light.get("color-scheme")).toBe("light");
    expect(light.size).toBe(tokens.colors.length + 1);
    expect(light.has("--ds-accent-500")).toBe(false);
    expect(light.get("--ds-bg-canvas")).toBe("var(--ds-ink-50)");

    const chosen = block('[data-theme="dark"]');
    expect(chosen.get("color-scheme")).toBe("dark");
    expect(chosen.size).toBe(tokens.colors.length + 1);
    expect(chosen.get("--ds-bg-canvas")).toBe("var(--ds-ink-950)");
    expect(css).toContain(
      '@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]):not([data-theme="dark"]) {',
    );
  });

  it("supports colour-vision and high-contrast modes across light and dark", () => {
    expect(block('[data-color-vision="red-green"]').size).toBe(tokens.colors.length);
    expect(block('[data-color-vision="blue-yellow"]').size).toBe(tokens.colors.length);
    expect(block('[data-contrast="high"]').size).toBe(tokens.colors.length);
    expect(block('[data-theme="dark"][data-contrast="high"]').size).toBe(tokens.colors.length);
  });

  it("orders base :root before OS dark before explicit overrides, and :lang(ar) last", () => {
    const root = css.indexOf(":root {");
    const system = css.indexOf("@media (prefers-color-scheme: dark)");
    const light = css.indexOf('\n[data-theme="light"] {');
    const chosen = css.indexOf('\n[data-theme="dark"] {');
    const arabic = css.indexOf("\n:lang(ar) {");
    expect(root).toBeGreaterThan(-1);
    expect(root).toBeLessThan(system);
    expect(system).toBeLessThan(light);
    expect(light).toBeLessThan(chosen);
    expect(chosen).toBeLessThan(arabic);
  });

  it("switches the Language values for :lang(ar) and supports font role attributes", () => {
    const rtl = block(":lang(ar)");
    expect(rtl.size).toBe(tokens.language.length);
    expect(rtl.get("--ds-font-sans")).toBe(
      'var(--ds-font-default-ui-ar), "Readex Pro", ui-sans-serif, system-ui, -apple-system, sans-serif',
    );
    expect(rtl.get("--ds-type-display-line-height")).toBe("52px");
    expect(rtl.get("--ds-type-display-letter-spacing")).toBe("0px");
    expect(css).toContain(
      ':root[data-font-ui-en="inter"] { --ds-font-default-ui-en: var(--ds-font-ui-en-inter); }',
    );
    expect(css).toContain(
      ':root[data-font-ui-ar="tajawal"] { --ds-font-default-ui-ar: var(--ds-font-ui-ar-tajawal); }',
    );
    expect(css).toContain(
      ':root[data-font-code="jetbrains-mono"] { --ds-font-default-code: var(--ds-font-code-jetbrains-mono); }',
    );
    expect(css).toContain(
      ':root[data-font-terminal="fira-code"] { --ds-font-default-terminal: var(--ds-font-terminal-fira-code); }',
    );
  });

  it("uses only custom property names emitted from the Figma export", () => {
    const declared = new Set([...css.matchAll(/^\s*(--ds-[a-z0-9-]+):/gm)].map((m) => m[1]));
    const fromFigma = new Set(
      [
        ...tokens.primitives,
        ...tokens.accents,
        ...tokens.colors,
        ...tokens.dimensions,
        ...tokens.language,
        ...tokens.fontOptions,
      ].map((t) => t.cssVar),
    );
    expect(declared).toEqual(fromFigma);
    for (const [, ref] of css.matchAll(/var\((--ds-[a-z0-9-]+)\)/g)) {
      expect(fromFigma.has(ref ?? "")).toBe(true);
    }
  });
});
