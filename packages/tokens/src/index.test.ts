import { describe, expect, it } from "vitest";

import manifest from "../package.json" with { type: "json" };
import { colors, cssVar, dimensions, language, primitives, resolveColor } from "./index.js";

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
    expect(cssVar("type/display/line-height")).toBe("var(--ds-display-lh)");
    expect(cssVar("indigo/600")).toBe("var(--ds-indigo-600)");
  });

  it("resolves colours for each theme, for charts", () => {
    expect(resolveColor("chart/series/1", "light")).toBe(primitives["lapis/700"].value);
    expect(resolveColor("chart/series/1", "dark")).toBe(primitives["lapis/300"].value);
    expect(colors["chart/series/1"].ios).toBe("Color.dw.chartSeries1");
  });

  it("exposes dimensions and language values", () => {
    expect(dimensions["layout/content-max"].value).toBe(1280);
    expect(language["font/sans"]).toMatchObject({ en: "Geist", ar: "Readex Pro" });
  });
});
