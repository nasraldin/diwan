import { describe, expect, it } from "vitest";

import { horizontalTabIndex } from "./horizontal-tab-index.js";

describe("horizontal tab navigation", () => {
  it("follows reading direction and wraps at both ends", () => {
    expect(horizontalTabIndex("ArrowRight", 2, 3, "ltr")).toBe(0);
    expect(horizontalTabIndex("ArrowLeft", 0, 3, "ltr")).toBe(2);
    expect(horizontalTabIndex("ArrowLeft", 2, 3, "rtl")).toBe(0);
    expect(horizontalTabIndex("ArrowRight", 0, 3, "rtl")).toBe(2);
  });

  it("keeps Home and End tied to the first and last tabs in either direction", () => {
    expect(horizontalTabIndex("Home", 1, 3, "ltr")).toBe(0);
    expect(horizontalTabIndex("Home", 1, 3, "rtl")).toBe(0);
    expect(horizontalTabIndex("End", 1, 3, "ltr")).toBe(2);
    expect(horizontalTabIndex("End", 1, 3, "rtl")).toBe(2);
  });

  it("leaves focus alone for other keys or when there are no tabs", () => {
    expect(horizontalTabIndex("Tab", 0, 3, "ltr")).toBeUndefined();
    expect(horizontalTabIndex("ArrowDown", 1, 3, "rtl")).toBeUndefined();
    expect(horizontalTabIndex("ArrowRight", 0, 0, "ltr")).toBeUndefined();
  });
});
