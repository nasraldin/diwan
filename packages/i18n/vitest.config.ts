import { defineConfig } from "vitest/config";

// Catalog validation walks every ICU message. Under CI load the default 5s
// per-test budget is too tight (DIW-1011; seen on PR #108).
export default defineConfig({
  test: {
    testTimeout: 30_000,
  },
});
