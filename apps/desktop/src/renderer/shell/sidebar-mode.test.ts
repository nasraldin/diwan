import { describe, expect, it } from "vitest";

import { drawnMode } from "./sidebar-mode.js";

describe("drawnMode", () => {
  it("is the remembered choice in a wide window", () => {
    expect(drawnMode({ choice: "Expanded", narrow: false, overlay: false })).toBe("Expanded");
    expect(drawnMode({ choice: "Collapsed", narrow: false, overlay: false })).toBe("Collapsed");
  });

  it("is the collapsed rail in a narrow window, whatever the choice", () => {
    expect(drawnMode({ choice: "Expanded", narrow: true, overlay: false })).toBe("Collapsed");
  });

  it("is the expanded sidebar while the overlay of a narrow window is open", () => {
    expect(drawnMode({ choice: "Collapsed", narrow: true, overlay: true })).toBe("Expanded");
  });
});
