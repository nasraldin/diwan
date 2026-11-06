import { describe, expect, it } from "vitest";

import manifest from "../package.json" with { type: "json" };

describe("@diwan/codehosts smoke", () => {
  it("loads its entry module", async () => {
    await expect(import("./index.js")).resolves.toBeTypeOf("object");
  });

  it("is a private ES module package named after its folder", () => {
    expect(manifest).toMatchObject({ name: "@diwan/codehosts", private: true, type: "module" });
  });
});
