import { dimensions } from "@diwan/tokens";
import { describe, expect, it } from "vitest";

import { WINDOW_BUTTONS, windowButtonInset, windowButtonPosition } from "./window-buttons.js";

describe("window controls position (DIW-859)", () => {
  it("uses the layout tokens' sizes", () => {
    expect(WINDOW_BUTTONS.windowInset).toBe(dimensions["layout/window-inset"].value);
    expect(WINDOW_BUTTONS.railWidth).toBe(dimensions["layout/sidebar-collapsed"].value);
  });

  it("keeps the 24 px inset while the sidebar is expanded", () => {
    expect(windowButtonInset("expanded")).toBe(24);
  });

  it("centres the controls over the collapsed rail: equal space on each side", () => {
    const inset = windowButtonInset("collapsed");
    expect(inset).toBe(14);
    const railStart = WINDOW_BUTTONS.windowInset;
    const railEnd = railStart + WINDOW_BUTTONS.railWidth;
    expect(inset - railStart).toBe(6);
    expect(railEnd - (inset + WINDOW_BUTTONS.width)).toBe(6);
  });

  it.each([
    ["expanded", "en", { x: 24, y: 24 }],
    ["collapsed", "en", { x: 14, y: 24 }],
    // Arabic: the same inset from the right edge of a 1280 px window.
    ["expanded", "ar", { x: 1280 - 24 - WINDOW_BUTTONS.width, y: 24 }],
    ["collapsed", "ar", { x: 1280 - 14 - WINDOW_BUTTONS.width, y: 24 }],
  ] as const)("places them for %s in %s", (mode, locale, expected) => {
    expect(windowButtonPosition({ mode, locale, contentWidth: 1280 })).toEqual(expected);
  });

  it("follows the window's width in Arabic, and not in English", () => {
    const at = (locale: "en" | "ar", contentWidth: number) =>
      windowButtonPosition({ mode: "collapsed", locale, contentWidth }).x;
    expect(at("ar", 960)).toBe(960 - 14 - WINDOW_BUTTONS.width);
    expect(at("ar", 1600)).toBe(1600 - 14 - WINDOW_BUTTONS.width);
    expect(at("en", 960)).toBe(at("en", 1600));
  });
});
