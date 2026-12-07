import { describe, expect, it } from "vitest";

import manifest from "../package.json" with { type: "json" };
import {
  accents,
  brand,
  CODE_FONTS,
  colors,
  cssVar,
  dimensions,
  fontOptions,
  language,
  primitives,
  resolveColor,
  TERMINAL_FONTS,
  UI_AR_FONTS,
  UI_EN_FONTS,
} from "./index.js";

describe("@diwan/tokens", () => {
  it("is a private ES module package that ships the CSS", () => {
    expect(manifest).toMatchObject({
      name: "@diwan/tokens",
      private: true,
      type: "module",
      exports: { "./tokens.css": "./css/tokens.css" },
    });
  });

  it("returns the Figma code syntax as the CSS reference", () => {
    expect(cssVar("bg/canvas")).toBe("var(--ds-bg-canvas)");
    expect(cssVar("space/16")).toBe("var(--ds-space-16)");
    expect(cssVar("type/display/line-height")).toBe("var(--ds-type-display-line-height)");
    expect(cssVar("iris/600")).toBe("var(--ds-iris-600)");
    expect(cssVar("accent/500")).toBe("var(--ds-accent-500)");
  });

  it("resolves colours across themes, accents and accessibility modes", () => {
    expect(resolveColor("chart/series/1", "light")).toBe(colors["chart/series/1"].light);
    expect(resolveColor("chart/series/1", "dark")).toBe(colors["chart/series/1"].dark);
    expect(resolveColor("text/accent", "light", { accent: "teal" })).toBe(
      accents["accent/700"].teal,
    );
    expect(resolveColor("bg/canvas", "dark", { highContrast: true })).toBe(
      colors["bg/canvas"].highContrastDark,
    );
    expect(resolveColor("status/running", "light", { colorVision: "red-green" })).toBe(
      colors["status/running"].redGreenLight,
    );
  });

  it("exposes dimensions, fonts, brand and language values", () => {
    expect(dimensions["layout/content-max"].value).toBe(1280);
    expect(primitives["ink/50"].value).toBe("#FBF9F6");
    expect(fontOptions["ui-ar/readex-pro"].cssVar).toBe("--ds-font-ui-ar-readex-pro");
    expect(language["font/sans"]).toMatchObject({ en: "Readex Pro", ar: "Readex Pro" });
    expect(language["font/mono"]).toMatchObject({ en: "IBM Plex Mono", ar: "IBM Plex Mono" });
    expect(UI_EN_FONTS).toHaveLength(10);
    expect(UI_AR_FONTS).toHaveLength(6);
    expect(CODE_FONTS).toHaveLength(3);
    expect(TERMINAL_FONTS).toHaveLength(11);
    expect(brand).toBeDefined();
  });
});
