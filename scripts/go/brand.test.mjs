import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import brand from "../../config/brand.json" with { type: "json" };

test("the standalone executable matches the brand slug", () => {
  const source = readFileSync(
    new URL("../../node/internal/brand/brand.go", import.meta.url),
    "utf8",
  );
  assert.equal(
    source.match(/^const ExecutableName = "([^"]+)"$/m)?.[1],
    brand.slug,
    "Run node scripts/go/brand.mjs",
  );
});
